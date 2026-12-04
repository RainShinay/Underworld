/**
 * Чистые типы и парсеры облачного зашифрованного бэкапа профилей.
 *
 * На сервере лежит только конверт AES-256-GCM, который создаёт клиент.
 * Пароль и открытые профили сюда не попадают; список содержит только
 * метаданные, а сам конверт выдаётся отдельным явным запросом.
 */
export const CLOUD_PROFILE_BACKUP_LIMIT = 5
export const CLOUD_PROFILE_BACKUP_MAX_BYTES = 768 * 1024
const MAX_APP_VERSION = 40
const ID_RE = /^[A-Za-z0-9-]{8,64}$/
const ISO_RE = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/
const VERSION_RE = /^[A-Za-z0-9._+ -]{1,40}$/

export interface CloudProfileBackupMeta {
  id: string
  appVersion: string
  createdAt: string
  bytes: number
  receivedAt: string
}

export interface CloudProfileBackupHistoryData {
  backups: CloudProfileBackupMeta[]
  retentionDays: number
  limit: number
  maxBytes: number
}

export interface CloudProfileBackupUploadData extends CloudProfileBackupHistoryData {
  backup: CloudProfileBackupMeta
}

export interface CloudProfileBackupDownloadData extends CloudProfileBackupMeta {
  envelope: string
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function asIso(value: unknown): string | null {
  if (typeof value !== 'string' || !ISO_RE.test(value)) return null
  const time = Date.parse(value)
  return Number.isFinite(time) ? new Date(time).toISOString() : null
}

function asInteger(value: unknown, min: number, max: number): number | null {
  return Number.isInteger(value) && Number(value) >= min && Number(value) <= max ? Number(value) : null
}

function normalizeMeta(value: unknown): CloudProfileBackupMeta | null {
  if (!isRecord(value) || typeof value.id !== 'string' || !ID_RE.test(value.id)) return null
  const createdAt = asIso(value.createdAt)
  const receivedAt = asIso(value.receivedAt)
  const bytes = asInteger(value.bytes, 1, CLOUD_PROFILE_BACKUP_MAX_BYTES)
  const appVersion = typeof value.appVersion === 'string' ? value.appVersion.trim() : ''
  if (!createdAt || !receivedAt || bytes === null || !appVersion || !VERSION_RE.test(appVersion)) return null
  return {
    id: value.id,
    appVersion: appVersion.slice(0, MAX_APP_VERSION),
    createdAt,
    bytes,
    receivedAt
  }
}

function parseHistory(value: unknown): CloudProfileBackupHistoryData | null {
  if (!isRecord(value) || !Array.isArray(value.backups)) return null
  const backups: CloudProfileBackupMeta[] = []
  const seen = new Set<string>()
  for (const item of value.backups.slice(0, CLOUD_PROFILE_BACKUP_LIMIT)) {
    const meta = normalizeMeta(item)
    if (meta && !seen.has(meta.id)) {
      seen.add(meta.id)
      backups.push(meta)
    }
  }
  const retentionDays = asInteger(value.retentionDays, 1, 365)
  const limit = asInteger(value.limit, 1, CLOUD_PROFILE_BACKUP_LIMIT)
  const maxBytes = asInteger(value.maxBytes, 1, CLOUD_PROFILE_BACKUP_MAX_BYTES)
  if (retentionDays === null || limit === null || maxBytes === null) return null
  return { backups, retentionDays, limit, maxBytes }
}

export function parseCloudProfileBackupHistory(value: unknown): CloudProfileBackupHistoryData | null {
  return parseHistory(value)
}

export function parseCloudProfileBackupUpload(value: unknown): CloudProfileBackupUploadData | null {
  const history = parseHistory(value)
  if (!history || !isRecord(value)) return null
  const backup = normalizeMeta(value.backup)
  if (!backup || !history.backups.some((item) => item.id === backup.id)) return null
  return { ...history, backup }
}

export function parseCloudProfileBackupDownload(value: unknown): CloudProfileBackupDownloadData | null {
  if (!isRecord(value)) return null
  const meta = normalizeMeta(value.backup)
  if (!meta) return null
  const record = value.backup as Record<string, unknown>
  if (typeof record.envelope !== 'string') return null
  const size = new TextEncoder().encode(record.envelope).length
  if (size < 1 || size > CLOUD_PROFILE_BACKUP_MAX_BYTES) return null
  return { ...meta, envelope: record.envelope }
}

export function parseCloudProfileBackupRemoved(value: unknown): number | null {
  if (!isRecord(value)) return null
  return asInteger(value.removed, 0, CLOUD_PROFILE_BACKUP_LIMIT)
}
