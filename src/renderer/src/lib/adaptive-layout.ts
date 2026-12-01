import { useEffect } from 'react'

export type UiDensity = 'tiny' | 'compact' | 'regular' | 'large'

const TINY_WIDTH = 820
const TINY_HEIGHT = 560
const COMPACT_WIDTH = 1220
const COMPACT_HEIGHT = 740
const LARGE_WIDTH = 1420
const LARGE_HEIGHT = 840

/**
 * Плотность интерфейса по текущему CSS-вьюпорту (после zoomFactor).
 * Пороги намеренно не совпадают с медиазапросами: zoom меняет ширину
 * вьюпорта, и раскладка должна реагировать на неё, а не на размер монитора.
 */
export function densityFor(width: number, height: number): UiDensity {
  if (width < TINY_WIDTH || height < TINY_HEIGHT) return 'tiny'
  if (width < COMPACT_WIDTH || height < COMPACT_HEIGHT) return 'compact'
  if (width >= LARGE_WIDTH && height >= LARGE_HEIGHT) return 'large'
  return 'regular'
}

function apply(): void {
  const root = document.documentElement
  const density = densityFor(window.innerWidth, window.innerHeight)
  if (root.dataset.density !== density) root.dataset.density = density
}

/** Вызывается до первого рендера, чтобы не было вспышки полной панели. */
export function syncAdaptiveDensity(): void {
  apply()
}

/**
 * Следит за ресайзом и zoom. После изменения размера ждёт, пока main
 * пересчитает zoomFactor, и только затем заново выбирает плотность.
 */
export function useAdaptiveDensity(): void {
  useEffect(() => {
    syncAdaptiveDensity()
    let frame = 0
    let timer: number | undefined
    const schedule = (): void => {
      cancelAnimationFrame(frame)
      if (timer) window.clearTimeout(timer)
      timer = window.setTimeout(() => {
        frame = requestAnimationFrame(apply)
      }, 140)
    }
    window.addEventListener('resize', schedule)
    window.visualViewport?.addEventListener('resize', schedule)
    return () => {
      cancelAnimationFrame(frame)
      if (timer) window.clearTimeout(timer)
      window.removeEventListener('resize', schedule)
      window.visualViewport?.removeEventListener('resize', schedule)
    }
  }, [])
}
