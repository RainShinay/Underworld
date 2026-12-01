import { Tray, app, BrowserWindow, ipcMain, Menu, type MenuItemConstructorOptions } from 'electron'
import { getTgwsStatus, startTgws, stopTgws } from './tgws'
import { getZapretStatus, startZapret, stopZapret } from './zapret'
import { getWarpStatus, startWarp, stopWarp } from './warp'
import { appLog } from '../utils/app-logger'
import { mt } from '../utils/i18n'
import { getAppConfigSync } from '../config/app'
import { accent2ForPreset, accentForPreset } from '../../shared/theme-presets'
import { accentForBackground } from '../../shared/background-accent'
import { buildAccentIcon } from '../utils/accent-icon'

function showMainWindow(): void {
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

/**
 * Нативное контекстное меню трея. В отличие от отдельного BrowserWindow оно
 * принадлежит оболочке Windows: открывается по ПКМ, закрывается вместе с
 * областью уведомлений и не висит поверх других окон.
 */
function buildNativeMenu(): Menu {
  const services = [
    { id: 'tgws' as const, label: 'TG WS Proxy', state: getTgwsStatus().state },
    { id: 'zapret' as const, label: 'Zapret', state: getZapretStatus().state },
    { id: 'warp' as const, label: 'WARP', state: getWarpStatus().state }
  ]
  const running = services.filter((service) => service.state === 'running').length
  const busy = services.some((service) => service.state === 'starting' || service.state === 'stopping')
  const allRunning = services.every((service) => service.state === 'running')

  const template: MenuItemConstructorOptions[] = [
    {
      label: mt('tray.summary', { n: running }),
      enabled: false
    },
    { type: 'separator' },
    ...services.map((service) => ({
      label: `${service.label} — ${serviceDetail(service.state)}`,
      enabled: !busy,
      click: () => handleTrayAction(`toggle-${service.id}`)
    })),
    { type: 'separator' },
    {
      label: mt('tray.startAll'),
      enabled: !busy && !allRunning,
      click: () => handleTrayAction('start-all')
    },
    {
      label: mt('tray.stopAll'),
      enabled: !busy && running > 0,
      click: () => handleTrayAction('stop-all')
    },
    { type: 'separator' },
    {
      label: mt('tray.show'),
      click: () => showMainWindow()
    },
    {
      label: mt('tray.quit'),
      click: () => app.quit()
    }
  ]

  return Menu.buildFromTemplate(template)
}

function handleTrayAction(action: string): void {
  if (action === 'show') {
    showMainWindow()
    return
  }
  if (action === 'quit') {
    app.quit()
    return
  }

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

export function createTray(): void {
  if (tray) return

  const { accent } = currentPalette()
  const icon = buildAccentIcon(accent, 16)
  if (icon.isEmpty()) appLog('warn', mt('tray.emptyIcon'))

  tray = new Tray(icon)
  tray.setToolTip('Underworld')
  tray.setContextMenu(buildNativeMenu())

  // Нативное меню открывается по ПКМ само: не перехватываем right-click,
  // иначе Windows может показать два меню. ЛКМ и двойной клик — окно.
  tray.on('click', () => showMainWindow())
  tray.on('double-click', () => showMainWindow())

  // Диагностический мостик для скриншотов и e2e: в собранном приложении
  // канала нет, поэтому наружу ничего не торчит.
  if (!app.isPackaged) {
    ipcMain.on('tray:preview', () => {
      updateTrayMenu()
      tray?.popUpContextMenu()
    })
  }

  appLog('info', mt('tray.created'))
}

export function updateTrayMenu(): void {
  if (!tray) return

  const { accent } = currentPalette()
  const runningCount = [getTgwsStatus().state, getZapretStatus().state, getWarpStatus().state].filter(
    (state) => state === 'running'
  ).length

  tray.setToolTip(mt('tray.tooltip', { n: runningCount }))
  tray.setImage(buildAccentIcon(accent, 16))
  // Меню — снимок состояния на момент обновления. setContextMenu заменяет
  // его целиком, поэтому открытое нативное меню не показывает старый статус.
  tray.setContextMenu(buildNativeMenu())
}

export function destroyTray(): void {
  if (tray) {
    tray.destroy()
    tray = null
  }
}
