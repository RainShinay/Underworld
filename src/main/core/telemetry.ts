import { app } from 'electron'
import { randomUUID } from 'crypto'
import { getAppConfig, patchAppConfig } from '../config'
import { DEFAULT_API_URL } from './api-config'

/**
 * Анонимная статистика.
 *
 * Правила жёсткие: выключена по умолчанию, требует явного согласия, не хранит
 * ничего, что может указать на человека, и не отправляет ключи/конфиги/хосты.
 * Очередь живёт в памяти: после перезапуска недосланные события исчезают.
 */

export const TELEMETRY_CONSENT_VERSION = '2026-11-29'
const EVENT_RE = /^(app\.start|page\.view|feature\.use|error|telemetry\.consent)$/
const PROP_RE = /^[a-z][a-z0-9_]{0,31}$/
const FORBIDDEN = new Set([
  'email', 'password', 'token', 'key', 'license', 'secret', 'path', 'host', 'hostname',
  'url', 'domain', 'username', 'name', 'ip', 'address', 'phone', 'card', 'ssid', 'proxy'
])
const MAX_QUEUE = 100
const FLUSH_SIZE = 20
const queue: Array<{ name: string; props: Record<string, string | number | boolean> }> = []
let lastSentAt: number | undefined
let started = false
let flushing = false

function sanitizeProps(input: Record<string, unknown> | undefined): Record<string, string | number | boolean> {
  const clean: Record<string, string | number | boolean> = {}
  if (!input) return clean
  let count = 0
  for (const [key, value] of Object.entries(input)) {
    if (count >= 12) break
    const k = key.toLowerCase()
    if (!PROP_RE.test(k) || FORBIDDEN.has(k) || k.includes('email') || k.includes('token')) continue
    if (typeof value === 'string') {
      clean[k] = value.slice(0, 120)
      count += 1
    } else if (typeof value === 'number' && Number.isFinite(value)) {
      clean[k] = value
      count += 1
    } else if (typeof value === 'boolean') {
      clean[k] = value
      count += 1
    }
  }
  return clean
}

function clientMeta(): { appVersion: string; os: string; arch: string; locale: string } {
  const platform = process.platform
  return {
    appVersion: app.getVersion(),
    os: platform === 'win32' ? 'windows' : platform === 'darwin' ? 'macos' : platform === 'linux' ? 'linux' : 'other',
    arch: process.arch === 'x64' ? 'x64' : process.arch === 'arm64' ? 'arm64' : 'other',
    locale: app.getLocale() || 'unknown'
  }
}

export async function getTelemetryStatus(): Promise<TelemetryStatus> {
  const cfg = await getAppConfig()
  return {
    enabled: cfg.telemetryEnabled === true,
    available: Boolean(String(cfg.cloudApiUrl || process.env.UNDERWORLD_API_URL || __UNDERWORLD_API_URL__ || DEFAULT_API_URL).trim()),
    consentVersion: TELEMETRY_CONSENT_VERSION,
    acceptedVersion: cfg.telemetryConsentVersion,
    promptVersion: cfg.telemetryPromptVersion,
    installId: cfg.telemetryInstallId,
    queued: queue.length,
    lastSentAt
  }
}

export async function setTelemetryConsent(enabled: boolean, acceptedVersion?: string): Promise<TelemetryStatus> {
  const cfg = await getAppConfig()
  if (enabled) {
    if (acceptedVersion !== TELEMETRY_CONSENT_VERSION) throw new Error('TELEMETRY_CONSENT_REQUIRED')
    // Согласие хранится и без настроенного сервера: отправка просто не начнётся,
    // пока endpoint не появится, а спрашивать пользователя дважды не нужно.
    const installId = cfg.telemetryInstallId || randomUUID().replace(/-/g, '')
    await patchAppConfig({
      telemetryEnabled: true,
      telemetryConsentVersion: TELEMETRY_CONSENT_VERSION,
      telemetryPromptVersion: TELEMETRY_CONSENT_VERSION,
      telemetryInstallId: installId
    })
    await track('telemetry.consent', { version: TELEMETRY_CONSENT_VERSION })
  } else {
    queue.length = 0
    // Отказ тоже запоминаем: иначе экран приватности возвращался бы при каждом
    // запуске. Ответ на новую версию согласия спросим снова.
    await patchAppConfig({
      telemetryEnabled: false,
      telemetryPromptVersion: acceptedVersion ?? TELEMETRY_CONSENT_VERSION
    })
  }
  return getTelemetryStatus()
}

export async function track(
  name: string,
  props?: Record<string, unknown>
): Promise<void> {
  if (!EVENT_RE.test(name)) return
  const cfg = await getAppConfig()
  if (cfg.telemetryEnabled !== true) return
  if (cfg.telemetryConsentVersion !== TELEMETRY_CONSENT_VERSION) return
  if (!String(cfg.cloudApiUrl || process.env.UNDERWORLD_API_URL || __UNDERWORLD_API_URL__ || DEFAULT_API_URL).trim()) return
  queue.push({ name, props: sanitizeProps(props) })
  while (queue.length > MAX_QUEUE) queue.shift()
  if (queue.length >= 10) void flushTelemetry()
}

export async function flushTelemetry(): Promise<void> {
  if (flushing || queue.length === 0) return
  const cfg = await getAppConfig()
  if (cfg.telemetryEnabled !== true) {
    queue.length = 0
    return
  }
  const base = String(cfg.cloudApiUrl || process.env.UNDERWORLD_API_URL || __UNDERWORLD_API_URL__ || DEFAULT_API_URL).trim().replace(/\/+$/, '')
  const installId = cfg.telemetryInstallId
  if (!base || !installId) return

  flushing = true
  const batch = queue.slice(0, FLUSH_SIZE)
  try {
    const response = await fetch(base + '/api/telemetry', {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({
        installId,
        consentVersion: TELEMETRY_CONSENT_VERSION,
        events: batch.map((event) => ({ name: event.name, ...clientMeta(), props: event.props }))
      }),
      signal: AbortSignal.timeout(12000)
    })
    if (!response.ok) return
    queue.splice(0, batch.length)
    lastSentAt = Date.now()
  } catch {
    // Нет сети — события останутся в памяти и уйдут со следующей попыткой.
  } finally {
    flushing = false
  }
}

export function initTelemetry(): void {
  if (started) return
  started = true
  setInterval(() => void flushTelemetry(), 30000).unref()
  void track('app.start')
}
