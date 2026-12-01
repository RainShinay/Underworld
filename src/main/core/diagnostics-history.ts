import { randomUUID } from 'crypto'
import { mkdir, readFile, rename, stat, writeFile } from 'fs/promises'
import { dirname } from 'path'
import { app } from 'electron'
import { diagnosticsHistoryPath } from '../utils/dirs'
import { appLog } from '../utils/app-logger'
import type { DiagnosticsReport, DiagResult } from './diagnostics'

/** Сколько последних прогонов храним на диске. */
export const DIAGNOSTICS_HISTORY_LIMIT = 20
const MAX_FILE_BYTES = 2 * 1024 * 1024
const MAX_ITEMS = 100
const MAX_NAME = 300
const MAX_DETAIL = 1000
const MAX_TOOK_MS = 5 * 60 * 1000

interface StoredDiagnosticsEntry {
  id: string
  createdAt: string
  appVersion: string
  tookMs?: number
  report: DiagnosticsReport
}

interface StoredDiagnosticsFile {
  version: 1
  entries: StoredDiagnosticsEntry[]
}

export interface DiagnosticsCounts {
  ok: number
  warn: number
  fail: number
}

export interface DiagnosticsHistoryMeta {
  id: string
  createdAt: string
  appVersion: string
  tookMs: number | null
  total: number
  counts: DiagnosticsCounts
  /** Названия проверок со статусом warn/fail — для компактной строки истории. */
  issues: string[]
}

function emptyFile(): StoredDiagnosticsFile {
  return { version: 1, entries: [] }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function cleanItems(value: unknown): DiagResult[] {
  if (!Array.isArray(value)) return []
  return value.slice(0, MAX_ITEMS).filter(isRecord).map((item) => ({
    name: String(item.name ?? '').slice(0, MAX_NAME),
    status: item.status === 'ok' || item.status === 'warn' || item.status === 'fail' ? item.status : 'warn',
    detail: String(item.detail ?? '').slice(0, MAX_DETAIL)
  }))
}

function cleanReport(value: unknown): DiagnosticsReport {
  const report = isRecord(value) ? value : {}
  return {
    binaries: cleanItems(report.binaries),
    dns: cleanItems(report.dns),
    connectivity: cleanItems(report.connectivity),
    system: cleanItems(report.system)
  }
}

function normalizeEntry(value: unknown): StoredDiagnosticsEntry | null {
  if (!isRecord(value)) return null
  const id = typeof value.id === 'string' && /^[a-zA-Z0-9-]{8,64}$/.test(value.id) ? value.id : null
  const date = new Date(String(value.createdAt ?? ''))
  if (!id || Number.isNaN(date.getTime())) return null
  const rawTook = Number(value.tookMs)
  const tookMs = Number.isFinite(rawTook) && rawTook >= 0 ? Math.min(Math.round(rawTook), MAX_TOOK_MS) : undefined
  return {
    id,
    createdAt: date.toISOString(),
    appVersion: String(value.appVersion ?? '').slice(0, 40),
    ...(tookMs === undefined ? {} : { tookMs }),
    report: cleanReport(value.report)
  }
}

async function readHistory(): Promise<StoredDiagnosticsFile> {
  const file = diagnosticsHistoryPath()
  try {
    const info = await stat(file)
    if (info.size > MAX_FILE_BYTES) {
      appLog('warn', `История диагностики пропущена: файл больше ${MAX_FILE_BYTES} байт`)
      return emptyFile()
    }
    const parsed: unknown = JSON.parse(await readFile(file, 'utf8'))
    if (!isRecord(parsed) || !Array.isArray(parsed.entries)) return emptyFile()
    const entries = parsed.entries
      .map(normalizeEntry)
      .filter((entry): entry is StoredDiagnosticsEntry => entry !== null)
      .slice(0, DIAGNOSTICS_HISTORY_LIMIT)
    return { version: 1, entries }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      appLog('warn', `Не удалось прочитать историю диагностики: ${String(error)}`)
    }
    return emptyFile()
  }
}

async function writeHistory(data: StoredDiagnosticsFile): Promise<void> {
  const file = diagnosticsHistoryPath()
  const serialized = JSON.stringify(data)
  if (Buffer.byteLength(serialized, 'utf8') > MAX_FILE_BYTES) {
    throw new Error('DIAGNOSTICS_HISTORY_TOO_LARGE')
  }
  await mkdir(dirname(file), { recursive: true })
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`
  await writeFile(tmp, serialized, 'utf8')
  await rename(tmp, file)
}

// Все операции с файлом идут по очереди: параллельные прогоны не должны
// затирать записи друг друга.
let queue: Promise<void> = Promise.resolve()
function serial<T>(fn: () => Promise<T>): Promise<T> {
  const run = queue.then(fn, fn)
  queue = run.then(() => undefined, () => undefined)
  return run
}

function toMeta(entry: StoredDiagnosticsEntry): DiagnosticsHistoryMeta {
  const all = [...entry.report.binaries, ...entry.report.dns, ...entry.report.connectivity, ...entry.report.system]
  const counts: DiagnosticsCounts = { ok: 0, warn: 0, fail: 0 }
  for (const item of all) counts[item.status] += 1
  const issues = [...new Set(all.filter((item) => item.status !== 'ok').map((item) => item.name))].slice(0, 5)
  return {
    id: entry.id,
    createdAt: entry.createdAt,
    appVersion: entry.appVersion,
    tookMs: entry.tookMs ?? null,
    total: all.length,
    counts,
    issues
  }
}

export function listDiagnosticsHistory(): Promise<DiagnosticsHistoryMeta[]> {
  return serial(async () => {
    const data = await readHistory()
    return data.entries.map(toMeta)
  })
}

export function getDiagnosticsHistoryReport(id: string): Promise<DiagnosticsReport | null> {
  return serial(async () => {
    const data = await readHistory()
    return data.entries.find((entry) => entry.id === id)?.report ?? null
  })
}

export function clearDiagnosticsHistory(): Promise<number> {
  return serial(async () => {
    const data = await readHistory()
    const removed = data.entries.length
    await writeHistory(emptyFile())
    appLog('info', `История диагностики очищена: ${removed} записей`)
    return removed
  })
}

/** Сохраняет уже готовый отчёт. Ошибка записи не должна ломать саму диагностику. */
export function addDiagnosticsHistory(report: DiagnosticsReport, tookMs: number): Promise<DiagnosticsHistoryMeta> {
  return serial(async () => {
    const data = await readHistory()
    const safeReport = cleanReport(report)
    const entry: StoredDiagnosticsEntry = {
      id: randomUUID(),
      createdAt: new Date().toISOString(),
      appVersion: app.getVersion(),
      tookMs: Math.min(Math.max(Math.round(tookMs), 0), MAX_TOOK_MS),
      report: safeReport
    }
    const next = { version: 1 as const, entries: [entry, ...data.entries].slice(0, DIAGNOSTICS_HISTORY_LIMIT) }
    await writeHistory(next)
    return toMeta(entry)
  })
}
