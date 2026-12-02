import { electronApp, is, optimizer } from '@electron-toolkit/utils'
import { app, BrowserWindow, dialog, Menu } from 'electron'
import windowStateKeeper from 'electron-window-state'
import { join } from 'path'
import { registerIpcMainHandlers } from './utils/ipc'
import { init } from './utils/init'
import { getAppConfig, getAppConfigSync } from './config'
import { startTgws, stopTgws } from './core/tgws'
import { startZapret, stopZapret } from './core/zapret'
import { startWarp, stopWarp } from './core/warp'
import { appLog } from './utils/app-logger'
import { isRunningAsAdmin } from './utils/elevation'
import { createTray, destroyTray } from './core/tray'
import { setAutoLaunch } from './core/autolaunch'
import { startWatchdog, stopWatchdog } from './core/watchdog'
import { autoCheckComponentUpdates } from './core/update-check'
import { mt } from './utils/i18n'
import { refreshMediaAllowlist, registerMediaProtocol, registerMediaScheme } from './core/media-protocol'
import { bindAdaptiveZoom } from './utils/ui-scale'
import { buildAppIcon } from './utils/accent-icon'
import { paletteForConfig } from './utils/theme-palette'

app.setName(is.dev ? 'underworld-dev' : 'underworld')

// Схема для своих обоев должна быть объявлена до app.whenReady().
registerMediaScheme()

export let mainWindow: BrowserWindow | null = null

export function showError(title: string, message: string): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('showError', title, message)
  } else {
    dialog.showErrorBox(title, message)
  }
}

if (!app.requestSingleInstanceLock()) {
  app.quit()
}

process.on('uncaughtException', (err) => {
  appLog('error', `uncaughtException: ${err.stack || err.message}`)
})
process.on('unhandledRejection', (reason) => {
  const msg = reason instanceof Error ? (reason.stack || reason.message) : String(reason)
  appLog('error', `unhandledRejection: ${msg}`)
})

app.on('second-instance', () => showMainWindow())

const syncConfig = getAppConfigSync()
if (syncConfig.disableGPU) app.disableHardwareAcceleration()

const initPromise = init()

app.whenReady().then(async () => {
  electronApp.setAppUserModelId('com.underworld.app')
  appLog('info', `Underworld запущен (v${app.getVersion()}, ${process.platform}-${process.arch})`)

  if (process.platform === 'win32' && !is.dev && !(await isRunningAsAdmin())) {
    dialog.showErrorBox(mt('dialog.adminTitle'), mt('dialog.adminBody'))
    app.quit()
    return
  }

  try {
    await initPromise
    appLog('info', 'Инициализация завершена')
  } catch (e) {
    appLog('error', `Ошибка инициализации: ${e}`)
    dialog.showErrorBox(mt('dialog.initFailed'), `${e}`)
    app.quit()
    return
  }

  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  registerIpcMainHandlers()
  registerMediaProtocol()
  const appConfig = await getAppConfig()
  refreshMediaAllowlist(appConfig.background)

  if (appConfig.tgws?.autoStart) {
    appLog('info', 'Автозапуск TG WS Proxy')
    startTgws().catch((e) => appLog('error', `Автозапуск TG WS: ${e}`))
  }
  if (appConfig.zapret?.autoStart) {
    appLog('info', 'Автозапуск Zapret')
    startZapret().catch((e) => appLog('error', `Автозапуск Zapret: ${e}`))
  }
  if (appConfig.warp?.autoStart) {
    appLog('info', 'Автозапуск WARP')
    startWarp().catch((e) => appLog('error', `Автозапуск WARP: ${e}`))
  }

  // Auto-launch setup
  if (appConfig.autoLaunch) {
    setAutoLaunch(true)
  }

  await createWindow(appConfig)

  // Create tray icon
  if (!appConfig.disableTray) {
    createTray()
  }

  // Start service watchdog
  startWatchdog()

  // Фоновая проверка обновлений компонентов: сеть и уведомление — после того,
  // как окно и сервисы уже поднялись, чтобы не тормозить старт.
  if (appConfig.autoCheckUpdate) {
    setTimeout(() => {
      void autoCheckComponentUpdates()
    }, 4000)
  }

  app.on('activate', () => {
    showMainWindow()
  })
})

