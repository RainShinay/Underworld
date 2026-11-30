import { nativeImage, type NativeImage } from 'electron'

const FALLBACK: [number, number, number] = [184, 243, 107]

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

/**
 * Фирменный знак Underworld в цвете активного акцента.
 *
 * Иконка рисуется в памяти и отдаётся в tray/Notification как NativeImage.
 * Один и тот же контур используется в обоих местах, поэтому системная
 * поверхность не выпадает из палитры приложения.
 */
export function buildAccentIcon(accent: string, size = 16): NativeImage {
  const safeSize = Math.max(8, Math.round(size))
  const [r, g, b] = parseAccent(accent)
  const buf = Buffer.alloc(safeSize * safeSize * 4, 0)
  const c = safeSize / 2
  const unit = safeSize / 16
  const outer = 6.9 * unit
  const inner = 4.2 * unit
  const dot = 2.15 * unit
  for (let y = 0; y < safeSize; y++) {
    for (let x = 0; x < safeSize; x++) {
      const d = Math.sqrt((x + 0.5 - c) ** 2 + (y + 0.5 - c) ** 2)
      const ring = Math.min(1, Math.max(0, outer - d)) * Math.min(1, Math.max(0, d - inner))
      const core = Math.min(1, Math.max(0, dot - d))
      const alpha = Math.max(ring, core)
      if (alpha <= 0) continue
      const i = (y * safeSize + x) * 4
      // createFromBitmap ожидает BGRA.
      buf[i] = b
      buf[i + 1] = g
      buf[i + 2] = r
      buf[i + 3] = Math.round(Math.min(1, alpha) * 255)
    }
  }
  return nativeImage.createFromBitmap(buf, { width: safeSize, height: safeSize })
}
