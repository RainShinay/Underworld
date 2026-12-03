import { app, BrowserWindow } from 'electron'
import { autoUpdater, type ProgressInfo, type UpdateInfo } from 'electron-updater'
import { appLog } from '../utils/app-logger'
import { mt } from '../utils/i18n'
import { notify } from './notifications'

/**
 * Автообновление самого Underworld.
 *
 * electron-builder кладёт в установщик app-update.yml с GitHub-репозиторием;
 * electron-updater сам скачивает latest.yml и дифференциальный блок. Мы не
 * устанавливаем обновление молча: показываем окно при входе и ждём выбора
 * «Сейчас» или «Позже». Скачивание идёт в фоне, чтобы к моменту нажатия
 * файл уже был готов.
 */

export type AppUpdateStatus =
  | 'unsupported'
  | 'idle'
  | 'checking'
  | 'available'
  | 'downloading'
  | 'downloaded'
  | 'installing'
  | 'error'

export interface AppUpdateState {
  status: AppUpdateStatus
  currentVersion: string
  latestVersion?: string
  releaseName?: string
  releaseNotes?: string
  releaseDate?: string
  percent?: number
  bytesPerSecond?: number
  transferred?: number
  total?: number
  message?: string
  /** Проверку запустил пользователь, а не таймер: ошибку показываем заметнее. */
  manual: boolean
  upToDate: boolean
  lastCheckedAt?: string
}

interface InitOptions {
  onOpen: () => void
}

type BeforeInstall = () => Promise<void> | void

let initialized = false
let onOpenWindow: () => void = () => undefined
let beforeInstall: BeforeInstall | null = null
let installRequested = false
let notifiedVersion: string | null = null
const listeners = new Set<(state: AppUpdateState) => void>()

const state: AppUpdateState = {
  status: 'idle',
  currentVersion: app.getVersion(),
  manual: false,
  upToDate: false
}

function snapshot(): AppUpdateState {
  return { ...state }
}

function broadcast(): void {
  const value = snapshot()
  for (const listener of listeners) {
    try {
      listener(value)
    } catch {
      /* подписчик мог закрыться */
    }
  }
  for (const window of BrowserWindow.getAllWindows()) {
    if (window.isDestroyed()) continue
    try {
      window.webContents.send('app-update:state', value)
    } catch {
      /* окно закрывается */
    }
  }
}

function setState(patch: Partial<AppUpdateState>): void {
  Object.assign(state, patch)
  broadcast()
}

function errorText(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error)
  // В текст ошибки не должны попадать токены и полные URL с query.
  return raw.replace(/https?:\/\/[^\s]+/g, (url) => {
    try {
      return new URL(url).origin
    } catch {
      return 'network'
    }
  }).slice(0, 400)
}

function stripNotes(value: string): string {
  return value
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<li[^>]*>/gi, '• ')
    .replace(/<\/li>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, 2400)
}

function notesText(info: UpdateInfo): string {
  const notes = info.releaseNotes
  if (!notes) return ''
  if (typeof notes === 'string') return stripNotes(notes)
  return stripNotes(notes.map((item) => item.note || '').filter(Boolean).join('\n\n'))
}

function notifyReady(): void {
  const version = state.latestVersion || ''
  if (!version || notifiedVersion === version) return
  notifiedVersion = version
  notify(
    mt('notify.appUpdateReadyTitle'),
    mt('notify.appUpdateReadyBody', { version }),
    onOpenWindow
  )
}

function applyProgress(info: ProgressInfo): void {
  setState({
    status: 'downloading',
    percent: Math.max(0, Math.min(100, Math.round(info.percent || 0))),
    bytesPerSecond: info.bytesPerSecond,
    transferred: info.transferred,
    total: info.total
  })
}

