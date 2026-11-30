import React, { useEffect, useRef } from 'react'
import { useBackgroundStore } from '@renderer/store/background-store'
import { useAppearanceStore } from '@renderer/store/appearance-store'

/**
 * Атмосферный фон приложения.
 *
 * Тёмная нейтральная основа, мягкие пятна свечения в цвет активного акцента,
 * тонкая техническая сетка и медленная пыль. Композиция одна и та же в двух
 * режимах: animated — пятна и пыль дрейфуют, static — тот же кадр замирает.
 * Цвет берётся из CSS-переменной --accent, поэтому фон автоматически
 * подстраивается под Graphite, Nord, Ember и Violet.
 */

const SPRITE_SIZE = 256
const TAU = Math.PI * 2

/** Каркас икосаэдра: главный объект в глубине, вокруг него — орбиты. */
const PHI = (1 + Math.sqrt(5)) / 2
const POLY_VERTICES: Array<[number, number, number]> = [
  [-1, PHI, 0], [1, PHI, 0], [-1, -PHI, 0], [1, -PHI, 0],
  [0, -1, PHI], [0, 1, PHI], [0, -1, -PHI], [0, 1, -PHI],
  [PHI, 0, -1], [PHI, 0, 1], [-PHI, 0, -1], [-PHI, 0, 1]
].map(([x, y, z]) => {
  const len = Math.sqrt(x * x + y * y + z * z)
  return [x / len, y / len, z / len] as [number, number, number]
})
const POLY_EDGES: Array<[number, number]> = []
for (let i = 0; i < POLY_VERTICES.length; i += 1) {
  for (let j = i + 1; j < POLY_VERTICES.length; j += 1) {
    const a = POLY_VERTICES[i]
    const b = POLY_VERTICES[j]
    const dx = a[0] - b[0]
    const dy = a[1] - b[1]
    const dz = a[2] - b[2]
    if (Math.sqrt(dx * dx + dy * dy + dz * dz) < 1.12) POLY_EDGES.push([i, j])
  }
}

interface Shard {
  x: number
  y: number
  scale: number
  tilt: number
  speed: number
  phase: number
  alpha: number
}

const SHARDS: Shard[] = [
  { x: 0.2, y: 0.76, scale: 0.055, tilt: 0.6, speed: 0.16, phase: 1.1, alpha: 0.3 },
  { x: 0.54, y: 0.16, scale: 0.038, tilt: -0.4, speed: -0.12, phase: 3.2, alpha: 0.24 },
  { x: 0.9, y: 0.82, scale: 0.046, tilt: 1.1, speed: 0.13, phase: 5.1, alpha: 0.22 }
]


interface Orb {
  /** Позиция центра в долях от ширины/высоты. */
  x: number
  y: number
  /** Радиус в долях от большей стороны окна. */
  r: number
  /** Амплитуда дрейфа. */
  ax: number
  ay: number
  /** Скорость дрейфа, рад/сек. */
  speed: number
  phase: number
  alpha: number
  mist?: boolean
}

const ORBS: Orb[] = [
  { x: 0.12, y: 0.14, r: 0.42, ax: 0.07, ay: 0.05, speed: 0.031, phase: 0.4, alpha: 0.3 },
  { x: 0.84, y: 0.08, r: 0.34, ax: 0.06, ay: 0.06, speed: -0.023, phase: 2.1, alpha: 0.22 },
  { x: 0.66, y: 0.86, r: 0.4, ax: 0.08, ay: 0.04, speed: 0.019, phase: 4.2, alpha: 0.16, mist: true },
  { x: 0.28, y: 0.6, r: 0.26, ax: 0.05, ay: 0.04, speed: -0.017, phase: 5.4, alpha: 0.12 }
]

interface Mote {
  x: number
  y: number
  r: number
  vy: number
  sway: number
  freq: number
  phase: number
  alpha: number
  warm: boolean
  age: number
  life: number
}

const rgba = (rgb: [number, number, number], alpha: number): string =>
  'rgba(' + rgb[0] + ', ' + rgb[1] + ', ' + rgb[2] + ', ' + alpha + ')'