app.on('window-all-closed', () => {
  // On Windows, keep running in tray unless quitting
  if (process.platform !== 'win32') {
    app.quit()
  }
})

let cleanupRan = false
let isQuitting = false

function syncKillChildren(): void {
  if (process.platform !== 'win32') return
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { spawnSync } = require('child_process') as typeof import('child_process')
    const opts = { windowsHide: true, timeout: 2000 } as const
    spawnSync('taskkill.exe', ['/F', '/IM', 'TgWsProxy_windows_7_64bit.exe', '/T'], opts)
    spawnSync('taskkill.exe', ['/F', '/IM', 'TgWsProxy_windows.exe', '/T'], opts)
    spawnSync('taskkill.exe', ['/F', '/IM', 'winws.exe', '/T'], opts)
    spawnSync('taskkill.exe', ['/F', '/IM', 'warp-plus.exe', '/T'], opts)
    for (const svc of ['WinDivert', 'windivert', 'WinDivert64', 'windivert64']) {
      spawnSync('sc.exe', ['stop', svc], opts)
    }
  } catch { /* noop */ }
}

async function cleanupServices(): Promise<void> {
  if (cleanupRan) return
  cleanupRan = true
  await Promise.race([
    Promise.all([stopTgws(), stopZapret(), stopWarp()]).catch(() => void 0),
    new Promise<void>((r) => setTimeout(r, 3000))
  ])
  syncKillChildren()
}

app.on('before-quit', async (e) => {
  isQuitting = true
  stopWatchdog()
  destroyTray()
  if (cleanupRan) return
  appLog('info', 'Выход из приложения, остановка всех сервисов…')
  e.preventDefault()
  await cleanupServices()
  app.exit(0)
})

process.on('exit', () => syncKillChildren())
process.on('SIGINT', () => { syncKillChildren(); process.exit(0) })
process.on('SIGTERM', () => { syncKillChildren(); process.exit(0) })

export async function createWindow(appConfig?: AppConfig): Promise<void> {
  const config = appConfig ?? (await getAppConfig())

  const mainWindowState = windowStateKeeper({
    defaultWidth: 1000,
    defaultHeight: 720,
    file: 'window-state.json'
  })

  Menu.setApplicationMenu(null)

  mainWindow = new BrowserWindow({
    minWidth: 720,
    minHeight: 520,
    width: mainWindowState.width,
    height: mainWindowState.height,
    x: mainWindowState.x,
    y: mainWindowState.y,
    show: false,
    frame: false,
    fullscreenable: false,
    icon: buildAppIcon(paletteForConfig(config).accent, 256),
    titleBarStyle: 'hidden',
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      spellcheck: false,
      sandbox: false
    }
  })
  mainWindowState.manage(mainWindow)
  // Интерфейс масштабируется от размера окна: базовый масштаб из настроек
  // умножается на поправку для маленьких/больших окон.
  bindAdaptiveZoom(mainWindow, config.uiScale ?? 1)

  mainWindow.on('ready-to-show', () => {
    // Приложение — основной рабочий экран: на больших мониторах не оставляем
    // вокруг интерфейса чёрные поля рабочего стола.
    if (!mainWindow?.isMaximized()) mainWindow?.maximize()
    mainWindow?.show()
    mainWindow?.focus()
  })

  mainWindow.on('close', (e) => {
    if (!isQuitting && !config.disableTray) {
      e.preventDefault()
      mainWindow?.hide()
    }
  })

  mainWindow.webContents.setWindowOpenHandler(() => {
    return { action: 'deny' }
  })

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

export function showMainWindow(): void {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore()
    mainWindow.show()
    mainWindow.focus()
  }
}