export function initAppUpdater(options: InitOptions): void {
  onOpenWindow = options.onOpen
  if (initialized) return
  initialized = true
  state.currentVersion = app.getVersion()

  if (!app.isPackaged) {
    state.status = 'unsupported'
    state.message = 'Auto-update works in the installed build'
    broadcast()
    return
  }

  // Свой логгер: не даём electron-updater писать в консоль в обход файла.
  autoUpdater.logger = {
    info: (message?: unknown) => appLog('info', `[app-update] ${String(message ?? '')}`),
    warn: (message?: unknown) => appLog('warn', `[app-update] ${String(message ?? '')}`),
    error: (message?: unknown) => appLog('error', `[app-update] ${String(message ?? '')}`),
    debug: (message?: unknown) => appLog('debug', `[app-update] ${String(message ?? '')}`)
  }
  autoUpdater.autoDownload = true
  autoUpdater.autoInstallOnAppQuit = false
  autoUpdater.allowDowngrade = false
  autoUpdater.allowPrerelease = false

  autoUpdater.on('checking-for-update', () => {
    setState({ status: 'checking', upToDate: false, message: undefined })
  })

  autoUpdater.on('update-available', (info: UpdateInfo) => {
    appLog('info', `[app-update] доступна версия ${info.version}`)
    setState({
      status: 'available',
      latestVersion: info.version,
      releaseName: typeof info.releaseName === 'string' ? info.releaseName : undefined,
      releaseNotes: notesText(info),
      releaseDate: info.releaseDate,
      percent: 0,
      message: undefined,
      upToDate: false,
      lastCheckedAt: new Date().toISOString()
    })
  })

  autoUpdater.on('update-not-available', (info: UpdateInfo) => {
    appLog('info', `[app-update] обновлений нет, текущая ${app.getVersion()}`)
    setState({
      status: 'idle',
      latestVersion: info.version,
      releaseName: undefined,
      releaseNotes: undefined,
      releaseDate: undefined,
      percent: undefined,
      bytesPerSecond: undefined,
      transferred: undefined,
      total: undefined,
      message: undefined,
      upToDate: true,
      lastCheckedAt: new Date().toISOString()
    })
  })

  autoUpdater.on('download-progress', applyProgress)

  autoUpdater.on('update-downloaded', (info: UpdateInfo) => {
    appLog('info', `[app-update] версия ${info.version} загружена, ждём установки`)
    setState({
      status: 'downloaded',
      latestVersion: info.version,
      releaseName: typeof info.releaseName === 'string' ? info.releaseName : state.releaseName,
      releaseNotes: notesText(info) || state.releaseNotes,
      releaseDate: info.releaseDate || state.releaseDate,
      percent: 100,
      message: undefined
    })
    notifyReady()
  })

  autoUpdater.on('error', (error: Error) => {
    // Ошибка фоновой проверки не должна пугать пользователя: окно обновления
    // показывается только при наличии версии, а статус доступен в настройках.
    appLog('warn', `[app-update] ${errorText(error)}`)
    setState({
      status: state.status === 'downloaded' ? 'downloaded' : 'error',
      message: errorText(error),
      manual: state.manual
    })
  })

  broadcast()
}

export function getAppUpdateState(): AppUpdateState {
  return snapshot()
}

export function subscribeAppUpdate(listener: (value: AppUpdateState) => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export async function checkAppUpdate(manual = false): Promise<AppUpdateState> {
  if (!app.isPackaged) {
    setState({ status: 'unsupported', manual, message: 'Auto-update works in the installed build' })
    return snapshot()
  }
  if (state.status === 'checking' || state.status === 'downloading' || state.status === 'installing') {
    return snapshot()
  }
  state.manual = manual
  setState({ status: 'checking', upToDate: false, message: undefined })
  try {
    await autoUpdater.checkForUpdates()
  } catch (error) {
    appLog('warn', `[app-update] проверка не удалась: ${errorText(error)}`)
    setState({
      status: 'error',
      manual,
      message: errorText(error),
      lastCheckedAt: new Date().toISOString()
    })
  }
  return snapshot()
}

export function setAppUpdateInstallHandler(handler: BeforeInstall): void {
  beforeInstall = handler
}

export async function installAppUpdate(): Promise<void> {
  if (state.status !== 'downloaded') throw new Error('UPDATE_NOT_READY')
  if (installRequested) return
  installRequested = true
  setState({ status: 'installing', message: undefined })
  try {
    if (beforeInstall) await beforeInstall()
    // quitAndInstall завершает приложение и запускает установщик. Перед этим
    // main/index.ts останавливает сетевые сервисы и снимает WinDivert.
    setImmediate(() => {
      try {
        autoUpdater.quitAndInstall(false, true)
      } catch (error) {
        installRequested = false
        appLog('error', `[app-update] установка не запустилась: ${errorText(error)}`)
        setState({ status: 'downloaded', message: errorText(error) })
      }
    })
  } catch (error) {
    installRequested = false
    setState({ status: 'downloaded', message: errorText(error) })
    throw error
  }
}

export function markAppUpdatePromptSeen(): void {
  // Отдельного хранилища нет: «Позже» действует до конца текущего запуска.
  // Состояние остаётся downloaded, поэтому установить можно из настроек.
}