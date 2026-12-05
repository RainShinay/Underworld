import { electronApp, is, optimizer } from '@electron-toolkit/utils'
import { app, BrowserWindow, dialog, Menu, session, type WebContents } from 'electron'
import windowStateKeeper from 'electron-window-state'
import { join } from 'path'
import { pathToFileURL } from 'url'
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
import { checkAppUpdate, initAppUpdater, setAppUpdateInstallHandler } from './core/app-updater'
import { mt } from './utils/i18n'
import { refreshMediaAllowlist, registerMediaProtocol, registerMediaScheme } from './core/media-protocol'
import { bindAdaptiveZoom } from './utils/ui-scale'
import { buildAppIcon } from './utils/accent-icon'
import { paletteForConfig } from './utils/theme-palette'

app.setName(is.dev ? 'underworld-dev' : 'underworld')

// Схема для своих обоев должна быть объявлена до app.whenReady().
registerMediaScheme()

export let mainWindow: BrowserWindow | null = null
let splashWindow: BrowserWindow | null = null

/**
 * Лёгкое нативное окно заставки: показываем его через миллисекунды после
 * app.whenReady, не дожидаясь загрузки React-бандла. Оно закрывается только
 * когда основной интерфейс уже готов к показу, поэтому старт ощущается быстрее.
 */
async function showSplash(): Promise<void> {
 if (splashWindow) return
 splashWindow = new BrowserWindow({
 width: 520,
 height: 340,
 frame: false,
 resizable: false,
 movable: false,
 minimizable: false,
 maximizable: false,
 closable: false,
 skipTaskbar: true,
 alwaysOnTop: true,
 show: false,
 hasShadow: true,
 backgroundColor: '#07090e',
 webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false }
 })
 splashWindow.once('ready-to-show', () => splashWindow?.show())
 splashWindow.on('closed', () => { splashWindow = null })
 try {
 const url = is.dev && process.env['ELECTRON_RENDERER_URL']
 ? `${process.env['ELECTRON_RENDERER_URL']}/splash.html?v=${encodeURIComponent(app.getVersion())}`
 : ''
 if (url) await splashWindow.loadURL(url)
 else await splashWindow.loadFile(join(__dirname, '../renderer/splash.html'), { query: { v: app.getVersion() } })
 } catch (error) {
 appLog('warn', `Заставка не загрузилась: ${error}`)
 if (splashWindow && !splashWindow.isDestroyed()) splashWindow.destroy()
 splashWindow = null
 }
}

