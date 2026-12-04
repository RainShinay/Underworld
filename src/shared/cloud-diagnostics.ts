/**
 * Чистые типы и парсеры облачной истории диагностики.
 *
 * Модуль общий для main и renderer: на сервер уходят только дата, версия,
 * счётчики и короткие названия проблем. Пути, конфиг, ключи и секреты не
 * могут попасть в payload даже при повреждённой локальной записи.
 */
const BATCH_LIMIT = 20
const RUN_LIMIT = 100
const ISSUE_LIMIT = 12
const ISSUE_MAX = 160
const MAX_TOTAL = 1000
const MAX_TOOK_MS = 5 * 60 * 1000
const MAX_FUTURE_MS = 5 * 60 * 1000
const ID_RE = /^[A-Za-z0-9-]{8,64}$/
const ISO_RE = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/
const VERSION_RE = /^[A-Za-z0-9._+ -]{1,40}$/
const ISSUE_RE = /^[\p{L}\p{N} ._+:/()\-→]{1,160}$/u

export interface CloudDiagnosticsUploadInput {
  id: string
  appVersion: string
  createdAt: string
  tookMs: number | null
  total: number
  counts: { ok: number; warn: number; fail: number }
  issues: string[]
}

export interface CloudDiagnosticsUploadRun {
  id: string
  appVersion: string
  createdAt: string
  tookMs: number | null
  total: number
  counts: { ok: number; warn: number; fail: number }
  issues: string[]
}

export interface CloudDiagnosticsRunData {
  id: string
  appVersion: string
  createdAt: string
  tookMs: number | null
  total: number
  counts: { ok: number; warn: number; fail: number }
  issues: string[]
  receivedAt: string
}

export interface CloudDiagnosticsHistoryData {
  runs: CloudDiagnosticsRunData[]
  retentionDays: number
  limit: number
}

