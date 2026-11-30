import { Tray, app, BrowserWindow, ipcMain } from 'electron'
import { getTgwsStatus, startTgws, stopTgws } from './tgws'
import { getZapretStatus, startZapret, stopZapret } from './zapret'
import { getWarpStatus, startWarp, stopWarp } from './warp'
import { appLog } from '../utils/app-logger'
import { mt } from '../utils/i18n'
import { getAppConfigSync } from '../config/app'
import { accent2ForPreset, accentForPreset } from '../../shared/theme-presets'
import { accentForBackground } from '../../shared/background-accent'
import { buildAccentIcon } from '../utils/accent-icon'
import {
  closeTrayMenu,
  destroyTrayMenu,
  initTrayMenu,
  openTrayMenu,
  updateTrayMenuState,
  type TrayMenuState
} from './tray-menu'

function showMainWindow(): void {
  // Окно tray-меню тоже живёт в BrowserWindow.getAllWindows(); нельзя
  // показывать его вместо приложения.
  const wins = BrowserWindow.getAllWindows()
  const win = wins.find((candidate) => !candidate.webContents.getURL().startsWith('data:')) ?? wins[0]
  if (win) {
    if (win.isMinimized()) win.restore()
    win.show()
    win.focus()
  }
}

let tray: Tray | null = null

const serviceDetail = (state: CoreStatusState): string => {
  switch (state) {
    case 'running':
      return mt('tray.working')
    case 'starting':
      return mt('tray.starting')
    case 'stopping':
      return mt('tray.stopping')
    case 'error':
      return mt('tray.error')
    default:
      return mt('tray.stopped')
  }
}

function buildMenuState(accent: string, accent2: string): TrayMenuState {
  const services = [
    { id: 'tgws' as const, label: 'TG WS Proxy', state: getTgwsStatus().state },
    { id: 'zapret' as const, label: 'Zapret', state: getZapretStatus().state },
    { id: 'warp' as const, label: 'WARP', state: getWarpStatus().state }
  ]
  return {
    accent,
    accent2,
    summary: mt('tray.services'),
    services: services.map((service) => ({
      ...service,
      detail: serviceDetail(service.state)
    })),
    labels: {
      startAll: mt('tray.startAll'),
      stopAll: mt('tray.stopAll'),
      show: mt('tray.show'),
      quit: mt('tray.quit')
    }
  }
}

function currentPalette(): { accent: string; accent2: string } {
  const cfg = getAppConfigSync()
  const fromBackground = accentForBackground(cfg.background)
  if (fromBackground) {
    return { accent: fromBackground.accent, accent2: fromBackground.accent2 }
  }
  return {
    accent: accentForPreset(cfg.themePreset),
    accent2: accent2ForPreset(cfg.themePreset)
  }
}

function handleTrayAction(action: string): void {
  if (action === 'close') {
    closeTrayMenu()
    return
  }
  if (action === 'show') {
    closeTrayMenu()
    showMainWindow()
    return
  }
  if (action === 'quit') {
    closeTrayMenu()
    app.quit()
    return
  }

  closeTrayMenu()
  if (action === 'start-all') {
    startTgws().catch(() => void 0)
    startZapret().catch(() => void 0)
    startWarp().catch(() => void 0)
    setTimeout(updateTrayMenu, 2000)
    return
  }
  if (action === 'stop-all') {
    stopTgws().catch(() => void 0)
    stopZapret().catch(() => void 0)
    stopWarp().catch(() => void 0)
    setTimeout(updateTrayMenu, 2000)
    return
  }
  if (action === 'toggle-tgws') {
    if (getTgwsStatus().state === 'running') stopTgws().catch(() => void 0)
    else startTgws().catch(() => void 0)
    setTimeout(updateTrayMenu, 1500)
    return
  }
  if (action === 'toggle-zapret') {
    if (getZapretStatus().state === 'running') stopZapret().catch(() => void 0)
    else startZapret().catch(() => void 0)
    setTimeout(updateTrayMenu, 1500)
    return
  }
  if (action === 'toggle-warp') {
    if (getWarpStatus().state === 'running') stopWarp().catch(() => void 0)
    else startWarp().catch(() => void 0)
    setTimeout(updateTrayMenu, 1500)
  }
}

function openTrayFromIcon(): void {
  if (!tray) return
  const { accent, accent2 } = currentPalette()
  tray.setImage(buildAccentIcon(accent, 16))
  openTrayMenu(tray.getBounds(), buildMenuState(accent, accent2))
}

export function createTray(): void {
  if (tray) return

  const { accent } = currentPalette()
  const icon = buildAccentIcon(accent, 16)
  if (icon.isEmpty()) appLog('warn', mt('tray.emptyIcon'))

  tray = new Tray(icon)
  tray.setToolTip('Underworld')
  initTrayMenu(handleTrayAction)
  updateTrayMenu()

  // Правая кнопка открывает кастомное окно: нативное меню Windows не
  // поддерживает ни скругления, ни акцент, ни живое состояние сервисов.
  tray.on('right-click', () => openTrayFromIcon())
  tray.on('double-click', () => showMainWindow())

  // Диагностический мостик для скриншотов и e2e: в собранном приложении
  // канала нет, поэтому наружу ничего не торчит.
  if (!app.isPackaged) {
    ipcMain.on('tray:preview', () => openTrayFromIcon())
  }

  appLog('info', mt('tray.created'))
}

export function updateTrayMenu(): void {
  if (!tray) return

  const { accent, accent2 } = currentPalette()
  const tgwsState = getTgwsStatus().state
  const zapretState = getZapretStatus().state
  const warpState = getWarpStatus().state
  const runningCount = [tgwsState, zapretState, warpState].filter((state) => state === 'running').length

  tray.setToolTip(mt('tray.tooltip', { n: runningCount }))
  tray.setImage(buildAccentIcon(accent, 16))
  updateTrayMenuState(buildMenuState(accent, accent2))
}

export function destroyTray(): void {
  destroyTrayMenu()
  if (tray) {
    tray.destroy()
    tray = null
  }
}
