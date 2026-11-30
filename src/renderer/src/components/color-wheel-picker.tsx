import React, { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, Pipette, X } from 'lucide-react'
import { useT } from '@renderer/i18n'

interface ColorWheelPickerProps {
  open: boolean
  color: string
  title: string
  onClose: () => void
  onCommit: (hex: string) => void
}

interface Hsv {
  h: number
  s: number
  v: number
}

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value))

const parseHex = (value: string): [number, number, number] | null => {
  const raw = String(value || '').trim().replace(/^#/, '')
  if (/^[0-9a-f]{3}$/i.test(raw)) {
    return [
      parseInt(raw[0] + raw[0], 16),
      parseInt(raw[1] + raw[1], 16),
      parseInt(raw[2] + raw[2], 16)
    ]
  }
  if (/^[0-9a-f]{6}$/i.test(raw)) {
    return [
      parseInt(raw.slice(0, 2), 16),
      parseInt(raw.slice(2, 4), 16),
      parseInt(raw.slice(4, 6), 16)
    ]
  }
  return null
}

const toHex = (rgb: [number, number, number]): string =>
  '#' +
  rgb
    .map((channel) => Math.round(clamp01(channel / 255) * 255).toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase()

const rgbToHsv = (rgb: [number, number, number]): Hsv => {
  const r = rgb[0] / 255
  const g = rgb[1] / 255
  const b = rgb[2] / 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const delta = max - min
  let h = 0
  if (delta > 0) {
    if (max === r) h = ((g - b) / delta) % 6
    else if (max === g) h = (b - r) / delta + 2
    else h = (r - g) / delta + 4
    h *= 60
    if (h < 0) h += 360
  }
  return { h, s: max === 0 ? 0 : delta / max, v: max }
}

const hsvToRgb = ({ h, s, v }: Hsv): [number, number, number] => {
  const c = v * s
  const hp = (((h % 360) + 360) % 360) / 60
  const x = c * (1 - Math.abs((hp % 2) - 1))
  let rgb: [number, number, number] = [0, 0, 0]
  if (hp < 1) rgb = [c, x, 0]
  else if (hp < 2) rgb = [x, c, 0]
  else if (hp < 3) rgb = [0, c, x]
  else if (hp < 4) rgb = [0, x, c]
  else if (hp < 5) rgb = [x, 0, c]
  else rgb = [c, 0, x]
  const m = v - c
  return [(rgb[0] + m) * 255, (rgb[1] + m) * 255, (rgb[2] + m) * 255]
}

const SWATCHES = [
  '#B8F36B', '#88C0D0', '#F3A35C', '#A78BFA', '#5EEAD4', '#F9A8D4',
  '#FACC15', '#F472B6', '#7DD3FC', '#F0ABFC', '#F8FAFC', '#0A0A0A'
]

/**
 * Круговой выбор цвета для градиента и сплошного фона.
 *
 * Снаружи — кольцо оттенка, внутри — квадрат насыщенности/яркости, ниже —
 * отдельная яркость и HEX. Значение фиксируется только по «Применить»,
 * поэтому перетаскивание не пишет конфиг на диск на каждый пиксель.
 */
const ColorWheelPicker: React.FC<ColorWheelPickerProps> = ({
  open,
  color,
  title,
  onClose,
  onCommit
}) => {
  const t = useT()
  const closeRef = useRef<HTMLButtonElement | null>(null)
  const [hsv, setHsv] = useState<Hsv>({ h: 0, s: 0, v: 1 })
  const [hexInput, setHexInput] = useState('#FFFFFF')

  const currentHex = toHex(hsvToRgb(hsv))

  useEffect(() => {
    if (!open) return
    const parsed = parseHex(color)
    if (parsed) {
      setHsv(rgbToHsv(parsed))
      setHexInput(toHex(parsed))
    }
  }, [open, color])

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
      }
    }
    document.addEventListener('keydown', onKey)
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const focusTimer = window.setTimeout(() => closeRef.current?.focus(), 30)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = previous
      window.clearTimeout(focusTimer)
    }
  }, [open, onClose])

  if (!open) return null

  const setHsvPatch = (patch: Partial<Hsv>): void => {
    const rawHue = patch.h ?? hsv.h
    const next = {
      h: ((rawHue % 360) + 360) % 360,
      s: clamp01(patch.s ?? hsv.s),
      v: clamp01(patch.v ?? hsv.v)
    }
    setHsv(next)
    setHexInput(toHex(hsvToRgb(next)))
  }

  const pickHue = (event: React.PointerEvent<HTMLDivElement>): void => {
    const rect = event.currentTarget.getBoundingClientRect()
    const dx = event.clientX - (rect.left + rect.width / 2)
    const dy = event.clientY - (rect.top + rect.height / 2)
    let angle = (Math.atan2(dx, -dy) * 180) / Math.PI
    if (angle < 0) angle += 360
    setHsvPatch({ h: angle })
  }

  const handleHueDown = (event: React.PointerEvent<HTMLDivElement>): void => {
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    pickHue(event)
  }

  const handleHueMove = (event: React.PointerEvent<HTMLDivElement>): void => {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) pickHue(event)
  }

  const pickSv = (event: React.PointerEvent<HTMLDivElement>): void => {
    const rect = event.currentTarget.getBoundingClientRect()
    setHsvPatch({
      s: (event.clientX - rect.left) / Math.max(1, rect.width),
      v: 1 - (event.clientY - rect.top) / Math.max(1, rect.height)
    })
  }

  const handleSvDown = (event: React.PointerEvent<HTMLDivElement>): void => {
    event.preventDefault()
    event.stopPropagation()
    event.currentTarget.setPointerCapture(event.pointerId)
    pickSv(event)
  }

  const handleSvMove = (event: React.PointerEvent<HTMLDivElement>): void => {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) pickSv(event)
  }

  const applyHex = (value: string): boolean => {
    const parsed = parseHex(value)
    if (!parsed) {
      setHexInput(currentHex)
      return false
    }
    setHsv(rgbToHsv(parsed))
    setHexInput(toHex(parsed))
    return true
  }

  const confirm = (): void => {
    const parsed = parseHex(hexInput)
    const next = parsed ? toHex(parsed) : currentHex
    onCommit(next)
    onClose()
  }

  return createPortal(
    <div
      className="color-picker-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div
        className="color-picker-dialog glass-strong"
        role="dialog"
        aria-modal="true"
        aria-labelledby="color-picker-title"
      >
        <div className="color-picker-head">
          <div>
            <span className="color-picker-kicker">{t('set.item.colors')}</span>
            <h2 id="color-picker-title">{title}</h2>
          </div>
          <button
            ref={closeRef}
            type="button"
            className="color-picker-close"
            onClick={onClose}
            aria-label={t('color.cancel')}
          >
            <X size={15} />
          </button>
        </div>

        <p className="color-picker-hint">{t('color.pickHint')}</p>

        <div className="color-picker-stage">
          <div
            className="color-wheel"
            role="slider"
            aria-label={t('color.wheelAria')}
            aria-valuemin={0}
            aria-valuemax={360}
            aria-valuenow={Math.round(hsv.h)}
            tabIndex={0}
            onPointerDown={handleHueDown}
            onPointerMove={handleHueMove}
            onKeyDown={(event) => {
              if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') {
                event.preventDefault()
                setHsvPatch({ h: hsv.h - 2 })
              }
              if (event.key === 'ArrowRight' || event.key === 'ArrowUp') {
                event.preventDefault()
                setHsvPatch({ h: hsv.h + 2 })
              }
            }}
          >
            <div className="color-wheel-ring" aria-hidden="true" />
            <div
              className="color-wheel-thumb"
              style={{ transform: `rotate(${hsv.h}deg) translateY(calc(-1 * var(--wheel-radius, 97px)))` }}
              aria-hidden="true"
            />
            <div
              className="color-sv"
              role="slider"
              aria-label={t('color.svAria')}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(hsv.s * 100)}
              tabIndex={0}
              style={{
                background: `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, transparent), hsl(${hsv.h} 100% 50%)`
              }}
              onPointerDown={handleSvDown}
              onPointerMove={handleSvMove}
              onKeyDown={(event) => {
                if (event.key === 'ArrowLeft') {
                  event.preventDefault()
                  setHsvPatch({ s: hsv.s - 0.02 })
                }
                if (event.key === 'ArrowRight') {
                  event.preventDefault()
                  setHsvPatch({ s: hsv.s + 0.02 })
                }
                if (event.key === 'ArrowDown') {
                  event.preventDefault()
                  setHsvPatch({ v: hsv.v - 0.02 })
                }
                if (event.key === 'ArrowUp') {
                  event.preventDefault()
                  setHsvPatch({ v: hsv.v + 0.02 })
                }
              }}
            >
              <span
                className="color-sv-thumb"
                style={{ left: `${hsv.s * 100}%`, top: `${(1 - hsv.v) * 100}%` }}
                aria-hidden="true"
              />
            </div>
          </div>

          <div className="color-picker-value">
            <span className="color-preview" style={{ background: currentHex }} aria-hidden="true" />
            <div className="color-readout">
              <span>{t('color.hex')}</span>
              <input
                value={hexInput}
                onChange={(event) => setHexInput(event.target.value.toUpperCase())}
                onBlur={() => applyHex(hexInput)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault()
                    applyHex(hexInput)
                  }
                }}
                aria-label={t('color.hex')}
                spellCheck={false}
              />
            </div>
          </div>
        </div>

        <label className="color-slider-row">
          <span>{t('color.hue')}</span>
          <strong>{Math.round(hsv.h)}°</strong>
          <input
            className="color-hue-slider"
            type="range"
            min={0}
            max={360}
            step={1}
            value={Math.round(hsv.h)}
            onChange={(event) => setHsvPatch({ h: Number(event.target.value) })}
            aria-label={t('color.hue')}
          />
        </label>

        <label className="color-slider-row">
          <span>{t('color.brightness')}</span>
          <strong>{Math.round(hsv.v * 100)}%</strong>
          <input
            className="color-brightness-slider"
            type="range"
            min={0}
            max={100}
            step={1}
            value={Math.round(hsv.v * 100)}
            onChange={(event) => setHsvPatch({ v: Number(event.target.value) / 100 })}
            style={{ '--slider-hue': `hsl(${hsv.h} 100% 50%)` } as React.CSSProperties}
            aria-label={t('color.brightness')}
          />
        </label>

        <div className="color-swatches-block">
          <span>{t('color.presets')}</span>
          <div className="color-swatches">
            {SWATCHES.map((swatch) => {
              const parsed = parseHex(swatch)
              const active = parsed ? toHex(parsed) === currentHex : false
              return (
                <button
                  key={swatch}
                  type="button"
                  className={'color-swatch' + (active ? ' is-active' : '')}
                  style={{ background: swatch }}
                  onClick={() => {
                    const rgb = parseHex(swatch)
                    if (rgb) {
                      setHsv(rgbToHsv(rgb))
                      setHexInput(toHex(rgb))
                    }
                  }}
                  aria-label={swatch}
                  aria-pressed={active}
                >
                  {active && <Check size={11} />}
                </button>
              )
            })}
          </div>
        </div>

        <div className="color-picker-actions">
          <button type="button" className="btn-ghost" onClick={onClose}>
            {t('color.cancel')}
          </button>
          <button type="button" className="btn-primary" onClick={confirm}>
            <Pipette size={14} />
            {t('color.apply')}
          </button>
        </div>
      </div>
    </div>,
    document.body
  )
}

export default ColorWheelPicker
