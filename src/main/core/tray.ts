import { Tray, app, BrowserWindow, ipcMain, screen } from 'electron'
import { is } from '@electron-toolkit/utils'
import { join } from 'path'
import { pathToFileURL } from 'url'
import { getTgwsStatus, startTgws, stopTgws } from './tgws'
import { getZapretStatus, startZapret, stopZapret } from './zapret'
import { getWarpStatus, startWarp, stopWarp } from './warp'
import { appLog } from '../utils/app-logger'
import { mt } from '../utils/i18n'
import { getAppConfigSync, patchAppConfig } from '../config/app'
import { THEME_PRESETS, isThemePreset, presetMeta } from '../../shared/theme-presets'
import { currentPalette } from '../utils/theme-palette'
import { buildAccentIcon, refreshAppWindowIcons } from '../utils/accent-icon'

type TrayServiceId = 'tgws' | 'zapret' | 'warp'

interface TrayServiceView {
  id: TrayServiceId
  name: string
  state: CoreStatusState
  active: boolean
  busy: boolean
}

interface TrayThemeView {
  id: AppThemePreset
  label: string
  accent: string
  accent2: string
  surface: string
  gradient?: string
  animated?: boolean
}

interface TrayStateView {
  services: TrayServiceView[]
  activeCount: number
  total: number
  allActive: boolean
  busy: boolean
  theme: TrayThemeView
  themes: TrayThemeView[]
  accent: string
  accent2: string
  reduced: boolean
  language: string
}

const TRAY_WIDTH = 368
const TRAY_HEIGHT = 530

let tray: Tray | null = null
let trayWindow: BrowserWindow | null = null
let blurTimer: ReturnType<typeof setTimeout> | null = null
let ipcRegistered = false

function showMainWindow(): void {
  const win = BrowserWindow.getAllWindows().find(
    (candidate) => candidate !== trayWindow && !candidate.webContents.getURL().startsWith('data:')
  )
  if (!win) return
  if (win.isMinimized()) win.restore()
  win.show()
  win.focus()
}

const serviceView = (id: TrayServiceId, name: string, state: CoreStatusState): TrayServiceView => ({
  id,
  name,
  state,
  active: state === 'running',
  busy: state === 'starting' || state === 'stopping'
})

function getTrayState(): TrayStateView {
  const cfg = getAppConfigSync()
  const services: TrayServiceView[] = [
    serviceView('tgws', 'TG WS Proxy', getTgwsStatus().state),
    serviceView('zapret', 'Zapret', getZapretStatus().state),
    serviceView('warp', 'WARP', getWarpStatus().state)
  ]
  const meta = presetMeta(cfg.themePreset)
  const palette = currentPalette()
  const themes: TrayThemeView[] = THEME_PRESETS.map((preset) => ({
    id: preset.id,
    label: preset.label,
    accent: preset.accent,
    accent2: preset.accent2 ?? preset.accent,
    surface: preset.surface,
    gradient: preset.gradient,
    animated: preset.animated
  }))
  return {
    services,
    activeCount: services.filter((service) => service.active).length,
    total: services.length,
    allActive: services.every((service) => service.active),
    busy: services.some((service) => service.busy),
    theme: {
      id: meta.id,
      label: meta.label,
      accent: meta.accent,
      accent2: meta.accent2 ?? meta.accent,
      surface: meta.surface,
      gradient: meta.gradient,
      animated: meta.animated
    },
    themes,
    accent: palette.accent,
    accent2: palette.accent2,
    reduced: cfg.motionLevel === 'reduced',
    language: cfg.language ?? 'ru-RU'
  }
}

function sendTrayState(): void {
  if (!trayWindow || trayWindow.isDestroyed()) return
  trayWindow.webContents.send('tray:state', getTrayState())
}

function hideTrayPopover(): void {
  if (blurTimer) {
    clearTimeout(blurTimer)
    blurTimer = null
  }
  if (trayWindow && !trayWindow.isDestroyed() && trayWindow.isVisible()) {
    trayWindow.hide()
  }
}

function positionTrayPopover(): void {
  if (!tray || !trayWindow) return
  const bounds = tray.getBounds()
  const display = screen.getDisplayNearestPoint({
    x: Math.round(bounds.x + bounds.width / 2),
    y: Math.round(bounds.y + bounds.height / 2)
  })
  const area = display.workArea
  const gap = 10
  let x = Math.round(bounds.x + bounds.width / 2 - TRAY_WIDTH / 2)
  let y = bounds.y - TRAY_HEIGHT - gap

  if (y < area.y + gap) {
    y = bounds.y + bounds.height + gap
  }

  x = Math.min(Math.max(x, area.x + gap), area.x + area.width - TRAY_WIDTH - gap)
  y = Math.min(Math.max(y, area.y + gap), area.y + area.height - TRAY_HEIGHT - gap)
  trayWindow.setPosition(x, y, false)
}

function trayPageUrl(): string {
 const devBase = process.env['ELECTRON_RENDERER_URL']
 if (is.dev && devBase) return devBase.replace(/\/$/, '') + '/tray.html'
 return pathToFileURL(join(__dirname, '../renderer/tray.html')).href
}

