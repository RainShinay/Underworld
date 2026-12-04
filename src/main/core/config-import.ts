import { BrowserWindow, app, dialog } from 'electron'
import { randomUUID } from 'crypto'
import { lstat, readFile } from 'fs/promises'
import { basename } from 'path'
import { getAppConfig, replaceAppConfig } from '../config'
import { appLog } from '../utils/app-logger'
import { mt } from '../utils/i18n'
import { createConfigSnapshot } from './config-snapshots'
import {
  ConfigImportError,
  MAX_CONFIG_IMPORT_BYTES,
  buildConfigImportPreview,
  mergeConfigImport,
  parseConfigImport
} from './config-import-format'
import type { ConfigImportChange } from './config-import-format'

/**
 * Двухшаговый импорт конфигурации.
 *
 * Раньше выбранный JSON сразу применялся к настройкам: один клик по чужому
 * файлу мог поменять десятки параметров, включая ключ лицензии и адрес API.
 * Теперь inspect только читает и проверяет файл, а применение требует
 * одноразовый токен из явного подтверждения. В предпросмотр уходят только
 * пути изменений и типы значений, без самих значений: в конфиге есть секреты.
 */

const PENDING_TTL_MS = 10 * 60_000
const PENDING_LIMIT = 3

interface PendingImport {
  at: number
  fileName: string
  config: Partial<AppConfig>
  changeCount: number
}

export interface ConfigImportPreview {
  token: string
  fileName: string
  createdAt: string
  expiresAt: string
  version?: number
  exportedAt?: string
  changes: ConfigImportChange[]
  changeCount: number
  truncated: boolean
  ignoredKeys: string[]
  sections: string[]
  hasLicense: boolean
}

export interface ConfigImportApplyResult {
  restored: true
  needsRelaunch: true
  changeCount: number
}

const pending = new Map<string, PendingImport>()
let busyWith: 'inspect' | 'apply' | null = null

function prunePending(): void {
  const now = Date.now()
  for (const [token, entry] of pending) {
    if (now - entry.at > PENDING_TTL_MS) pending.delete(token)
  }
  while (pending.size >= PENDING_LIMIT) {
    const oldest = pending.keys().next().value
    if (oldest === undefined) break
    pending.delete(oldest)
  }
}

function parentWindow(): BrowserWindow | null {
  return BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0] ?? null
}

async function withImportLock<T>(kind: 'inspect' | 'apply', task: () => Promise<T>): Promise<T> {
  if (busyWith !== null) {
    throw new ConfigImportError('CONFIG_IMPORT_BUSY', mt('err.importBusy'))
  }
  busyWith = kind
  try {
    return await task()
  } finally {
    busyWith = null
  }
}

function isSafeToken(token: unknown): token is string {
  return typeof token === 'string' && token.length > 0 && token.length <= 64
}

/**
 * Открывает файл и показывает безопасный предпросмотр, ничего не записывая.
 * Снимок текущего конфига создаётся позже — только при подтверждённом импорте.
 */
export async function inspectConfigImport(): Promise<ConfigImportPreview | null> {
  return withImportLock('inspect', async () => {
    const win = parentWindow()
    const options = {
      title: mt('dialog.importConfig'),
      filters: [{ name: 'JSON', extensions: ['json'] }],
      properties: ['openFile' as const]
    }
    const result = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options)
    if (result.canceled || result.filePaths.length === 0) return null

    const path = result.filePaths[0]
    const info = await lstat(path)
    if (!info.isFile()) throw new ConfigImportError('CONFIG_IMPORT_INVALID')
    if (info.size <= 0) throw new ConfigImportError('CONFIG_IMPORT_INVALID')
    if (info.size > MAX_CONFIG_IMPORT_BYTES) {
      throw new ConfigImportError('CONFIG_IMPORT_TOO_LARGE')
    }
    const raw = await readFile(path, 'utf8')
    if (Buffer.byteLength(raw, 'utf8') > MAX_CONFIG_IMPORT_BYTES) {
      throw new ConfigImportError('CONFIG_IMPORT_TOO_LARGE')
    }

    const current = await getAppConfig()
    const parsed = parseConfigImport(raw, current)
    const token = randomUUID()
    const now = Date.now()
    const fileName = basename(path)
    prunePending()
    pending.set(token, {
      at: now,
      fileName,
      config: parsed.config,
      changeCount: parsed.changeCount
    })
    appLog(
      'info',
      'Импорт конфигурации проверен: ' + fileName + ' (' + parsed.changeCount + ' изменений, ' + parsed.ignoredKeys.length + ' неизвестных полей)'
    )
    return buildConfigImportPreview(parsed, {
      token,
      fileName,
      createdAt: new Date(now).toISOString(),
      expiresAt: new Date(now + PENDING_TTL_MS).toISOString()
    })
  })
}

/**
 * Применяет проверенный импорт. Токен одноразовый, снимок обязателен: если
 * его не удалось создать, импорт не начинается. При ошибке записи пытаемся
 * вернуть прежний конфиг, чтобы работающий процесс не остался с чужими
 * настройками до следующего запуска.
 */
export async function applyConfigImport(token: unknown): Promise<ConfigImportApplyResult> {
  return withImportLock('apply', async () => {
    if (!isSafeToken(token)) throw new ConfigImportError('CONFIG_IMPORT_INVALID')
    const entry = pending.get(token)
    pending.delete(token)
    if (!entry) throw new ConfigImportError('CONFIG_IMPORT_NOT_FOUND')
    if (Date.now() - entry.at > PENDING_TTL_MS) throw new ConfigImportError('CONFIG_IMPORT_EXPIRED')

    let previous: AppConfig
    try {
      previous = await getAppConfig()
    } catch (error) {
      appLog('error', 'Не удалось прочитать конфиг перед импортом: ' + String(error))
      throw new ConfigImportError('CONFIG_IMPORT_WRITE_FAILED', String(error))
    }

    try {
      await createConfigSnapshot('before-import')
    } catch (error) {
      appLog('error', 'Не удалось создать снимок перед импортом: ' + String(error))
      throw new ConfigImportError('CONFIG_IMPORT_SNAPSHOT_FAILED', String(error))
    }

    try {
      // Слияние повторяет предпросмотр: предпросмотр считался от текущего
      // конфига, а импорт применяется к актуальному состоянию на момент
      // подтверждения — пользователь мог поменять настройку в другом окне.
      const candidate = mergeConfigImport(previous, entry.config)
      await replaceAppConfig(candidate)
    } catch (error) {
      try {
        await replaceAppConfig(previous)
      } catch (rollbackError) {
        appLog('error', 'Не удалось вернуть прежний конфиг после ошибки импорта: ' + String(rollbackError))
      }
      appLog('error', 'Импорт конфигурации отменён: ' + String(error))
      throw new ConfigImportError('CONFIG_IMPORT_WRITE_FAILED', String(error))
    }

    appLog('info', 'Конфигурация импортирована: ' + entry.fileName + ' (' + entry.changeCount + ' изменений), версия приложения ' + app.getVersion())
    return { restored: true, needsRelaunch: true, changeCount: entry.changeCount }
  })
}

/** Забывает проверенный импорт. Токен одноразовый и живёт не больше 10 минут. */
export function cancelConfigImport(token: unknown): boolean {
  if (!isSafeToken(token)) return false
  return pending.delete(token)
}
