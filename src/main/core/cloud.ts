import { app, safeStorage } from 'electron'
import { readFile, writeFile, unlink } from 'fs/promises'
import { join } from 'path'
import { getAppConfig, patchAppConfig } from '../config'
import { DEFAULT_API_URL } from './api-config'
import { appLog } from '../utils/app-logger'
import { listDiagnosticsHistory } from './diagnostics-history'
import {
  buildCloudDiagnosticsUpload,
  parseCloudDiagnosticsHistory,
  parseCloudDiagnosticsRemoved,
  parseCloudDiagnosticsUpload,
  type CloudDiagnosticsHistoryData,
  type CloudDiagnosticsUploadData
} from '../../shared/cloud-diagnostics'
import {
  parseCloudProfileBackupDownload,
  parseCloudProfileBackupHistory,
  parseCloudProfileBackupRemoved,
  parseCloudProfileBackupUpload,
  type CloudProfileBackupHistoryData,
  type CloudProfileBackupUploadData
} from '../../shared/cloud-profile-backup'
import {
  buildProfileBackupForCloud,
  saveCloudProfileBackup,
  stageCloudProfileBackup as stageCloudProfileBackupLocal
} from './profile-backup'

/**
 * Аккаунты Underworld Cloud.
 *
 * Токен сессии живёт только в main-процессе и (если ОС умеет) шифруется
 * safeStorage. Renderer никогда не получает токен — только профиль.
 * Пустой cloudApiUrl означает «облако не настроено»: приложение остаётся
 * полностью локальным, а UI честно говорит об этом.
 */

const SESSION_FILE = 'cloud-session.bin'
const REQUEST_TIMEOUT = 12000
let token: string | null = null
let tokenLoaded = false
let cachedAccount: CloudAccount | null = null
let lastChecked = 0

function sessionPath(): string {
  return join(app.getPath('userData'), SESSION_FILE)
}

function apiEndpointFromConfig(cfg: AppConfig): string {
  const raw = String(cfg.cloudApiUrl || process.env.UNDERWORLD_API_URL || __UNDERWORLD_API_URL__ || DEFAULT_API_URL).trim()
  if (!raw) return ''
  return normalizeEndpoint(raw)
}

function normalizeEndpoint(input: string): string {
  const raw = input.trim().replace(/\/+$/, '')
  if (!raw) return ''
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    throw new Error('CLOUD_BAD_ENDPOINT')
  }
  const local = ['localhost', '127.0.0.1', '::1'].includes(url.hostname)
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && local)) {
    throw new Error('CLOUD_HTTPS_REQUIRED')
  }
  if (url.username || url.password || url.search || url.hash || url.pathname !== '/') {
    throw new Error('CLOUD_BAD_ENDPOINT')
  }
  return url.origin
}

async function ensureToken(): Promise<void> {
  if (tokenLoaded) return
  tokenLoaded = true
  try {
    const encrypted = await readFile(sessionPath())
    token = safeStorage.decryptString(encrypted)
  } catch {
    token = null
  }
}

async function storeToken(value: string): Promise<void> {
  token = value
  tokenLoaded = true
  if (!safeStorage.isEncryptionAvailable()) return
  try {
    await writeFile(sessionPath(), safeStorage.encryptString(value), { mode: 0o600 })
  } catch {
    // Токен останется в памяти до выхода. Это лучше, чем писать его открытым текстом.
  }
}

async function clearToken(): Promise<void> {
  token = null
  tokenLoaded = true
  cachedAccount = null
  lastChecked = 0
  try {
    await unlink(sessionPath())
  } catch {
    /* файла может не быть */
  }
}

let healthCache: { endpoint: string; at: number; online: boolean; latencyMs?: number; version?: string } | null = null

async function checkApiHealth(endpoint: string): Promise<{ apiOnline: boolean; apiLatencyMs?: number; apiVersion?: string }> {
 if (!endpoint) return { apiOnline: false }
 if (healthCache && healthCache.endpoint === endpoint && Date.now() - healthCache.at < 45000) {
 return { apiOnline: healthCache.online, apiLatencyMs: healthCache.latencyMs, apiVersion: healthCache.version }
 }
 const started = Date.now()
 try {
 const response = await fetch(endpoint + '/api/health', {
 headers: { accept: 'application/json' },
 signal: AbortSignal.timeout(5000)
 })
 const data = response.ok ? ((await response.json()) as Record<string, unknown>) : {}
 const online = response.ok && data.ok === true
 const latencyMs = Date.now() - started
 const version = typeof data.version === 'string' ? data.version : undefined
 healthCache = { endpoint, at: Date.now(), online, latencyMs, version }
 return { apiOnline: online, apiLatencyMs: latencyMs, apiVersion: version }
 } catch {
 healthCache = { endpoint, at: Date.now(), online: false }
 return { apiOnline: false }
 }
}

