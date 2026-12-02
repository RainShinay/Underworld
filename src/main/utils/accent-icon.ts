import { BrowserWindow, nativeImage, type NativeImage } from 'electron'

const FALLBACK: [number, number, number] = [184, 243, 107]
const INK: [number, number, number] = [5, 7, 10]

const parseAccent = (value: string): [number, number, number] => {
  const raw = String(value || '').trim().replace(/^#/, '')
  if (/^[0-9a-f]{6}$/i.test(raw)) {
    return [
      parseInt(raw.slice(0, 2), 16),
      parseInt(raw.slice(2, 4), 16),
      parseInt(raw.slice(4, 6), 16)
    ]
  }
  return FALLBACK
}

function distToSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax
  const dy = by - ay
  const lengthSq = dx * dx + dy * dy
  const t = lengthSq === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lengthSq))
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy))
}

/** Mesh 04 in a 16-unit grid: triangle plus three connection nodes. */
const MESH = {
  top: [8, 3.05] as const,
  left: [3.95, 12.25] as const,
  right: [12.05, 12.25] as const,
  stroke: 1.45,
  node: 1.22
}

function meshCoverage(px: number, py: number, unit: number, xOffset: number, yOffset: number): number {
  const top: [number, number] = [xOffset + MESH.top[0] * unit, yOffset + MESH.top[1] * unit]
  const left: [number, number] = [xOffset + MESH.left[0] * unit, yOffset + MESH.left[1] * unit]
  const right: [number, number] = [xOffset + MESH.right[0] * unit, yOffset + MESH.right[1] * unit]
  const edge = Math.min(
    distToSegment(px, py, top[0], top[1], left[0], left[1]),
    distToSegment(px, py, left[0], left[1], right[0], right[1]),
    distToSegment(px, py, right[0], right[1], top[0], top[1])
  )
  const line = edge <= (MESH.stroke * unit) / 2 ? 1 : 0
  const node = Math.min(
    Math.hypot(px - top[0], py - top[1]),
    Math.hypot(px - left[0], py - left[1]),
    Math.hypot(px - right[0], py - right[1])
  )
  return Math.max(line, node <= MESH.node * unit ? 1 : 0)
}

function roundedRectCoverage(px: number, py: number, size: number, radius: number): number {
  const half = size / 2
  const dx = Math.max(Math.abs(px - half) - (half - radius), 0)
  const dy = Math.max(Math.abs(py - half) - (half - radius), 0)
  return Math.hypot(dx, dy) <= radius ? 1 : 0
}

/**
 * Фирменный знак Underworld для tray и системных уведомлений.
 *
 * Тот же Mesh 04, что и в интерфейсе, но нарисованный с поправкой на
 * маленький размер: без плашки, чтобы иконка не превращалась в квадрат.
 * Рисуем в 4x и усредняем — так край остаётся чистым на 16 px.
 */
export function buildAccentIcon(accent: string, size = 16): NativeImage {
  const safeSize = Math.max(8, Math.round(size))
  const [r, g, b] = parseAccent(accent)
  const buf = Buffer.alloc(safeSize * safeSize * 4, 0)
  const samples = 4
  const unit = safeSize / 16

  for (let y = 0; y < safeSize; y++) {
    for (let x = 0; x < safeSize; x++) {
      let hits = 0
      for (let sy = 0; sy < samples; sy++) {
        for (let sx = 0; sx < samples; sx++) {
          const px = x + (sx + 0.5) / samples
          const py = y + (sy + 0.5) / samples
          if (meshCoverage(px, py, unit, 0, 0)) hits += 1
        }
      }
      if (!hits) continue
      const alpha = Math.round((hits / (samples * samples)) * 255)
      const i = (y * safeSize + x) * 4
      // createFromBitmap ожидает BGRA.
      buf[i] = b
      buf[i + 1] = g
      buf[i + 2] = r
      buf[i + 3] = alpha
    }
  }
  return nativeImage.createFromBitmap(buf, { width: safeSize, height: safeSize })
}

/**
 * Иконка окна и панели задач: акцентная плитка темы с тёмным Mesh.
 * В отличие от tray-значка ей нужна плашка — так она читается среди
 * разноцветных иконок Windows и остаётся узнаваемой в 16 px.
 */
export function buildAppIcon(accent: string, size = 256): NativeImage {
  const safeSize = Math.max(16, Math.round(size))
  const [r, g, b] = parseAccent(accent)
  const buf = Buffer.alloc(safeSize * safeSize * 4, 0)
  const samples = safeSize <= 64 ? 4 : 2
  const radius = safeSize * 0.22
  const unit = safeSize / 16
  const markOffsetX = 0
  const markOffsetY = 0

  for (let y = 0; y < safeSize; y++) {
    for (let x = 0; x < safeSize; x++) {
      let tileHits = 0
      let markHits = 0
      for (let sy = 0; sy < samples; sy++) {
        for (let sx = 0; sx < samples; sx++) {
          const px = x + (sx + 0.5) / samples
          const py = y + (sy + 0.5) / samples
          if (roundedRectCoverage(px, py, safeSize, radius)) tileHits += 1
          if (meshCoverage(px, py, unit, markOffsetX, markOffsetY)) markHits += 1
        }
      }
      if (!tileHits) continue
      const total = samples * samples
      const tileAlpha = tileHits / total
      const markAlpha = Math.min(1, markHits / total)
      const i = (y * safeSize + x) * 4
      // Смешиваем тёмный знак с акцентной плиткой; за пределами плитки — прозрачность.
      const bgR = Math.round(r * (1 - markAlpha) + INK[0] * markAlpha)
      const bgG = Math.round(g * (1 - markAlpha) + INK[1] * markAlpha)
      const bgB = Math.round(b * (1 - markAlpha) + INK[2] * markAlpha)
      buf[i] = bgB
      buf[i + 1] = bgG
      buf[i + 2] = bgR
      buf[i + 3] = Math.round(tileAlpha * 255)
    }
  }
  return nativeImage.createFromBitmap(buf, { width: safeSize, height: safeSize })
}

/** Обновляет иконку окна/панели задач, не трогая служебное окно трея. */
export function refreshAppWindowIcons(accent: string): void {
  const icon = buildAppIcon(accent, 256)
  for (const win of BrowserWindow.getAllWindows()) {
    if (win.isDestroyed()) continue
    if (win.webContents.getURL().includes('tray.html')) continue
    win.setIcon(icon)
  }
}
