import { BrowserWindow, app, dialog } from 'electron'
import { randomBytes, randomUUID } from 'crypto'
import { lstat, readFile, rename, unlink, writeFile } from 'fs/promises'
import { basename } from 'path'
import { getAppConfig, replaceAppConfig } from '../config'
import { appLog } from '../utils/app-logger'
import { mt } from '../utils/i18n'
import { createConfigSnapshot } from './config-snapshots'
import { requirePro } from './license'
import {
  MAX_PROFILE_BACKUP_BYTES,
  PROFILE_BACKUP_EXTENSION,
  ProfileBackupError,
  assertProfileBackupPassword,
  decodeProfileBackup,
  encodeProfileBackup,
  profileBackupStats,
  validateProfileBackupPayload
} from './profile-backup-format'
import type { ProfileBackupPayload, ProfileBackupStats } from './profile-backup-format'
import { readSubStore, writeSubStore } from './subscriptions'

const PENDING_TTL_MS = 10 * 60_000
const PENDING_LIMIT = 3

interface PendingRestore {
  at: number
  fileName: string
  payload: ProfileBackupPayload
}

export interface ProfileBackupCreateResult extends ProfileBackupStats {
  path: string
  bytes: number
  createdAt: string
}

export interface ProfileBackupPreview extends ProfileBackupStats {
  token: string
  fileName: string
  createdAt: string
  appVersion: string
  expiresAt: string
}

export interface ProfileBackupApplyResult extends ProfileBackupStats {
  restored: true
  needsRelaunch: true
}

const pending = new Map<string, PendingRestore>()
let busyWith: 'create' | 'inspect' | 'apply' | null = null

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

async function withBackupLock<T>(kind: 'create' | 'inspect' | 'apply', task: () => Promise<T>): Promise<T> {
  if (busyWith !== null) {
    throw new ProfileBackupError('BACKUP_BUSY', mt('err.backupBusy'))
  }
  busyWith = kind
  try {
    return await task()
  } finally {
    busyWith = null
  }
}

function nextFileName(): string {
  return 'underworld-backup-' + new Date().toISOString().slice(0, 10) + PROFILE_BACKUP_EXTENSION
}

async function writePrivateFile(path: string, data: string): Promise<void> {
  const temp = path + '.' + randomBytes(4).toString('hex') + '.tmp'
  try {
    await writeFile(temp, data, { encoding: 'utf8', mode: 0o600, flag: 'wx' })
    await rename(temp, path)
  } catch (error) {
    await unlink(temp).catch(() => undefined)
    throw error
  }
}

function makePreview(token: string, fileName: string, payload: ProfileBackupPayload): ProfileBackupPreview {
  const stats = profileBackupStats(payload)
  return {
    token,
    fileName,
    createdAt: payload.createdAt,
    appVersion: payload.appVersion,
    expiresAt: new Date(Date.now() + PENDING_TTL_MS).toISOString(),
    ...stats
  }
}

/**
 * Сохраняет зашифрованную копию профилей, подписок и настроек.
 *
 * Пароль не записывается ни в файл, ни в журнал. Экспорт требует Pro:
 * без подписи лицензии окно даже не открывается.
 */
export async function createProfileBackup(password: unknown): Promise<ProfileBackupCreateResult | null> {
  return withBackupLock('create', async () => {
    await requirePro('profiles-sync')
    const passphrase = assertProfileBackupPassword(password)
    const win = parentWindow()
    const options = {
      title: mt('dialog.backupCreate'),
      defaultPath: nextFileName(),
      filters: [{ name: mt('dialog.backupFilter'), extensions: [PROFILE_BACKUP_EXTENSION.slice(1)] }]
    }
    const result = win ? await dialog.showSaveDialog(win, options) : await dialog.showSaveDialog(options)
    if (result.canceled || !result.filePath) return null

    const config = await getAppConfig()
    const store = readSubStore()
    const payload = validateProfileBackupPayload({
      version: 1,
      createdAt: new Date().toISOString(),
      appVersion: app.getVersion(),
      config,
      store
    })
    const raw = await encodeProfileBackup(payload, passphrase)
    if (Buffer.byteLength(raw, 'utf8') > MAX_PROFILE_BACKUP_BYTES) {
      throw new ProfileBackupError('BACKUP_TOO_LARGE')
    }
    await writePrivateFile(result.filePath, raw)
    const stats = profileBackupStats(payload)
    appLog('info', 'Шифрованный бэкап профилей создан: ' + basename(result.filePath) + ' (' + stats.accounts + ' аккаунтов, ' + stats.subscriptions + ' подписок)')
    return {
      path: result.filePath,
      bytes: Buffer.byteLength(raw, 'utf8'),
      createdAt: payload.createdAt,
      ...stats
    }
  })
}