async function request(
  path: string,
  options: { method?: string; body?: unknown; auth?: boolean } = {}
): Promise<Record<string, unknown>> {
  const cfg = await getAppConfig()
  const base = apiEndpointFromConfig(cfg)
  if (!base) throw new Error('CLOUD_NOT_CONFIGURED')
  await ensureToken()
  if (options.auth !== false && !token) throw new Error('AUTH_REQUIRED')

  const headers: Record<string, string> = { accept: 'application/json' }
  if (options.body !== undefined) headers['content-type'] = 'application/json'
  if (options.auth !== false && token) headers.authorization = 'Bearer ' + token

  let response: Response
  try {
    response = await fetch(base + path, {
      method: options.method || 'GET',
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT)
    })
  } catch (error) {
    const name = error instanceof Error ? error.name : ''
    const cause = error instanceof Error && error.cause ? ' / ' + String(error.cause) : ''
    appLog('warn', '[cloud] ' + (options.method || 'GET') + ' ' + path + ' failed: ' + name + cause)
    throw new Error(name === 'TimeoutError' ? 'CLOUD_TIMEOUT' : 'CLOUD_NETWORK')
  }

  let data: Record<string, unknown> = {}
  try {
    data = (await response.json()) as Record<string, unknown>
  } catch {
    /* пустой ответ */
  }
  if (!response.ok) {
    const payload = data.error as { code?: string } | undefined
    const code = payload?.code || 'CLOUD_HTTP_' + response.status
    // Просроченная сессия не должна залипать: чистим токен и просим вход,
    // иначе каждый запрос будет повторять INVALID_SESSION.
    if ((code === 'INVALID_SESSION' || code === 'AUTH_REQUIRED') && options.auth !== false) {
      await clearToken()
      throw new Error('AUTH_REQUIRED')
    }
    throw new Error(code)
  }
  return data
}

function persisted(): boolean {
  return safeStorage.isEncryptionAvailable()
}

async function statusFrom(account: CloudAccount | null, extra: Partial<CloudStatus> = {}): Promise<CloudStatus> {
  const cfg = await getAppConfig()
  const endpoint = apiEndpointFromConfig(cfg)
  return {
    configured: Boolean(endpoint),
    endpoint,
    connected: Boolean(account),
    account: account ?? undefined,
    persisted: persisted(),
    ...extra
  }
}

export async function getCloudStatus(force = false): Promise<CloudStatus> {
  const cfg = await getAppConfig()
  const endpoint = apiEndpointFromConfig(cfg)
  if (!endpoint) return statusFrom(null, { apiOnline: false })
  const health = await checkApiHealth(endpoint)
  await ensureToken()
  if (!token) return statusFrom(null, health)

  if (!force && cachedAccount && Date.now() - lastChecked < 60000) {
    return statusFrom(cachedAccount, health)
  }

  try {
    const data = await request('/api/auth/me')
    cachedAccount = data.account as CloudAccount
    lastChecked = Date.now()
    return statusFrom(cachedAccount, health)
  } catch (error) {
    const code = error instanceof Error ? error.message : 'CLOUD_NETWORK'
    if (['AUTH_REQUIRED', 'INVALID_SESSION', 'SESSION_EXPIRED', 'NOT_FOUND'].includes(code)) {
      await clearToken()
      return statusFrom(null, { ...health, error: code })
    }
    return statusFrom(null, { ...health, error: code })
  }
}

export async function registerCloudAccount(input: {
  email: string
  password: string
  name?: string
  acceptTerms: boolean
}): Promise<CloudStatus> {
  const data = await request('/api/auth/register', {
    method: 'POST',
    auth: false,
    body: {
      email: String(input.email || '').trim(),
      password: String(input.password || ''),
      name: String(input.name || '').trim(),
      acceptTerms: input.acceptTerms === true
    }
  })
  if (!data.token) throw new Error('CLOUD_BAD_RESPONSE')
  await storeToken(String(data.token))
  cachedAccount = data.account as CloudAccount
  lastChecked = Date.now()
  return statusFrom(cachedAccount)
}

