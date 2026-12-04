/**
 * Разбор импорта конфигурации без Electron.
 *
 * Импорт приходит из файла, который пользователь мог получить откуда угодно,
 * поэтому здесь нет записи на диск: функция только проверяет форму, отбрасывает
 * неизвестные верхнеуровневые поля и строит безопасный diff для предпросмотра.
 * В renderer не попадают значения настроек — только пути, типы и число правок:
 * в конфиге лежат ключ лицензии и секрет TG WS.
 */

export const CONFIG_IMPORT_FORMAT_VERSION = 1
export const MAX_CONFIG_IMPORT_BYTES = 2 * 1024 * 1024
export const MAX_CONFIG_IMPORT_CHANGES = 400
export const MAX_CONFIG_IMPORT_DEPTH = 24
export const MAX_CONFIG_IMPORT_KEYS = 5000

export type ConfigImportErrorCode =
  | 'CONFIG_IMPORT_INVALID'
  | 'CONFIG_IMPORT_TOO_LARGE'
  | 'CONFIG_IMPORT_TOO_COMPLEX'
  | 'CONFIG_IMPORT_UNSUPPORTED_VERSION'
  | 'CONFIG_IMPORT_NOT_FOUND'
  | 'CONFIG_IMPORT_EXPIRED'
  | 'CONFIG_IMPORT_BUSY'
  | 'CONFIG_IMPORT_SNAPSHOT_FAILED'
  | 'CONFIG_IMPORT_WRITE_FAILED'

export class ConfigImportError extends Error {
  readonly code: ConfigImportErrorCode

  constructor(code: ConfigImportErrorCode, message: string = code) {
    super(message)
    this.name = 'ConfigImportError'
    this.code = code
  }
}

export type ConfigImportChangeKind = 'added' | 'removed' | 'changed'
export type ConfigImportValueType = 'string' | 'number' | 'boolean' | 'array' | 'object' | 'null'

export interface ConfigImportChange {
  path: string
  kind: ConfigImportChangeKind
  type: ConfigImportValueType
}

export interface ConfigImportPreviewMeta {
  token: string
  fileName: string
  createdAt: string
  expiresAt: string
}

export interface ParsedConfigImport {
  /** Только известные верхнеуровневые настройки, без служебной обёртки. */
  config: Partial<AppConfig>
  ignoredKeys: string[]
  changes: ConfigImportChange[]
  changeCount: number
  truncated: boolean
  sections: string[]
  hasLicense: boolean
  exportedAt?: string
  version?: number
}

type PlainRecord = Record<string, unknown>

