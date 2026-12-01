import { randomUUID } from 'crypto'
import { mkdir, readFile, rename, writeFile } from 'fs/promises'
import { dirname } from 'path'
import { app } from 'electron'
import { getAppConfig, replaceAppConfig } from '../config'
import { configSnapshotsPath } from '../utils/dirs'
import { appLog } from '../utils/app-logger'

/**
 * Точки восстановления конфигурации.
 *
 * Это локальная страховка, а не облачная синхронизация: файл лежит рядом с
 * config.yaml и не покидает устройство. Снимок содержит полный конфиг, включая
 * ключ лицензии и секрет TG WS, поэтому в renderer отдаются только метаданные.
 */

export const SNAPSHOT_LIMIT = 10

export type SnapshotReason = 'manual' | 'before-import' | 'before-bulk' | 'before-restore'

const REASONS: SnapshotReason[] = ['manual', 'before-import', 'before-bulk', 'before-restore']

export interface StoredConfigSnapshot {
  id: string
  createdAt: string
  reason: SnapshotReason
  label?: string
  appVersion: string
  config: AppConfig
}

interface SnapshotFile {
  version: 1
  snapshots: StoredConfigSnapshot[]
}

export interface ConfigSnapshotMeta {
  id: string
  createdAt: string
  reason: SnapshotReason
  label?: string
  appVersion: string
  themePreset?: string
  language?: string
  enabledServices: string[]
}

function emptyFile(): SnapshotFile {
  return { version: 1, snapshots: [] }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

function isSnapshot(value: unknown): value is StoredConfigSnapshot {
  if (!isRecord(value)) return false
  if (typeof value.id !== 'string' || !/^[a-f0-9-]{8,64}$/i.test(value.id)) return false
  if (typeof value.createdAt !== 'string' || !Number.isFinite(Date.parse(value.createdAt))) return false
  if (!REASONS.includes(value.reason as SnapshotReason)) return false
  if (!isRecord(value.config) || typeof value.config.appTheme !== 'string') return false
  return true
}

function toMeta(snapshot: StoredConfigSnapshot): ConfigSnapshotMeta {
  const cfg = snapshot.config
  const enabledServices = [
    cfg.tgws?.enabled ? 'tgws' : '',
    cfg.zapret?.enabled ? 'zapret' : '',
    cfg.warp?.enabled ? 'warp' : '',
    cfg.hosts?.enabled ? 'hosts' : ''
  ].filter(Boolean)
  return {
    id: snapshot.id,
    createdAt: snapshot.createdAt,
    reason: snapshot.reason,
    label: snapshot.label,
    appVersion: snapshot.appVersion,
    themePreset: cfg.themePreset,
    language: cfg.language,
    enabledServices
  }
}

let queue: Promise<void> = Promise.resolve()

function serial<T>(task: () => Promise<T>): Promise<T> {
  const result = queue.then(task, task)
  queue = result.then(() => undefined, () => undefined)
  return result
}

async function readFileSafe(): Promise<SnapshotFile> {
  try {
    const raw = await readFile(configSnapshotsPath(), 'utf8')
    if (raw.length > 2_000_000) {
      appLog('warn', 'Файл снимков конфигурации слишком большой — пропущен')
      return emptyFile()
    }
    const parsed: unknown = JSON.parse(raw)
    if (!isRecord(parsed) || parsed.version !== 1 || !Array.isArray(parsed.snapshots)) {
      return emptyFile()
    }
    return {
      version: 1,
      snapshots: parsed.snapshots.filter(isSnapshot).slice(0, SNAPSHOT_LIMIT)
    }
  } catch {
    return emptyFile()
  }
}

async function writeFileSafe(data: SnapshotFile): Promise<void> {
  const path = configSnapshotsPath()
  await mkdir(dirname(path), { recursive: true })
  const tmp = `${path}.tmp`
  await writeFile(tmp, JSON.stringify(data, null, 2), { encoding: 'utf8', mode: 0o600 })
  await rename(tmp, path)
}

function cloneConfig(config: AppConfig): AppConfig {
  return JSON.parse(JSON.stringify(config)) as AppConfig
}

async function createUnlocked(reason: SnapshotReason, label?: string): Promise<ConfigSnapshotMeta> {
  const file = await readFileSafe()
  const cfg = await getAppConfig()
  const snapshot: StoredConfigSnapshot = {
    id: randomUUID(),
    createdAt: new Date().toISOString(),
    reason,
    label: label?.trim().slice(0, 80) || undefined,
    appVersion: app.getVersion(),
    config: cloneConfig(cfg)
  }
  file.snapshots = [snapshot, ...file.snapshots].slice(0, SNAPSHOT_LIMIT)
  await writeFileSafe(file)
  appLog('info', `Создан снимок конфигурации: ${reason} (${snapshot.id})`)
  return toMeta(snapshot)
}

/** Создаёт снимок текущего конфига. Все снимки хранятся локально, максимум 10. */
export function createConfigSnapshot(reason: SnapshotReason = 'manual', label?: string): Promise<ConfigSnapshotMeta> {
  return serial(() => createUnlocked(reason, label))
}

export async function listConfigSnapshots(): Promise<ConfigSnapshotMeta[]> {
  const file = await readFileSafe()
  return file.snapshots.map(toMeta)
}

export async function deleteConfigSnapshot(id: string): Promise<boolean> {
  return serial(async () => {
    const file = await readFileSafe()
    const next = file.snapshots.filter((snapshot) => snapshot.id !== id)
    if (next.length === file.snapshots.length) return false
    await writeFileSafe({ version: 1, snapshots: next })
    return true
  })
}

/**
 * Восстанавливает снимок целиком. Перед заменой создаётся ещё один снимок
 * текущего состояния, чтобы откат самого отката не потерял настройки.
 *
 * Сервисы не перезапускаются здесь: renderer показывает «нужен перезапуск»,
 * иначе уже запущенные процессы остались бы со старым конфигом.
 */
export async function restoreConfigSnapshot(id: string): Promise<{ restored: true; needsRelaunch: true }> {
  const file = await readFileSafe()
  const snapshot = file.snapshots.find((item) => item.id === id)
  if (!snapshot) throw new Error('SNAPSHOT_NOT_FOUND')
  if (!isRecord(snapshot.config) || typeof snapshot.config.appTheme !== 'string') {
    throw new Error('SNAPSHOT_INVALID')
  }
  await createConfigSnapshot('before-restore')
  await replaceAppConfig(snapshot.config)
  appLog('info', `Конфигурация восстановлена из снимка: ${snapshot.createdAt}`)
  return { restored: true, needsRelaunch: true }
}