export async function loginCloudAccount(input: { email: string; password: string }): Promise<CloudStatus> {
  const data = await request('/api/auth/login', {
    method: 'POST',
    auth: false,
    body: { email: String(input.email || '').trim(), password: String(input.password || '') }
  })
  if (!data.token) throw new Error('CLOUD_BAD_RESPONSE')
  await storeToken(String(data.token))
  cachedAccount = data.account as CloudAccount
  lastChecked = Date.now()
  return statusFrom(cachedAccount)
}

export async function updateCloudAccount(name: string): Promise<CloudStatus> {
  const data = await request('/api/auth/profile', {
    method: 'PATCH',
    body: { name: String(name || '').trim() }
  })
  if (!data.account) throw new Error('CLOUD_BAD_RESPONSE')
  cachedAccount = data.account as CloudAccount
  lastChecked = Date.now()
  return statusFrom(cachedAccount)
}

export async function logoutCloudAccount(): Promise<CloudStatus> {
  try {
    if (token) await request('/api/auth/logout', { method: 'POST' })
  } catch {
    // Локальный выход важнее доступности сервера.
  }
  await clearToken()
  return statusFrom(null)
}

export async function deleteCloudAccount(password: string): Promise<CloudStatus> {
  await request('/api/auth/account', {
    method: 'DELETE',
    body: { password: String(password || '') }
  })
  await clearToken()
  return statusFrom(null)
}

export async function changeCloudPassword(currentPassword: string, newPassword: string): Promise<void> {
  await request('/api/auth/password', {
    method: 'POST',
    body: {
      currentPassword: String(currentPassword || ''),
      newPassword: String(newPassword || '')
    }
  })
}

export async function listCloudSessions(): Promise<CloudSession[]> {
  const data = await request('/api/auth/sessions')
  if (!Array.isArray(data.sessions)) throw new Error('CLOUD_BAD_RESPONSE')
  return data.sessions as CloudSession[]
}

export async function revokeCloudSession(id: string): Promise<void> {
  if (!/^[a-f0-9]{64}$/.test(String(id || ''))) throw new Error('CLOUD_BAD_RESPONSE')
  await request('/api/auth/sessions/' + id, { method: 'DELETE' })
}

export async function revokeOtherCloudSessions(): Promise<number> {
  const data = await request('/api/auth/sessions', { method: 'DELETE' })
  return Number(data.removed || 0)
}

/**
 * Сводка кабинета одним запросом: профиль, тариф и все лицензии.
 * Публичный ответ сервера — ключ лицензии приходит только подписанным UW2,
 * открытый код ключа здесь не появляется.
 */
export async function getCloudOverview(): Promise<CloudAccountOverview> {
 const data = await request('/api/account/overview')
 if (!data.account || !Array.isArray(data.licenses)) throw new Error('CLOUD_BAD_RESPONSE')
 const licenses = data.licenses as CloudLicense[]
 const active = licenses.find((license) => license.status === 'active')
 const expiresAt = active?.expiresAt ?? null
 const raw = (data.account as Record<string, unknown>).subscription
 const subscription = (raw && typeof raw === 'object' ? raw : {}) as CloudSubscription
 return {
 account: data.account as CloudAccount,
 licenses,
 subscription: {
 plan: active ? 'pro' : 'free',
 status: active ? 'active' : expiresAt ? 'expired' : (subscription.status as CloudSubscription['status']) ?? 'free',
 source: (subscription.source as string) ?? (active ? 'license' : 'free'),
 expiresAt,
 seats: Math.max(1, ...licenses.map((license) => Number(license.maxActivations) || 1)),
 features: Array.isArray(subscription.features) ? (subscription.features as string[]) : []
 }
 }
}

export async function listCloudLicenses(): Promise<CloudLicense[]> {
  const data = await request('/api/account/licenses')
  if (!Array.isArray(data.licenses)) throw new Error('CLOUD_BAD_RESPONSE')
  return data.licenses as CloudLicense[]
}