function createTrayPopover(): BrowserWindow {
  const win = new BrowserWindow({
    width: TRAY_WIDTH,
    height: TRAY_HEIGHT,
    show: false,
    frame: false,
    transparent: true,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    hasShadow: false,
    backgroundColor: '#00000000',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      spellcheck: false,
      sandbox: true
    }
  })
  win.setMenuBarVisibility(false)
  win.setAlwaysOnTop(true, 'pop-up-menu')
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
 const allowedTrayUrl = new URL(trayPageUrl())
 const guardTrayNavigation = (event: Electron.Event, navigationUrl: string): void => {
 try {
 const target = new URL(navigationUrl)
 if (target.origin === allowedTrayUrl.origin && target.pathname === allowedTrayUrl.pathname) return
 } catch {
 // Некорректный URL — тоже попытка уйти со страницы.
 }
 event.preventDefault()
 appLog('warn', 'Навигация трея заблокирована: ' + String(navigationUrl).slice(0, 200))
 }
 win.webContents.on('will-navigate', guardTrayNavigation)
 win.webContents.on('will-redirect', guardTrayNavigation)

  win.on('blur', () => {
    if (!win.isVisible()) return
    if (blurTimer) clearTimeout(blurTimer)
    blurTimer = setTimeout(() => {
      blurTimer = null
      if (win.isVisible()) win.hide()
    }, 140)
  })
  win.on('hide', () => {
    if (blurTimer) {
      clearTimeout(blurTimer)
      blurTimer = null
    }
  })
  win.on('closed', () => {
    if (trayWindow === win) trayWindow = null
  })
  win.webContents.on('before-input-event', (_event, input) => {
    if (input.key === 'Escape') hideTrayPopover()
  })

  return win
}

async function openTrayPopover(): Promise<void> {
  if (!tray) return
  if (!trayWindow || trayWindow.isDestroyed()) {
    trayWindow = createTrayPopover()
 await trayWindow.loadURL(trayPageUrl())
  }
  if (!trayWindow || trayWindow.isDestroyed()) return
  sendTrayState()
  positionTrayPopover()
  trayWindow.show()
  trayWindow.focus()
}

function toggleTrayPopover(): void {
  if (trayWindow && !trayWindow.isDestroyed() && trayWindow.isVisible()) {
    hideTrayPopover()
    return
  }
  void openTrayPopover().catch((error) => {
    appLog('warn', `tray popover: ${error instanceof Error ? error.message : String(error)}`)
  })
}

function refreshSoon(delays = [250, 1600]): void {
  for (const delay of delays) setTimeout(updateTrayMenu, delay)
}

function handleTrayAction(action: string): void {
  if (action === 'show') {
    hideTrayPopover()
    showMainWindow()
    return
  }
  if (action === 'quit') {
    app.quit()
    return
  }
  if (action === 'hide') {
    hideTrayPopover()
    return
  }
  if (action === 'start-all') {
    startTgws().catch(() => void 0)
    startZapret().catch(() => void 0)
    startWarp().catch(() => void 0)
    refreshSoon()
    return
  }
  if (action === 'stop-all') {
    stopTgws().catch(() => void 0)
    stopZapret().catch(() => void 0)
    stopWarp().catch(() => void 0)
    refreshSoon()
    return
  }
  if (action === 'toggle-tgws') {
    if (getTgwsStatus().state === 'running') stopTgws().catch(() => void 0)
    else startTgws().catch(() => void 0)
    refreshSoon()
    return
  }
  if (action === 'toggle-zapret') {
    if (getZapretStatus().state === 'running') stopZapret().catch(() => void 0)
    else startZapret().catch(() => void 0)
    refreshSoon()
    return
  }
  if (action === 'toggle-warp') {
    if (getWarpStatus().state === 'running') stopWarp().catch(() => void 0)
    else startWarp().catch(() => void 0)
    refreshSoon()
  }
}

async function setTrayTheme(value: unknown): Promise<void> {
  if (!isThemePreset(value)) return
  const cfg = getAppConfigSync()
  if (cfg.themePreset === value) return
  await patchAppConfig({ themePreset: value } as Partial<AppConfig>)
  updateTrayMenu()
  refreshAppWindowIcons(currentPalette().accent)
}

function registerTrayIpc(): void {
  if (ipcRegistered) return
  ipcRegistered = true
  ipcMain.handle('tray:getState', () => getTrayState())
  ipcMain.on('tray:action', (_event, action) => {
    if (typeof action === 'string') handleTrayAction(action)
  })
  ipcMain.on('tray:setTheme', (_event, themeId) => {
    void setTrayTheme(themeId).catch((error) => {
      appLog('warn', `tray theme: ${error instanceof Error ? error.message : String(error)}`)
    })
  })
  ipcMain.on('tray:hide', () => hideTrayPopover())
}

export function createTray(): void {
  if (tray) return

  const { accent } = currentPalette()
  const icon = buildAccentIcon(accent, 16)
  if (icon.isEmpty()) appLog('warn', mt('tray.emptyIcon'))

  tray = new Tray(icon)
  tray.setToolTip('Underworld')
  registerTrayIpc()

  // ЛКМ и ПКМ открывают собственный popover: нативное меню Windows не умеет
  // ни темы, ни нормальные переключатели.
  tray.on('click', () => toggleTrayPopover())
  tray.on('right-click', () => toggleTrayPopover())

  appLog('info', mt('tray.created'))
}

export function updateTrayMenu(): void {
  if (!tray) return

  const state = getTrayState()
  tray.setToolTip(mt('tray.tooltip', { n: state.activeCount }))
  tray.setImage(buildAccentIcon(state.accent, 16))
  sendTrayState()
}

export function destroyTray(): void {
  if (trayWindow && !trayWindow.isDestroyed()) {
    trayWindow.destroy()
    trayWindow = null
  }
  if (tray) {
    tray.destroy()
    tray = null
  }
}
