import type { BrowserWindow } from 'electron'

const MIN_UI_SCALE = 0.8
const MAX_UI_SCALE = 1.4
/** Окно-эталон: на нём автоматический множитель равен 1. */
const REFERENCE_WIDTH = 1200
const REFERENCE_HEIGHT = 800

let baseScale = 1
let boundWindow: BrowserWindow | null = null
let resizeTimer: ReturnType<typeof setTimeout> | null = null

export function clampUiScale(value: number): number {
  return Math.min(MAX_UI_SCALE, Math.max(MIN_UI_SCALE, Number.isFinite(value) ? value : 1))
}

/**
 * Множитель под размер окна: маленькое окно чуть уменьшает интерфейс, большое —
 * увеличивает. Резкого уменьшения нет: на узких окнах основную работу делает
 * компактная раскладка, а не микроскопический текст.
 */
export function autoFitScale(width: number, height: number): number {
  const fit = Math.min(Math.max(1, width) / REFERENCE_WIDTH, Math.max(1, height) / REFERENCE_HEIGHT)
  if (fit >= 1) return Math.min(1.14, 1 + (fit - 1) * 0.18)
  return Math.max(0.92, 1 - (1 - fit) * 0.08)
}

export function effectiveUiScale(base: number, width: number, height: number): number {
  return clampUiScale(clampUiScale(base) * autoFitScale(width, height))
}

function applyNow(): void {
  if (!boundWindow || boundWindow.isDestroyed()) return
  if (boundWindow.webContents.isDestroyed()) return
  const bounds = boundWindow.getBounds()
  const scale = effectiveUiScale(baseScale, bounds.width, bounds.height)
  boundWindow.webContents.setZoomFactor(scale)
}

function scheduleApply(): void {
  if (resizeTimer) clearTimeout(resizeTimer)
  resizeTimer = setTimeout(applyNow, 110)
}

/**
 * Привязывает окно к адаптивному масштабу. Базовый масштаб — это выбор
 * пользователя из настроек, поверх него действует поправка на размер окна.
 */
export function bindAdaptiveZoom(win: BrowserWindow, base: number): void {
  boundWindow = win
  baseScale = clampUiScale(base)
  win.webContents.on('did-finish-load', applyNow)
  win.on('resize', scheduleApply)
  win.on('closed', () => {
    if (boundWindow === win) boundWindow = null
    if (resizeTimer) {
      clearTimeout(resizeTimer)
      resizeTimer = null
    }
  })
  applyNow()
}

/** Вызывается из app:setZoom: сохраняет базовый масштаб и сразу пересчитывает окно. */
export function setBaseUiScale(value: number): number {
  baseScale = clampUiScale(value)
  applyNow()
  if (!boundWindow || boundWindow.isDestroyed()) return baseScale
  const bounds = boundWindow.getBounds()
  return effectiveUiScale(baseScale, bounds.width, bounds.height)
}
