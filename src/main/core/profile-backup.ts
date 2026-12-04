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
  profileBackupEnvelopeInfo,
  profileBackupStats,
  validateProfileBackupPayload
} from './profile-backup-format'
import { CLOUD_PROFILE_BACKUP_MAX_BYTES } from '../../shared/cloud-profile-backup'
import type { ProfileBackupPayload, ProfileBackupStats } from './profile-backup-format'
import { readSubStore, writeSubStore } from './subscriptions'

const PENDING_TTL_MS = 10 * 60_000
const PENDING_LIMIT = 3

interface PendingRestore {
  at: number
  fileName: string
  payload: ProfileBackupPayload
  /** Cloud previews are authorized by the account's Pro plan on the server. */
  cloud?: boolean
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

interface EncryptedProfileBackup {
  raw: string
  bytes: number
  createdAt: string
  appVersion: string
  stats: ProfileBackupStats
}

async function encryptCurrentProfile(passphrase: string): Promise<EncryptedProfileBackup> {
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
  const bytes = Buffer.byteLength(raw, 'utf8')
  if (bytes > MAX_PROFILE_BACKUP_BYTES) {
    throw new ProfileBackupError('BACKUP_TOO_LARGE')
  }
  return {
    raw,
    bytes,
    createdAt: payload.createdAt,
    appVersion: payload.appVersion,
    stats: profileBackupStats(payload)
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

    const built = await encryptCurrentProfile(passphrase)
    await writePrivateFile(result.filePath, built.raw)
    appLog('info', 'Шифрованный бэкап профилей создан: ' + basename(result.filePath) + ' (' + built.stats.accounts + ' аккаунтов, ' + built.stats.subscriptions + ' подписок)')
    return {
      path: result.filePath,
      bytes: built.bytes,
      createdAt: built.createdAt,
      ...built.stats
    }
  })
}

export interface ProfileBackupCloudBuild extends ProfileBackupStats {
  raw: string
  bytes: number
  createdAt: string
  appVersion: string
}

/**
 * Собирает шифрованный конверт для отправки в облако. Пароль используется
 * только локально; наружу уходит непрозрачный JSON и ничего больше.
 */
export async function buildProfileBackupForCloud(password: unknown): Promise<ProfileBackupCloudBuild> {
  return withBackupLock('create', async () => {
    const passphrase = assertProfileBackupPassword(password)
    const built = await encryptCurrentProfile(passphrase)
    if (built.bytes > CLOUD_PROFILE_BACKUP_MAX_BYTES) {
      throw new ProfileBackupError('BACKUP_TOO_LARGE')
    }
    appLog('info', 'Создан шифрованный конверт для облачного бэкапа: ' + built.stats.accounts + ' аккаунтов, ' + built.stats.subscriptions + ' подписок')
    return {
      raw: built.raw,
      bytes: built.bytes,
      createdAt: built.createdAt,
      appVersion: built.appVersion,
      ...built.stats
    }
  })
}

/**
 * Скачивает конверт, проверяет пароль и готовит предпросмотр. Замена настроек
 * по-прежнему требует отдельного applyProfileBackup с одноразовым токеном.
 */
export async function stageCloudProfileBackup(rawValue: unknown, password: unknown): Promise<ProfileBackupPreview> {
  return withBackupLock('inspect', async () => {
    const passphrase = assertProfileBackupPassword(password)
    if (typeof rawValue !== 'string' || rawValue.length === 0) {
      throw new ProfileBackupError('BACKUP_INVALID')
    }
    const bytes = Buffer.byteLength(rawValue, 'utf8')
    if (bytes > CLOUD_PROFILE_BACKUP_MAX_BYTES) throw new ProfileBackupError('BACKUP_TOO_LARGE')
    const payload = await decodeProfileBackup(rawValue, passphrase)
    const fileName = 'underworld-cloud-' + payload.createdAt.slice(0, 10) + PROFILE_BACKUP_EXTENSION
    const token = randomUUID()
    prunePending()
    pending.set(token, { at: Date.now(), fileName, payload, cloud: true })
    appLog('info', 'Облачный бэкап профилей проверен: ' + payload.createdAt)
    return makePreview(token, fileName, payload)
  })
}

/** Сохраняет облачный конверт на диск без расшифровки: пароль не нужен. */
export async function saveCloudProfileBackup(rawValue: unknown): Promise<{ path: string; bytes: number } | null> {
  return withBackupLock('create', async () => {
    if (typeof rawValue !== 'string' || rawValue.length === 0) {
      throw new ProfileBackupError('BACKUP_INVALID')
    }
    const bytes = Buffer.byteLength(rawValue, 'utf8')
    if (bytes > CLOUD_PROFILE_BACKUP_MAX_BYTES) throw new ProfileBackupError('BACKUP_TOO_LARGE')
    profileBackupEnvelopeInfo(rawValue)
    const win = parentWindow()
    const options = {
      title: mt('dialog.backupCreate'),
      defaultPath: nextFileName(),
      filters: [{ name: mt('dialog.backupFilter'), extensions: [PROFILE_BACKUP_EXTENSION.slice(1)] }]
    }
    const result = win ? await dialog.showSaveDialog(win, options) : await dialog.showSaveDialog(options)
    if (result.canceled || !result.filePath) return null
    await writePrivateFile(result.filePath, rawValue)
    appLog('info', 'Облачный бэкап сохранён на диск: ' + basename(result.filePath))
    return { path: result.filePath, bytes }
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
    if (typeof token !== 'string' || token.length === 0 || token.length > 64) {
      throw new ProfileBackupError('BACKUP_INVALID')
    }
    const entry = pending.get(token)
    if (!entry || Date.now() - entry.at > PENDING_TTL_MS) {
      throw new ProfileBackupError('BACKUP_INVALID')
    }
    // Локальные файлы требуют ключ Pro. Облачные копии уже проверены
    // сервером на плане аккаунта; повторная локальная проверка ломала вход.
    if (!entry.cloud) await requirePro('profiles-sync')
    pending.delete(token)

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
