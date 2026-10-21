import { Tray, Menu, nativeImage, app, BrowserWindow } from 'electron'
import { getTgwsStatus, startTgws, stopTgws } from './tgws'
import { getZapretStatus, startZapret, stopZapret } from './zapret'
import { getWarpStatus, startWarp, stopWarp } from './warp'
import { appLog } from '../utils/app-logger'

function showMainWindow(): void {
  const wins = BrowserWindow.getAllWindows()
  if (wins.length > 0) {
    const win = wins[0]
    if (win.isMinimized()) win.restore()
    win.show()
    win.focus()
  }
}

let tray: Tray | null = null

export function createTray(): void {
  if (tray) return

  // Create a simple 16x16 icon (white circle on transparent bg)
  const iconSize = 16
  const canvas = Buffer.alloc(iconSize * iconSize * 4, 0)
  // Draw a simple filled circle
  const cx = iconSize / 2
  const cy = iconSize / 2
  const r = iconSize / 2 - 1
  for (let y = 0; y < iconSize; y++) {
    for (let x = 0; x < iconSize; x++) {
      const dist = Math.sqrt((x - cx) ** 2 + (y - cy) ** 2)
      if (dist <= r) {
        const idx = (y * iconSize + x) * 4
        canvas[idx] = 255     // R
        canvas[idx + 1] = 255 // G
        canvas[idx + 2] = 255 // B
        canvas[idx + 3] = 255 // A
      }
    }
  }
  const icon = nativeImage.createFromBuffer(canvas)

  tray = new Tray(icon)
  tray.setToolTip('Underworld')
  updateTrayMenu()

  tray.on('double-click', () => showMainWindow())

  appLog('info', 'Трей создан')
}

export function updateTrayMenu(): void {
  if (!tray) return

  const tgwsState = getTgwsStatus().state
  const zapretState = getZapretStatus().state
  const warpState = getWarpStatus().state

  const contextMenu = Menu.buildFromTemplate([
    { label: 'Underworld', enabled: false },
    { type: 'separator' },
    {
      label: 'Показать окно',
      click: () => showMainWindow()
    },
    { type: 'separator' },
    {
      label: `TG WS Proxy: ${tgwsState === 'running' ? '✓ работает' : 'остановлен'}`,
      click: () => {
        if (tgwsState === 'running') stopTgws().catch(() => void 0)
        else startTgws().catch(() => void 0)
        setTimeout(updateTrayMenu, 1500)
      }
    },
    {
      label: `Zapret: ${zapretState === 'running' ? '✓ работает' : 'остановлен'}`,
      click: () => {
        if (zapretState === 'running') stopZapret().catch(() => void 0)
        else startZapret().catch(() => void 0)
        setTimeout(updateTrayMenu, 1500)
      }
    },
    {
      label: `WARP: ${warpState === 'running' ? '✓ работает' : 'остановлен'}`,
      click: () => {
        if (warpState === 'running') stopWarp().catch(() => void 0)
        else startWarp().catch(() => void 0)
        setTimeout(updateTrayMenu, 1500)
      }
    },
    { type: 'separator' },
    {
      label: 'Запустить всё',
      click: () => {
        startTgws().catch(() => void 0)
        startZapret().catch(() => void 0)
        startWarp().catch(() => void 0)
        setTimeout(updateTrayMenu, 2000)
      }
    },
    {
      label: 'Остановить всё',
      click: () => {
        stopTgws().catch(() => void 0)
        stopZapret().catch(() => void 0)
        stopWarp().catch(() => void 0)
        setTimeout(updateTrayMenu, 2000)
      }
    },
    { type: 'separator' },
    {
      label: 'Выход',
      click: () => {
        app.quit()
      }
    }
  ])

  tray.setContextMenu(contextMenu)
}

export function destroyTray(): void {
  if (tray) {
    tray.destroy()
    tray = null
  }
}