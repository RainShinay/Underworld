import { randomUUID } from 'crypto'
import { getAppConfig, patchAppConfig } from '../config'
import { DEFAULT_API_URL } from './api-config'
import { onlineError, verifyLicense } from './license-codec'

/**
 * Лицензии Underworld Pro.
 *
 * UW1 — старые офлайн-ключи, подписанные владельцем вручную. UW2 — ключи
 * реестра: приложение активирует их онлайн, получает подписанный сервером
 * payload и дальше проверяет его локально. Приватный ключ есть только у
 * сервера; в приложении лежит публичная часть.
 *
 * Формат: UW2.<base64url(payload)>.<base64url(signature)>
 */

const ONLINE_TIMEOUT = 12000

function cloudEndpoint(cfg: AppConfig): string {
  const raw = String(cfg.cloudApiUrl || process.env.UNDERWORLD_API_URL || __UNDERWORLD_API_URL__ || DEFAULT_API_URL).trim().replace(/\/+$/, '')
  if (!raw) return ''
  try {
    const url = new URL(raw)
    const local = ['localhost', '127.0.0.1', '::1'].includes(url.hostname)
    if (url.protocol !== 'https:' && !(url.protocol === 'http:' && local)) return ''
    if (url.username || url.password || url.search || url.hash || url.pathname !== '/') return ''
    return url.origin
  } catch {
    return ''
  }
}

function validDeviceId(value: string): boolean {
  return /^[A-Za-z0-9-]{16,128}$/.test(value)
}

async function ensureDeviceId(cfg: AppConfig): Promise<string> {
  const existing = String(cfg.licenseDeviceId || '').trim()
  if (validDeviceId(existing)) return existing
  const id = randomUUID()
  await patchAppConfig({ licenseDeviceId: id })
  return id
}

async function activateOnline(raw: string): Promise<LicenseStatus> {
  const cfg = await getAppConfig()
  const base = cloudEndpoint(cfg)
  if (!base) throw new Error('LICENSE_CLOUD_REQUIRED')
  const deviceId = await ensureDeviceId(cfg)
  let response: Response
  try {
    response = await fetch(base + '/api/license/activate', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        key: raw,
        deviceId,
        deviceLabel: process.platform === 'win32' ? 'Windows PC' : 'Desktop'
      }),
      signal: AbortSignal.timeout(ONLINE_TIMEOUT)
    })
  } catch {
    throw new Error('LICENSE_OFFLINE')
  }

  let data: Record<string, unknown> = {}
  try {
    data = (await response.json()) as Record<string, unknown>
  } catch {
    /* сервер мог ответить без JSON */
  }
  if (!response.ok) {
    const error = data.error as { code?: string } | undefined
    throw new Error('LICENSE_' + onlineError(error?.code).toUpperCase())
  }

  const license = typeof data.license === 'string' ? data.license.trim() : ''
  const result = verifyLicense(license)
  if (!result.ok || result.payload.v !== 2 || !result.payload.keyId) {
    throw new Error('LICENSE_BAD_RESPONSE')
  }

  const meta = data.key as Record<string, unknown> | undefined
  await patchAppConfig({
    license: {
      key: license,
      plan: 'pro',
      keyId: result.payload.keyId,
      email: result.payload.email,
      validUntil: result.payload.expiresAt,
      features: result.payload.features ?? [],
      activations: typeof meta?.activations === 'number' ? meta.activations : undefined,
      maxActivations: typeof meta?.maxActivations === 'number' ? meta.maxActivations : undefined,
      activatedAt: Date.now()
    }
  })
  return getLicenseStatus()
}

export async function getLicenseStatus(): Promise<LicenseStatus> {
  const cfg = await getAppConfig()
  const key = cfg.license?.key?.trim() ?? ''
  if (!key) return { active: false, plan: 'free', features: [] }

  const result = verifyLicense(key)
  if (!result.ok) {
    return {
      active: false,
      plan: 'free',
      features: [],
      validUntil: cfg.license?.validUntil,
      error: result.error
    }
  }
  return {
    active: true,
    plan: 'pro',
    email: result.payload.email,
    validUntil: result.payload.expiresAt,
    features: result.payload.features ?? [],
    keyId: result.payload.keyId,
    activations: cfg.license?.activations,
    maxActivations: cfg.license?.maxActivations,
    online: result.payload.v === 2
  }
}

export async function activateLicense(raw: string): Promise<LicenseStatus> {
  const input = raw.trim()
  // Короткий формат UW-… — это ключ реестра. Он активируется на сервере,
  // потому что только сервер знает, сколько устройств уже занято.
  if (/^UW-/i.test(input)) return activateOnline(input.toUpperCase())

  const result = verifyLicense(input)
  if (!result.ok) throw new Error('LICENSE_' + result.error.toUpperCase())
  await patchAppConfig({
    license: {
      key: input,
      plan: 'pro',
      keyId: result.payload.keyId,
      email: result.payload.email,
      validUntil: result.payload.expiresAt,
      features: result.payload.features ?? [],
      activations: undefined,
      maxActivations: undefined,
      activatedAt: Date.now()
    }
  })
  return getLicenseStatus()
}

export async function deactivateLicense(): Promise<LicenseStatus> {
  const cfg = await getAppConfig()
  const key = cfg.license?.key?.trim() ?? ''
  const keyId = String(cfg.license?.keyId || '').trim()
  const base = cloudEndpoint(cfg)
  if (key.startsWith('UW2.') && keyId && base && validDeviceId(String(cfg.licenseDeviceId || ''))) {
    try {
      // Освобождаем слот по keyId: исходный короткий ключ на устройстве не хранится.
      await fetch(base + '/api/license/release', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ keyId, deviceId: cfg.licenseDeviceId }),
        signal: AbortSignal.timeout(5000)
      })
    } catch {
      /* офлайн-выход допустим */
    }
  }
  await patchAppConfig({
    license: {
      key: '',
      plan: 'free',
      keyId: undefined,
      email: undefined,
      validUntil: undefined,
      features: [],
      activations: undefined,
      maxActivations: undefined,
      activatedAt: undefined
    }
  })
  return getLicenseStatus()
}

/** Проверка права на Pro-функцию в main: UI-гейт можно обойти, этот — нет. */
export async function requirePro(feature: string): Promise<void> {
  const status = await getLicenseStatus()
  if (!status.active) throw new Error('PRO_REQUIRED')
  if (status.features.length > 0 && !status.features.includes(feature)) {
    throw new Error('PRO_FEATURE_REQUIRED')
  }
}