/**
 * Проверяет выбранный файл и пароль, но ничего не меняет. Восстановление
 * выполняет отдельный вызов с одноразовым токеном и явным подтверждением.
 */
export async function inspectProfileBackup(password: unknown): Promise<ProfileBackupPreview | null> {
  return withBackupLock('inspect', async () => {
    await requirePro('profiles-sync')
    const passphrase = assertProfileBackupPassword(password)
    const win = parentWindow()
    const options = {
      title: mt('dialog.backupOpen'),
      filters: [{ name: mt('dialog.backupFilter'), extensions: [PROFILE_BACKUP_EXTENSION.slice(1)] }],
      properties: ['openFile' as const]
    }
    const result = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options)
    if (result.canceled || result.filePaths.length === 0) return null
    const path = result.filePaths[0]
    const info = await lstat(path)
    if (!info.isFile()) throw new ProfileBackupError('BACKUP_INVALID')
    if (info.size <= 0 || info.size > MAX_PROFILE_BACKUP_BYTES) {
      throw new ProfileBackupError('BACKUP_TOO_LARGE')
    }
    const raw = await readFile(path, 'utf8')
    const payload = await decodeProfileBackup(raw, passphrase)
    const token = randomUUID()
    prunePending()
    pending.set(token, { at: Date.now(), fileName: basename(path), payload })
    const stats = profileBackupStats(payload)
    appLog('info', 'Бэкап профилей проверен: ' + basename(path) + ' (' + stats.accounts + ' аккаунтов, ' + stats.subscriptions + ' подписок)')
    return makePreview(token, basename(path), payload)
  })
}

/**
 * Применяет проверенный бэкап. Перед записью делает снимок текущего конфига,
 * а при ошибке возвращает прежние настройки и хранилище подписок.
 */
export async function applyProfileBackup(token: unknown): Promise<ProfileBackupApplyResult> {
  return withBackupLock('apply', async () => {
    await requirePro('profiles-sync')
    if (typeof token !== 'string' || token.length === 0 || token.length > 64) {
      throw new ProfileBackupError('BACKUP_INVALID')
    }
    const entry = pending.get(token)
    pending.delete(token)
    if (!entry || Date.now() - entry.at > PENDING_TTL_MS) {
      throw new ProfileBackupError('BACKUP_INVALID')
    }

    let previousConfig: AppConfig
    let previousStore: SubStore
    try {
      previousConfig = await getAppConfig()
      previousStore = readSubStore()
    } catch (error) {
      appLog('error', 'Не удалось прочитать текущее состояние перед восстановлением: ' + String(error))
      throw error
    }

    try {
      await createConfigSnapshot('before-restore')
    } catch (error) {
      appLog('warn', 'Не удалось создать снимок перед восстановлением: ' + String(error))
    }

    let storeWritten = false
    try {
      writeSubStore(entry.payload.store)
      storeWritten = true
      await replaceAppConfig(entry.payload.config)
    } catch (error) {
      if (storeWritten) {
        try {
          writeSubStore(previousStore)
        } catch (rollbackError) {
          appLog('error', 'Не удалось вернуть прежние подписки после ошибки: ' + String(rollbackError))
        }
      }
      try {
        await replaceAppConfig(previousConfig)
      } catch (rollbackError) {
        appLog('error', 'Не удалось вернуть прежний конфиг после ошибки: ' + String(rollbackError))
      }
      appLog('error', 'Восстановление из бэкапа отменено: ' + String(error))
      throw error
    }

    const stats = profileBackupStats(entry.payload)
    appLog('info', 'Профили и настройки восстановлены из бэкапа: ' + entry.fileName + ' (' + stats.accounts + ' аккаунтов, ' + stats.subscriptions + ' подписок)')
    return { restored: true, needsRelaunch: true, ...stats }
  })
}

/** Забывает проверенный бэкап: токен одноразовый и живёт не больше 10 минут. */
export function cancelProfileBackup(token: unknown): boolean {
  if (typeof token !== 'string' || token.length === 0 || token.length > 64) return false
  return pending.delete(token)
}