export interface CloudDiagnosticsUploadData extends CloudDiagnosticsHistoryData {
  accepted: number
  skippedStale: number
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function asInteger(value: unknown, min: number, max: number): number | null {
  return Number.isInteger(value) && Number(value) >= min && Number(value) <= max ? Number(value) : null
}

function asIso(value: unknown): string | null {
  if (typeof value !== 'string' || !ISO_RE.test(value)) return null
  const time = Date.parse(value)
  return Number.isFinite(time) ? new Date(time).toISOString() : null
}

function cleanIssue(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const label = value.trim().replace(/\s+/g, ' ')
  if (label.length < 1 || label.length > ISSUE_MAX || !ISSUE_RE.test(label)) return null
  return label
}

function cleanIssues(value: unknown): string[] | null {
  if (value === undefined || value === null) return []
  if (!Array.isArray(value)) return null
  const issues: string[] = []
  for (const item of value.slice(0, ISSUE_LIMIT)) {
    const label = cleanIssue(item)
    if (label && !issues.includes(label)) issues.push(label)
  }
  return issues
}

function readCounts(value: unknown, total: number): { ok: number; warn: number; fail: number } | null {
  if (!isRecord(value)) return null
  const ok = asInteger(value.ok, 0, MAX_TOTAL)
  const warn = asInteger(value.warn, 0, MAX_TOTAL)
  const fail = asInteger(value.fail, 0, MAX_TOTAL)
  if (ok === null || warn === null || fail === null || ok + warn + fail !== total) return null
  return { ok, warn, fail }
}

function readVersion(value: unknown): string {
  if (typeof value !== 'string') return 'unknown'
  const version = value.trim()
  return VERSION_RE.test(version) ? version : 'unknown'
}

/** Готовит только разрешённые сервером поля для явной отправки. */
export function buildCloudDiagnosticsUpload(entries: readonly CloudDiagnosticsUploadInput[]): {
  runs: CloudDiagnosticsUploadRun[]
  skipped: number
} {
  const list = Array.isArray(entries) ? entries : []
  const runs: CloudDiagnosticsUploadRun[] = []
  const seen = new Set<string>()
  let skipped = Math.max(0, list.length - BATCH_LIMIT)
  for (const entry of list.slice(0, BATCH_LIMIT)) {
    if (!isRecord(entry) || typeof entry.id !== 'string' || !ID_RE.test(entry.id) || seen.has(entry.id)) {
      skipped += 1
      continue
    }
    const createdAt = asIso(entry.createdAt)
    if (!createdAt || Date.parse(createdAt) > Date.now() + MAX_FUTURE_MS) {
      skipped += 1
      continue
    }
    const total = asInteger(entry.total, 0, MAX_TOTAL)
    if (total === null) {
      skipped += 1
      continue
    }
    const counts = readCounts(entry.counts, total)
    const issues = cleanIssues(entry.issues)
    if (!counts || !issues) {
      skipped += 1
      continue
    }
    let tookMs: number | null = null
    if (entry.tookMs !== undefined && entry.tookMs !== null) {
      tookMs = asInteger(entry.tookMs, 0, MAX_TOOK_MS)
      if (tookMs === null) {
        skipped += 1
        continue
      }
    }
    seen.add(entry.id)
    runs.push({
      id: entry.id,
      appVersion: readVersion(entry.appVersion),
      createdAt,
      tookMs,
      total,
      counts,
      issues
    })
  }
  return { runs, skipped }
}

function normalizeRun(value: unknown): CloudDiagnosticsRunData | null {
  if (!isRecord(value) || typeof value.id !== 'string' || !ID_RE.test(value.id)) return null
  const createdAt = asIso(value.createdAt)
  const receivedAt = asIso(value.receivedAt)
  const total = asInteger(value.total, 0, MAX_TOTAL)
  if (!createdAt || !receivedAt || total === null) return null
  const counts = readCounts(value.counts, total)
  const issues = cleanIssues(value.issues)
  if (!counts || !issues) return null
  let tookMs: number | null = null
  if (value.tookMs !== undefined && value.tookMs !== null) {
    tookMs = asInteger(value.tookMs, 0, MAX_TOOK_MS)
    if (tookMs === null) return null
  }
  return {
    id: value.id,
    appVersion: readVersion(value.appVersion),
    createdAt,
    tookMs,
    total,
    counts,
    issues,
    receivedAt
  }
}

function normalizeRuns(value: unknown): CloudDiagnosticsRunData[] | null {
  if (!Array.isArray(value)) return null
  const runs: CloudDiagnosticsRunData[] = []
  const seen = new Set<string>()
  for (const item of value.slice(0, RUN_LIMIT)) {
    const run = normalizeRun(item)
    if (run && !seen.has(run.id)) {
      seen.add(run.id)
      runs.push(run)
    }
  }
  return runs
}

export function parseCloudDiagnosticsHistory(value: unknown): CloudDiagnosticsHistoryData | null {
  if (!isRecord(value)) return null
  const runs = normalizeRuns(value.runs)
  const retentionDays = asInteger(value.retentionDays, 1, 365)
  const limit = asInteger(value.limit, 1, RUN_LIMIT)
  if (!runs || retentionDays === null || limit === null) return null
  return { runs, retentionDays, limit }
}

export function parseCloudDiagnosticsUpload(value: unknown): CloudDiagnosticsUploadData | null {
  const history = parseCloudDiagnosticsHistory(value)
  if (!history || !isRecord(value)) return null
  const accepted = asInteger(value.accepted, 0, BATCH_LIMIT)
  const skippedStale = asInteger(value.skippedStale, 0, BATCH_LIMIT)
  if (accepted === null || skippedStale === null) return null
  return { ...history, accepted, skippedStale }
}

export function parseCloudDiagnosticsRemoved(value: unknown): number | null {
  if (!isRecord(value)) return null
  return asInteger(value.removed, 0, RUN_LIMIT)
}

export interface CloudDiagnosticsComparison {
  before: CloudDiagnosticsRunData
  after: CloudDiagnosticsRunData
  delta: { total: number; ok: number; warn: number; fail: number; tookMs: number | null }
  issues: { added: string[]; removed: string[] }
}

/**
 * Сравнивает две облачные проверки по уже валидированным метаданным.
 * Полный отчёт не нужен и не запрашивается: видно только счётчики,
 * длительность и добавленные/исчезнувшие названия проблем.
 */
export function compareCloudDiagnosticsRuns(beforeValue: unknown, afterValue: unknown): CloudDiagnosticsComparison | null {
  const before = normalizeRun(beforeValue)
  const after = normalizeRun(afterValue)
  if (!before || !after || before.id === after.id) return null
  const removed = before.issues.filter((issue) => !after.issues.includes(issue))
  const added = after.issues.filter((issue) => !before.issues.includes(issue))
  return {
    before,
    after,
    delta: {
      total: after.total - before.total,
      ok: after.counts.ok - before.counts.ok,
      warn: after.counts.warn - before.counts.warn,
      fail: after.counts.fail - before.counts.fail,
      tookMs: before.tookMs !== null && after.tookMs !== null ? after.tookMs - before.tookMs : null
    },
    issues: { added, removed }
  }
}