export async function claimCloudLicense(key: string): Promise<CloudLicense> {
  const clean = String(key || '').trim()
  if (!/^UW-[A-Z0-9]{5}(?:-[A-Z0-9]{5}){3}$/.test(clean)) throw new Error('INVALID_KEY')
  const data = await request('/api/account/licenses/claim', { method: 'POST', body: { key: clean } })
  if (!data.license) throw new Error('CLOUD_BAD_RESPONSE')
  return data.license as CloudLicense
}

export async function updateCloudDevice(
  licenseId: string,
  deviceId: number,
  action: 'release' | 'block' | 'unblock'
): Promise<CloudLicense> {
  if (!/^[0-9a-f-]{36}$/.test(String(licenseId || ''))) throw new Error('CLOUD_BAD_RESPONSE')
  if (!Number.isInteger(deviceId) || deviceId < 1) throw new Error('CLOUD_BAD_RESPONSE')
  let data: Record<string, unknown>
  if (action === 'release') {
    data = await request('/api/account/licenses/' + licenseId + '/devices/' + deviceId, { method: 'DELETE' })
  } else {
    data = await request('/api/account/licenses/' + licenseId + '/devices/' + deviceId, {
      method: 'PATCH',
      body: { blocked: action === 'block' }
    })
  }
  if (!data.license) throw new Error('CLOUD_BAD_RESPONSE')
  return data.license as CloudLicense
}


/**
 * Облачная история диагностики — только метаданные.
 *
 * Main сам читает локальную историю и сам собирает payload: renderer не может
 * подложить произвольный отчёт, путь или секрет. Отправка возможна лишь после
 * явного согласия и только при активном Pro (проверяет сервер).
 */
export async function listCloudDiagnostics(): Promise<CloudDiagnosticsHistoryData> {
  const data = await request('/api/account/diagnostics')
  const parsed = parseCloudDiagnosticsHistory(data)
  if (!parsed) throw new Error('CLOUD_BAD_RESPONSE')
  return parsed
}

export async function uploadCloudDiagnostics(consent: unknown): Promise<CloudDiagnosticsUploadData & { skippedInvalid: number }> {
  if (consent !== true) throw new Error('DIAGNOSTICS_CONSENT_REQUIRED')
  const entries = await listDiagnosticsHistory()
  const { runs, skipped } = buildCloudDiagnosticsUpload(entries)
  if (!runs.length) {
    throw new Error(skipped > 0 ? 'DIAGNOSTICS_HISTORY_INVALID' : 'DIAGNOSTICS_HISTORY_EMPTY')
  }
  const data = await request('/api/account/diagnostics', {
    method: 'POST',
    body: { consent: true, runs }
  })
  const parsed = parseCloudDiagnosticsUpload(data)
  if (!parsed) throw new Error('CLOUD_BAD_RESPONSE')
  return { ...parsed, skippedInvalid: skipped }
}

export async function deleteCloudDiagnosticsRun(id: string): Promise<number> {
  const clean = String(id || '').trim()
  if (!/^[A-Za-z0-9-]{8,64}$/.test(clean)) throw new Error('CLOUD_BAD_RESPONSE')
  const data = await request('/api/account/diagnostics/' + clean, { method: 'DELETE' })
  const removed = parseCloudDiagnosticsRemoved(data)
  if (removed === null) throw new Error('CLOUD_BAD_RESPONSE')
  return removed
}

export async function clearCloudDiagnostics(): Promise<number> {
  const data = await request('/api/account/diagnostics', { method: 'DELETE' })
  const removed = parseCloudDiagnosticsRemoved(data)
  if (removed === null) throw new Error('CLOUD_BAD_RESPONSE')
  return removed
}

// ---- Облачный зашифрованный бэкап профилей (Pro) --------------------------
// На сервер уходит только конверт из buildProfileBackupForCloud. Пароль
// остаётся в main-процессе и не попадает ни в запрос, ни в журнал.
export async function listCloudProfileBackups(): Promise<CloudProfileBackupHistoryData> {
  const data = await request('/api/account/profile-backups')
  const parsed = parseCloudProfileBackupHistory(data)
  if (!parsed) throw new Error('CLOUD_BAD_RESPONSE')
  return parsed
}