function isRecord(value: unknown): value is PlainRecord {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

function isSafeKey(key: string): boolean {
  return key !== '__proto__' && key !== 'constructor' && key !== 'prototype'
}

/**
 * Копирует данные из JSON, вырезая опасные ключи и ограничивая глубину.
 * Массивы сохраняем как есть после рекурсивной очистки: это списки хостов,
 * DC-адресов и история обоев, их форма задаётся настройками, а не файлом.
 */
interface SanitizeCounter {
  keys: number
  over: boolean
}

function sanitize(value: unknown, depth: number, counter: SanitizeCounter): unknown {
  if (depth > MAX_CONFIG_IMPORT_DEPTH) {
    counter.over = true
    return undefined
  }
  if (Array.isArray(value)) {
    const out: unknown[] = []
    for (const item of value) {
      if (++counter.keys > MAX_CONFIG_IMPORT_KEYS) {
        counter.over = true
        break
      }
      const clean = sanitize(item, depth + 1, counter)
      if (clean !== undefined) out.push(clean)
    }
    return out
  }
  if (isRecord(value)) {
    const out: PlainRecord = {}
    for (const key of Object.keys(value)) {
      if (!isSafeKey(key)) continue
      if (++counter.keys > MAX_CONFIG_IMPORT_KEYS) {
        counter.over = true
        break
      }
      const clean = sanitize(value[key], depth + 1, counter)
      if (clean !== undefined) out[key] = clean
    }
    return out
  }
  if (value === null || typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return value
  }
  return undefined
}

function copyRecord(current: PlainRecord, patch: PlainRecord, depth: number): PlainRecord {
  const result: PlainRecord = { ...current }
  for (const key of Object.keys(patch)) {
    if (!isSafeKey(key)) continue
    const value = patch[key]
    if (isRecord(value) && isRecord(result[key]) && depth < MAX_CONFIG_IMPORT_DEPTH) {
      result[key] = copyRecord(result[key] as PlainRecord, value, depth + 1)
    } else if (Array.isArray(value)) {
      result[key] = value.map((item) => isRecord(item) ? { ...item } : item)
    } else {
      result[key] = value
    }
  }
  return result
}

/**
 * Сливает проверенный импорт с текущим конфигом. Это тот же алгоритм, что
 * использует основной deepMerge для объектов и массивов, но без импорта из
 * main: файл остаётся чистым и тестируемым обычным node:test. Preview и
 * применение вызывают именно эту функцию, поэтому diff не может разойтись
 * с реальным результатом.
 */
export function mergeConfigImport(current: AppConfig, patch: Partial<AppConfig>): AppConfig {
  return copyRecord(current as unknown as PlainRecord, patch as unknown as PlainRecord, 0) as unknown as AppConfig
}

function valueType(value: unknown): ConfigImportValueType {
  if (value === null || value === undefined) return 'null'
  if (Array.isArray(value)) return 'array'
  if (typeof value === 'object') return 'object'
  return typeof value as 'string' | 'number' | 'boolean'
}

function sameValue(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (typeof a !== typeof b) return false
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false
    return JSON.stringify(a) === JSON.stringify(b)
  }
  if (isRecord(a) && isRecord(b)) {
    const ak = Object.keys(a)
    const bk = Object.keys(b)
    if (ak.length !== bk.length) return false
    for (const key of ak) {
      if (!Object.prototype.hasOwnProperty.call(b, key)) return false
      if (!sameValue(a[key], b[key])) return false
    }
    return true
  }
  return false
}

function collectPaths(
  current: unknown,
  next: unknown,
  prefix: string,
  depth: number,
  add: (change: ConfigImportChange) => void,
  limitReached: () => boolean
): void {
  if (limitReached()) return
  if (depth >= MAX_CONFIG_IMPORT_DEPTH) return
  if (!isRecord(current) || !isRecord(next)) {
    add({ path: prefix, kind: 'changed', type: valueType(next) })
    return
  }
  const keys = new Set([...Object.keys(current), ...Object.keys(next)])
  for (const key of keys) {
    if (!isSafeKey(key)) continue
    const path = prefix + '.' + key
    const hasOld = Object.prototype.hasOwnProperty.call(current, key)
    const hasNew = Object.prototype.hasOwnProperty.call(next, key)
    if (!hasOld) add({ path, kind: 'added', type: valueType(next[key]) })
    else if (!hasNew) add({ path, kind: 'removed', type: valueType(current[key]) })
    else if (isRecord(current[key]) && isRecord(next[key])) collectPaths(current[key], next[key], path, depth + 1, add, limitReached)
    else if (!sameValue(current[key], next[key])) add({ path, kind: 'changed', type: valueType(next[key]) })
    if (limitReached()) return
  }
}

function diffConfig(current: AppConfig, next: AppConfig): { changes: ConfigImportChange[]; changeCount: number; truncated: boolean } {
  const changes: ConfigImportChange[] = []
  let truncated = false
  const limitReached = (): boolean => {
    if (changes.length >= MAX_CONFIG_IMPORT_CHANGES) {
      truncated = true
      return true
    }
    return false
  }
  const add = (change: ConfigImportChange): void => {
    if (!limitReached()) changes.push(change)
  }
  if (isRecord(current) && isRecord(next)) {
    const keys = new Set([...Object.keys(current), ...Object.keys(next)])
    for (const key of keys) {
      if (!isSafeKey(key)) continue
      const hasOld = Object.prototype.hasOwnProperty.call(current, key)
      const hasNew = Object.prototype.hasOwnProperty.call(next, key)
      if (!hasOld && hasNew) add({ path: key, kind: 'added', type: valueType(next[key]) })
      else if (hasOld && !hasNew) add({ path: key, kind: 'removed', type: valueType(current[key]) })
      else if (isRecord(current[key]) && isRecord(next[key])) collectPaths(current[key], next[key], key, 0, add, limitReached)
      else if (!sameValue(current[key], next[key])) add({ path: key, kind: 'changed', type: valueType(next[key]) })
      if (limitReached()) break
    }
  }
  return { changes, changeCount: changes.length, truncated }
}