const readAccent = (): [number, number, number] => {
  const raw = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim()
  const hex = raw.replace('#', '')
  if (/^[0-9a-f]{6}$/i.test(hex)) {
    return [parseInt(hex.slice(0, 2), 16), parseInt(hex.slice(2, 4), 16), parseInt(hex.slice(4, 6), 16)]
  }
  if (/^[0-9a-f]{3}$/i.test(hex)) {
    return [
      parseInt(hex[0] + hex[0], 16),
      parseInt(hex[1] + hex[1], 16),
      parseInt(hex[2] + hex[2], 16)
    ]
  }
  const m = raw.match(/rgba?\((\d+)[,\s]+(\d+)[,\s]+(\d+)/)
  if (m) return [Number(m[1]), Number(m[2]), Number(m[3])]
  return [184, 243, 107]
}

/** Яркий лайм светится сильнее призрачного синего — выравниваем впечатление. */
const strengthOf = (rgb: [number, number, number]): number => {
  const lum = (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / 255
  return Math.min(1, 0.58 / Math.max(0.35, lum))
}

const makeGlow = (rgb: [number, number, number], center: number): HTMLCanvasElement | null => {
  const c = document.createElement('canvas')
  c.width = SPRITE_SIZE
  c.height = SPRITE_SIZE
  const g = c.getContext('2d')
  if (!g) return null
  const half = SPRITE_SIZE / 2
  const grad = g.createRadialGradient(half, half, 0, half, half, half)
  grad.addColorStop(0, rgba(rgb, center))
  grad.addColorStop(0.38, rgba(rgb, center * 0.42))
  grad.addColorStop(0.72, rgba(rgb, center * 0.1))
  grad.addColorStop(1, rgba(rgb, 0))
  g.fillStyle = grad
  g.fillRect(0, 0, SPRITE_SIZE, SPRITE_SIZE)
  return c
}

/** Детерминированный ГПСЧ: статичный фон не должен «прыгать» между кадрами. */
const makeRng = (seed: number): (() => number) => {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const AmbientBackground: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const elapsedRef = useRef(0)
  const animated = useBackgroundStore((s) => s.animated)
  const reduced = useAppearanceStore((s) => s.reduced)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    // Спрайты — мягкие радиальные градиенты: высокое качество сглаживания
    // здесь неразличимо, но заметно дороже на больших окнах.
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'low'

    const animate = animated && !reduced
    let width = 0
    let height = 0
    let motes: Mote[] = []
    let raf = 0
    let last = 0
    let lastDraw = 0
    let focused = document.hasFocus()
    let elapsed = elapsedRef.current

    let accent = readAccent()
    let strength = strengthOf(accent)
    let accentGlow = makeGlow(accent, 0.62)
    let mistGlow = makeGlow([226, 233, 238], 0.34)

    const buildMotes = (): void => {
      const rng = makeRng(0x51a7c3)
      const count = Math.max(38, Math.min(92, Math.round((width * height) / 22000)))
      motes = Array.from({ length: count }, () => {
        const life = 18 + rng() * 22
        return {
          x: rng() * width,
          y: rng() * height,
          r: 0.6 + rng() * 1.5,
          vy: 3 + rng() * 7,
          sway: 4 + rng() * 12,
          freq: 0.1 + rng() * 0.35,
          phase: rng() * TAU,
          alpha: 0.05 + rng() * 0.12,
          warm: rng() > 0.72,
          age: rng() * life,
          life
        }
      })
    }

    /** Поворот точки вокруг YA, затем XA. */
    const rotate = (
      point: [number, number, number],
      ry: number,
      rx: number
    ): [number, number, number] => {
      const cosY = Math.cos(ry)
      const sinY = Math.sin(ry)
      const x1 = point[0] * cosY + point[2] * sinY
      const z1 = -point[0] * sinY + point[2] * cosY
      const cosX = Math.cos(rx)
      const sinX = Math.sin(rx)
      return [x1, point[1] * cosX - z1 * sinX, point[1] * sinX + z1 * cosX]
    }

    const project = (
      point: [number, number, number],
      cx: number,
      cy: number,
      scale: number
    ): [number, number, number] => {
      const depth = 1 / (1 - point[2] * 0.2)
      return [cx + point[0] * scale * depth, cy + point[1] * scale * depth, point[2]]
    }

    /** Каркасный многогранник: ярче спереди, призрачнее сзади. */
    const drawPoly = (
      cx: number,
      cy: number,
      scale: number,
      ry: number,
      rx: number,
      alpha: number,
      width = 1
    ): void => {
      const rotated = POLY_VERTICES.map((v) => rotate(v, ry, rx))
      const projected = rotated.map((v) => project(v, cx, cy, scale))
      ctx.lineWidth = width
      for (const [a, b] of POLY_EDGES) {
        const front = (rotated[a][2] + rotated[b][2]) * 0.5
        const depth = Math.max(0.08, 0.36 + front * 0.64)
        ctx.strokeStyle = rgba(accent, alpha * depth)
        ctx.beginPath()
        ctx.moveTo(projected[a][0], projected[a][1])
        ctx.lineTo(projected[b][0], projected[b][1])
        ctx.stroke()
      }
      for (let i = 0; i < projected.length; i += 1) {
        if (rotated[i][2] <= 0.05) continue
        ctx.fillStyle = rgba(accent, alpha * 1.9)
        ctx.beginPath()
        ctx.arc(projected[i][0], projected[i][1], 1.6, 0, TAU)
        ctx.fill()
      }
    }

    /** Кольца-орбиты вращаются вместе с каркасом. */
    const drawRings = (
      cx: number,
      cy: number,
      scale: number,
      ry: number,
      rx: number,
      seconds: number
    ): void => {
      const rings = [
        { radius: 1.5, tilt: 0.32, alpha: 0.11 },
        { radius: 1.78, tilt: -0.24, alpha: 0.07 }
      ]
      for (const ring of rings) {
        ctx.beginPath()
        for (let i = 0; i <= 72; i += 1) {
          const angle = (i / 72) * TAU + seconds * 0.05
          const point: [number, number, number] = [
            Math.cos(angle) * ring.radius,
            Math.sin(angle) * ring.radius * ring.tilt,
            Math.sin(angle) * ring.radius * 0.52
          ]
          const p = project(rotate(point, ry, rx), cx, cy, scale)
          if (i === 0) ctx.moveTo(p[0], p[1])
          else ctx.lineTo(p[0], p[1])
        }
        ctx.strokeStyle = rgba(accent, ring.alpha * strength)
        ctx.lineWidth = 1
        ctx.stroke()
      }
    }

    /** Главный объект: крупный каркас справа от центра, взгляд сам цепляется. */
    const drawFocus = (seconds: number): void => {
      const cx = width * 0.745
      const cy = height * 0.5
      const scale = Math.min(width, height) * 0.29
      const ry = 0.4 + seconds * 0.055
      const rx = -0.22 + Math.sin(seconds * 0.07) * 0.12

      if (accentGlow) {
        ctx.globalAlpha = 0.18 * strength
        ctx.drawImage(accentGlow, cx - scale * 2.1, cy - scale * 2.1, scale * 4.2, scale * 4.2)
        ctx.globalAlpha = 1
      }

      drawRings(cx, cy, scale, ry, rx, seconds)
      drawPoly(cx, cy, scale, ry, rx, 0.3 * strength, 1.1)
      // Внутренняя сфера-ядро читается как объём, а не плоская сетка.
      ctx.beginPath()
      ctx.arc(cx, cy, scale * 0.42, 0, TAU)
      ctx.strokeStyle = rgba(accent, 0.1 * strength)
      ctx.lineWidth = 1
      ctx.stroke()
      ctx.beginPath()
      ctx.arc(cx, cy, scale * 0.7, 0, TAU)
      ctx.strokeStyle = rgba(accent, 0.05 * strength)
      ctx.stroke()

      for (const shard of SHARDS) {
        const sx = (shard.x + Math.sin(seconds * shard.speed + shard.phase) * 0.012) * width
        const sy = (shard.y + Math.cos(seconds * shard.speed * 0.8 + shard.phase) * 0.016) * height
        const ss = Math.min(width, height) * shard.scale
        drawPoly(sx, sy, ss, shard.phase + seconds * shard.speed, shard.tilt, shard.alpha * strength, 0.8)
      }
    }

    const drawOrbits = (): void => {
      const cx = width * 0.88
      const cy = height * 0.03
      const base = Math.min(width, height)
      ctx.save()
      ctx.globalCompositeOperation = 'lighter'
      ctx.strokeStyle = rgba(accent, 0.04 * strength)
      ctx.lineWidth = 1
      for (const k of [0.4, 0.58, 0.8]) {
        ctx.beginPath()
        ctx.ellipse(cx, cy, base * k, base * k * 0.6, -0.38, 0, TAU)
        ctx.stroke()
      }
      ctx.restore()
    }

    const drawFrame = (seconds: number): void => {
      if (width === 0 || height === 0) return
      ctx.clearRect(0, 0, width, height)
      ctx.globalCompositeOperation = 'lighter'

      const longest = Math.max(width, height)
      for (const orb of ORBS) {
        const sprite = orb.mist ? mistGlow : accentGlow
        if (!sprite) continue
        const cx = (orb.x + Math.sin(seconds * orb.speed + orb.phase) * orb.ax) * width
        const cy = (orb.y + Math.cos(seconds * orb.speed * 0.8 + orb.phase) * orb.ay) * height
        const breathe = 1 + Math.sin(seconds * orb.speed * 1.7 + orb.phase) * 0.04
        const rr = orb.r * longest * breathe
        ctx.globalAlpha = orb.alpha * strength
        ctx.drawImage(sprite, cx - rr, cy - rr, rr * 2, rr * 2)
      }

      ctx.globalAlpha = 1
      drawOrbits()
      drawFocus(seconds)

      for (const m of motes) {
        const drift = animate ? Math.sin(m.phase + seconds * m.freq) * m.sway : Math.sin(m.phase) * m.sway
        const alpha = animate
          ? m.alpha * Math.sin(Math.min(1, m.age / m.life) * Math.PI)
          : m.alpha * 0.9
        if (alpha <= 0.004) continue
        ctx.fillStyle = m.warm ? rgba(accent, alpha) : 'rgba(234, 240, 238, ' + alpha + ')'
        ctx.beginPath()
        ctx.arc(m.x + drift, m.y, m.r, 0, TAU)
        ctx.fill()
      }

      ctx.globalAlpha = 1
      ctx.globalCompositeOperation = 'source-over'
    }

    const resize = (): void => {
      width = Math.max(1, window.innerWidth)
      height = Math.max(1, window.innerHeight)
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5)
      canvas.width = Math.max(1, Math.floor(width * dpr))
      canvas.height = Math.max(1, Math.floor(height * dpr))
      canvas.style.width = width + 'px'
      canvas.style.height = height + 'px'
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      buildMotes()
      drawFrame(elapsed)
    }

    const step = (dt: number): void => {
      for (const m of motes) {
        m.age += dt
        m.y -= m.vy * dt
        if (m.age >= m.life || m.y + m.r < -12) {
          const rng = makeRng(Math.floor(m.x * 131 + m.y * 17) + 7)
          m.age = 0
          m.y = height + 12
          m.x = rng() * width
          m.vy = 3 + rng() * 7
          m.alpha = 0.05 + rng() * 0.12
        }
      }
    }

    const frame = (now: number): void => {
      // Окно свёрнуто или не в фокусе — не тратим кадры на фон, который
      // пользователь сейчас не видит. При возврате анимация продолжится.
      if (document.hidden || !focused) {
        raf = 0
        return
      }
      if (last === 0) last = now
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000))
      last = now
      elapsed += dt
      elapsedRef.current = elapsed
      step(dt)

      // 30 fps вместо 60: дрейф медленный, разница незаметна, а нагрузка
      // на canvas и GPU падает почти вдвое.
      if (lastDraw !== 0 && now - lastDraw < 1000 / 30) {
        raf = requestAnimationFrame(frame)
        return
      }
      lastDraw = now
      drawFrame(elapsed)
      raf = requestAnimationFrame(frame)
    }

    const start = (): void => {
      if (raf) cancelAnimationFrame(raf)
      last = performance.now()
      lastDraw = 0
      raf = requestAnimationFrame(frame)
    }

    const onVisibility = (): void => {
      if (document.hidden) {
        if (raf) cancelAnimationFrame(raf)
        raf = 0
        return
      }
      if (animate && focused && !raf) start()
    }

    const onFocus = (): void => {
      focused = true
      if (animate && !document.hidden && !raf) start()
    }

    const onBlur = (): void => {
      focused = false
      if (raf) cancelAnimationFrame(raf)
      raf = 0
    }

    // Тема меняется без перезагрузки: перекрашиваем свечение на месте.
    const observer = new MutationObserver(() => {
      accent = readAccent()
      strength = strengthOf(accent)
      accentGlow = makeGlow(accent, 0.62)
      mistGlow = makeGlow([226, 233, 238], 0.34)
      if (!animate) drawFrame(elapsed)
    })
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })

    resize()
    window.addEventListener('resize', resize)
    window.addEventListener('focus', onFocus)
    window.addEventListener('blur', onBlur)
    document.addEventListener('visibilitychange', onVisibility)

    if (animate && focused) start()
    else drawFrame(0)

    return () => {
      observer.disconnect()
      if (raf) cancelAnimationFrame(raf)
      window.removeEventListener('resize', resize)
      window.removeEventListener('focus', onFocus)
      window.removeEventListener('blur', onBlur)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [animated, reduced])

  return (
    <div
      className={animateClass(animated && !reduced)}
      aria-hidden="true"
    >
      <div className="ambient-base" />
      <div className="ambient-grid" />
      <canvas ref={canvasRef} className="ambient-canvas" />
      <div className="ambient-halo" />
      <div className="ambient-grain" />
      <div className="ambient-vignette" />
    </div>
  )
}

/** Анимация включается только когда движение разрешено и настройкой, и системой. */
const animateClass = (animate: boolean): string =>
  animate ? 'ambient-root is-animated' : 'ambient-root is-static'

export default AmbientBackground