export async function uploadCloudProfileBackup(consent: unknown, password: unknown): Promise<CloudProfileBackupUploadData> {
  if (consent !== true) throw new Error('PROFILE_BACKUP_CONSENT_REQUIRED')
  let built: Awaited<ReturnType<typeof buildProfileBackupForCloud>>
  try {
    built = await buildProfileBackupForCloud(password)
  } catch (error) {
    const code = error && typeof error === 'object' && 'code' in error ? String(error.code) : 'UNKNOWN'
    const stack = error instanceof Error && error.stack ? ' ' + error.stack.split('\n').slice(0, 4).join(' | ') : ''
    appLog('error', 'Не удалось собрать облачный бэкап профилей: ' + code + stack)
    throw error
  }
  const data = await request('/api/account/profile-backups', {
    method: 'POST',
    body: { consent: true, envelope: built.raw }
  })
  const parsed = parseCloudProfileBackupUpload(data)
  if (!parsed) throw new Error('CLOUD_BAD_RESPONSE')
  return parsed
}

async function fetchCloudProfileBackup(id: string): Promise<import('../../shared/cloud-profile-backup').CloudProfileBackupDownloadData> {
  const clean = String(id || '').trim()
  if (!/^[A-Za-z0-9-]{8,64}$/.test(clean)) throw new Error('CLOUD_BAD_RESPONSE')
  const data = await request('/api/account/profile-backups/' + clean)
  const parsed = parseCloudProfileBackupDownload(data)
  if (!parsed) throw new Error('CLOUD_BAD_RESPONSE')
  return parsed
}

/** Скачивает конверт в выбранный файл; пароль для этого не нужен. */
export async function downloadCloudProfileBackup(id: string): Promise<{ path: string; bytes: number } | null> {
  const backup = await fetchCloudProfileBackup(id)
  return saveCloudProfileBackup(backup.envelope)
}

/** Проверяет скачанный конверт паролем и открывает предпросмотр восстановления. */
export async function inspectCloudProfileBackup(id: string, password: unknown): Promise<import('./profile-backup').ProfileBackupPreview> {
  const backup = await fetchCloudProfileBackup(id)
  return stageCloudProfileBackupLocal(backup.envelope, password)
}

export async function deleteCloudProfileBackup(id: string): Promise<number> {
  const clean = String(id || '').trim()
  if (!/^[A-Za-z0-9-]{8,64}$/.test(clean)) throw new Error('CLOUD_BAD_RESPONSE')
  const data = await request('/api/account/profile-backups/' + clean, { method: 'DELETE' })
  const removed = parseCloudProfileBackupRemoved(data)
  if (removed === null) throw new Error('CLOUD_BAD_RESPONSE')
  return removed
}

export async function clearCloudProfileBackups(): Promise<number> {
  const data = await request('/api/account/profile-backups', { method: 'DELETE' })
  const removed = parseCloudProfileBackupRemoved(data)
  if (removed === null) throw new Error('CLOUD_BAD_RESPONSE')
  return removed
}

/** Публичный каталог игр: работает без входа и без Pro. */
export async function listCloudGames(): Promise<CloudGameCatalog> {
 const data = await request('/api/games/catalog', { auth: false })
 if (!Array.isArray(data.games) || !Array.isArray(data.routes)) throw new Error('CLOUD_BAD_RESPONSE')
 return {
 games: data.games as CloudGame[],
 routes: data.routes as CloudGameRoute[],
 note: typeof data.note === 'string' ? data.note : ''
 }
}

/**
 * RTT до публичного сервиса игры. Это диагностика маршрута, а не пинг
 * игрового матча: сервер измеряет TCP-соединение до известного хоста.
 * Сервер дополнительно проверяет активную Pro-подписку.
 */
export async function pingCloudGame(gameId: string): Promise<CloudGamePing> {
 const data = await request('/api/games/ping', { method: 'POST', body: { gameId } })
 if (typeof data.gameId !== 'string' || typeof data.reachable !== 'boolean') throw new Error('CLOUD_BAD_RESPONSE')
 return data as unknown as CloudGamePing
}

export async function setCloudEndpoint(value: string): Promise<CloudStatus> {
  const cfg = await getAppConfig()
  const previous = apiEndpointFromConfig(cfg)
  const next = normalizeEndpoint(String(value || ''))
  if (previous && previous !== next) await clearToken()
  await patchAppConfig({ cloudApiUrl: next })
  return getCloudStatus(true)
}