function closeSplash(): void {
 if (splashWindow && !splashWindow.isDestroyed()) splashWindow.destroy()
 splashWindow = null
}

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
  // Интерфейсу не нужны камера, микрофон, геолокация и уведомления браузера.
  // Разрешаем только запись в буфер обмена: на ней построены кнопки «копировать».
  session.defaultSession.setPermissionRequestHandler((_contents, permission, callback) => {
    callback(permission === 'clipboard-sanitized-write')
  })
  session.defaultSession.setPermissionCheckHandler((_contents, permission) => permission === 'clipboard-sanitized-write')
  appLog('info', `Underworld запущен (v${app.getVersion()}, ${process.platform}-${process.arch})`)
 void showSplash()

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

  // Автообновление приложения. Проверку запускаем после сплэша, чтобы старт
  // не ждал сеть; скачивание идёт в фоне. Окно предложит перезапуск.
  initAppUpdater({ onOpen: showMainWindow })
  setAppUpdateInstallHandler(async () => {
    isInstallingUpdate = true
    await cleanupServices()
  })

  // Фоновая проверка обновлений компонентов: сеть и уведомление — после того,
  // как окно и сервисы уже поднялись, чтобы не тормозить старт.
  if (appConfig.autoCheckUpdate) {
    setTimeout(() => {
      void autoCheckComponentUpdates()
    }, 4000)
    // Приложение проверяем отдельно от компонентов: у него свой канал
    // GitHub Releases и установщик NSIS. Каждые 6 часов — без навязчивости.
    const appUpdateTimer = setInterval(() => { void checkAppUpdate(false) }, 6 * 60 * 60 * 1000)
    appUpdateTimer.unref?.()
    setTimeout(() => { void checkAppUpdate(false) }, 5200)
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
let isInstallingUpdate = false

function syncKillChildren(): void {
  if (process.platform !== 'win32') return
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { spawnSync } = require('child_process') as typeof import('child_process')
    const opts = { windowsHide: true, timeout: 2000 } as const
    spawnSync('taskkill.exe', ['/F', '/IM', 'TgWsProxy_windows_7_64bit.exe', '/T'], opts)
    spawnSync('taskkill.exe', ['/F', '/IM', 'TgWsProxy_windows.exe', '/T'], opts)
    spawnSync('taskkill.exe', ['/F', '/IM', 'winws.exe', '/T'], opts)
    spawnSync('taskkill.exe', ['/F', '/IM', 'winws2.exe', '/T'], opts)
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
  // Установщик обновления уже дождался остановки сервисов в install handler.
  // Здесь нельзя preventDefault, иначе electron-updater не запустит NSIS.
  if (isInstallingUpdate) return
  if (cleanupRan) return
  appLog('info', 'Выход из приложения, остановка всех сервисов…')
  e.preventDefault()
  await cleanupServices()
  app.exit(0)
})

process.on('exit', () => syncKillChildren())
process.on('SIGINT', () => { syncKillChildren(); process.exit(0) })
process.on('SIGTERM', () => { syncKillChildren(); process.exit(0) })

/** Не пускаем окно на чужой origin: preload и IPC должны работать только
 *  для страниц приложения. */
function guardRendererNavigation(contents: WebContents, allowedHref: string): void {
  const allowed = new URL(allowedHref)
  const block = (event: Electron.Event, navigationUrl: string): void => {
    try {
      const target = new URL(navigationUrl)
      if (target.origin === allowed.origin && target.pathname === allowed.pathname) return
    } catch {
      // Некорректный URL тоже считаем попыткой уйти со страницы.
    }
    event.preventDefault()
    appLog('warn', `Навигация заблокирована: ${String(navigationUrl).slice(0, 200)}`)
  }
  contents.on('will-navigate', block)
  contents.on('will-redirect', block)
}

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
      sandbox: true
    }
  })
  mainWindowState.manage(mainWindow)
  // F12 / Ctrl+Shift+I открывают DevTools в собранной сборке: иначе пользователь
  // не может показать разработчику, что именно упало.
  if (!is.dev) {
    mainWindow.webContents.on('before-input-event', (_event, input) => {
      const key = String(input.key || '').toLowerCase()
      const devtools =
        (input.type === 'keyDown' && key === 'f12') ||
        (input.type === 'keyDown' && input.control && input.shift && key === 'i')
      if (devtools) mainWindow?.webContents.toggleDevTools()
    })
  }
  // Интерфейс масштабируется от размера окна: базовый масштаб из настроек
  // умножается на поправку для маленьких/больших окон.
  bindAdaptiveZoom(mainWindow, config.uiScale ?? 1)

  mainWindow.on('ready-to-show', () => {
    // Приложение — основной рабочий экран: на больших мониторах не оставляем
    // вокруг интерфейса чёрные поля рабочего стола.
    if (!mainWindow?.isMaximized()) mainWindow?.maximize()
    mainWindow?.show()
    mainWindow?.focus()
 closeSplash()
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

  const rendererTarget = is.dev && process.env['ELECTRON_RENDERER_URL']
    ? process.env['ELECTRON_RENDERER_URL']
    : pathToFileURL(join(__dirname, '../renderer/index.html')).href
  guardRendererNavigation(mainWindow.webContents, rendererTarget)
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(rendererTarget)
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