/**
 * Собирает объект, который уходит в renderer. Поля перечислены явно, без
 * spread: config с секретами остаётся в main-процессе, даже если внутренняя
 * структура ParsedConfigImport когда-нибудь обрастёт новыми полями.
 */
export function buildConfigImportPreview(
  parsed: ParsedConfigImport,
  meta: ConfigImportPreviewMeta
): ConfigImportPreview {
  return {
    token: meta.token,
    fileName: meta.fileName,
    createdAt: parsed.exportedAt ?? meta.createdAt,
    expiresAt: meta.expiresAt,
    version: parsed.version,
    exportedAt: parsed.exportedAt,
    changes: parsed.changes,
    changeCount: parsed.changeCount,
    truncated: parsed.truncated,
    ignoredKeys: parsed.ignoredKeys,
    sections: parsed.sections,
    hasLicense: parsed.hasLicense
  }
}

/**
 * Разбирает JSON-файл экспорта и возвращает безопасный предпросмотр.
 * current — уже объединённый с дефолтами конфиг: по его ключам отсекаются
 * чужие поля, а deepMerge повторяет будущее применение один в один.
 */
export function parseConfigImport(raw: string, current: AppConfig): ParsedConfigImport {
  if (Buffer.byteLength(raw, 'utf8') > MAX_CONFIG_IMPORT_BYTES) {
    throw new ConfigImportError('CONFIG_IMPORT_TOO_LARGE')
  }
  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    throw new ConfigImportError('CONFIG_IMPORT_INVALID')
  }
  if (!isRecord(data) || !isRecord(data.config)) {
    throw new ConfigImportError('CONFIG_IMPORT_INVALID')
  }
  if (data.version !== undefined && data.version !== CONFIG_IMPORT_FORMAT_VERSION) {
    throw new ConfigImportError('CONFIG_IMPORT_UNSUPPORTED_VERSION')
  }

  const counter: SanitizeCounter = { keys: 0, over: false }
  const clean = sanitize(data.config, 0, counter)
  if (!isRecord(clean)) throw new ConfigImportError('CONFIG_IMPORT_INVALID')
  // Обрезанный по лимиту конфиг нельзя показывать как полный: пользователь
  // подтвердил бы импорт, который молча потерял часть настроек.
  if (counter.over) throw new ConfigImportError('CONFIG_IMPORT_TOO_COMPLEX')

  const hasLicense = isRecord(clean.license)
    && (clean.license.plan === 'pro' || (typeof clean.license.key === 'string' && clean.license.key.trim().length > 0))

  const known = new Set(Object.keys(current))
  // Лицензия и id устройства — не настройки. Их нельзя переносить файлом:
  // подпись проверяется локально, а лимит активаций — только сервером.
  // Импорт сохраняет текущую лицензию и сообщает, что в файле был ключ.
  const protectedKeys = new Set(['license', 'licenseDeviceId'])
  const config: PlainRecord = {}
  const ignoredKeys: string[] = []
  for (const key of Object.keys(clean)) {
    if (protectedKeys.has(key)) continue
    if (!known.has(key)) {
      ignoredKeys.push(key)
      continue
    }
    config[key] = clean[key]
  }
  ignoredKeys.sort()

  const candidate = mergeConfigImport(current, config as Partial<AppConfig>)
  const diff = diffConfig(current, candidate)
  const sections = [...new Set(diff.changes.map((change) => change.path.split('.')[0]))].sort()
  const exportedAt = typeof data.exportedAt === 'string' && Number.isFinite(Date.parse(data.exportedAt))
    ? data.exportedAt
    : undefined
  const version = typeof data.version === 'number' && Number.isInteger(data.version)
    ? data.version
    : undefined

  return {
    config: config as Partial<AppConfig>,
    ignoredKeys,
    changes: diff.changes,
    changeCount: diff.changeCount,
    truncated: diff.truncated,
    sections,
    hasLicense,
    exportedAt,
    version
  }
}
