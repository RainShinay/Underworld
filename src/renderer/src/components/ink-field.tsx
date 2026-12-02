import React, { useEffect, useRef } from 'react'
import { useBackgroundStore } from '@renderer/store/background-store'
import { useAppearanceStore } from '@renderer/store/appearance-store'

/**
 * Плавный полновысотный дым в сайдбаре: мягкие клубы серо-серебристого тумана
 * и тёмных чернил распределяются и текут по всей высоте панели (сверху,
 * по центру и снизу) без курсорного следа и без дёргания мелких частиц.
 */

interface SmokePlume {
  x: number
  y: number
  vx: number
  vy: number
  r: number
  /** -1 = тёмные чернила, 1 = светлая дымка */
  kind: 'dark' | 'mist'
  alpha: number
  age: number
  life: number
  phase: number
  driftDir: number
}

export const INK_DROP_EVENT = 'ink-drop'

const PLUME_COUNT = 26
const SPRITE_SIZE = 128

const rand = (min: number, max: number): number => min + Math.random() * (max - min)

let darkSprite: HTMLCanvasElement | null = null
let mistSprite: HTMLCanvasElement | null = null

function getSmokeSprites(): { dark: HTMLCanvasElement; mist: HTMLCanvasElement } | null {
  if (darkSprite && mistSprite) return { dark: darkSprite, mist: mistSprite }

  const make = (stops: [number, string][]): HTMLCanvasElement | null => {
    const c = document.createElement('canvas')
    c.width = SPRITE_SIZE
    c.height = SPRITE_SIZE
    const g = c.getContext('2d')
    if (!g) return null
    const half = SPRITE_SIZE / 2
    const grad = g.createRadialGradient(half, half, 0, half, half, half)
    for (const [offset, color] of stops) grad.addColorStop(offset, color)
    g.fillStyle = grad
    g.fillRect(0, 0, SPRITE_SIZE, SPRITE_SIZE)
    return c
  }

  darkSprite = make([
    [0, 'rgba(0, 0, 0, 0.85)'],
    [0.5, 'rgba(4, 4, 5, 0.45)'],
    [0.85, 'rgba(6, 6, 8, 0.12)'],
    [1, 'rgba(0, 0, 0, 0)']
  ])
  mistSprite = make([
    [0, 'rgba(225, 228, 234, 0.55)'],
    [0.42, 'rgba(195, 200, 208, 0.26)'],
    [0.78, 'rgba(170, 175, 184, 0.07)'],
    [1, 'rgba(170, 175, 184, 0)']
  ])

  if (!darkSprite || !mistSprite) return null
  return { dark: darkSprite, mist: mistSprite }
}

const InkField: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const animated = useBackgroundStore((s) => s.animated)
  const reduced = useAppearanceStore((s) => s.reduced)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const osReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const motion = osReduced || reduced ? 0.3 : 1

    let width = 0
    let height = 0
    let raf = 0
    let lastTime = performance.now()
    let plumes: SmokePlume[] = []

    const resize = (): void => {
      const rect = canvas.getBoundingClientRect()
      width = Math.max(1, Math.round(rect.width))
      height = Math.max(1, Math.round(rect.height))
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5)
      canvas.width = Math.floor(width * dpr)
      canvas.height = Math.floor(height * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }

    const spawn = (initial = false, customX?: number, customY?: number, kindOverride?: 'dark' | 'mist'): SmokePlume => {
      const life = rand(7, 14)
      // Равномерно распределяем источники дыма по всей высоте сайдбара:
      // часть клубов поднимается снизу, часть медленно плывёт в центре,
      // часть спускается сверху — дым окутывает весь сайдбар целиком.
      const zoneRoll = Math.random()
      let y = customY ?? rand(0, height)
      let driftDir = rand(-1, 1)
      if (customY === undefined && !initial) {
        if (zoneRoll < 0.34) {
          y = rand(-15, height * 0.25)
          driftDir = rand(0.35, 1)
        } else if (zoneRoll < 0.68) {
          y = rand(height * 0.25, height * 0.75)
          driftDir = rand(-0.6, 0.6)
        } else {
          y = rand(height * 0.72, height + 15)
          driftDir = rand(-1, -0.35)
        }
      }

      const kind: 'dark' | 'mist' = kindOverride ?? (Math.random() < 0.62 ? 'mist' : 'dark')
      return {
        x: customX ?? rand(-width * 0.15, width * 1.15),
        y,
        vx: rand(-6, 6),
        vy: driftDir * rand(8, 20),
        r: rand(Math.max(22, width * 0.45), Math.max(44, width * 0.95)),
        kind,
        alpha: kind === 'mist' ? rand(0.24, 0.46) : rand(0.42, 0.72),
        age: initial ? rand(0, life) : 0,
        life,
        phase: rand(0, Math.PI * 2),
        driftDir
      }
    }

    const seed = (): void => {
      plumes = Array.from({ length: PLUME_COUNT }, () => spawn(true))
    }

    const flowAngle = (x: number, y: number, seconds: number): number =>
      Math.sin(x * 0.032 + seconds * 0.42) * 0.9 +
      Math.cos(y * 0.011 - seconds * 0.34) * 1.1 +
      Math.sin((x + y * 0.45) * 0.008 + seconds * 0.22) * 0.65

    const update = (seconds: number, dt: number): void => {
      for (const p of plumes) {
        p.age += dt * motion
        const a = flowAngle(p.x, p.y, seconds)
        p.vx += Math.cos(a) * 10 * dt * motion
        p.vy += (Math.sin(a) * 7 + p.driftDir * 4) * dt * motion

        // Мягкое удержание по ширине сайдбара, чтобы дым не утекал за край.
        const centerPull = (width * 0.5 - p.x) * 0.18
        p.vx += centerPull * dt * motion

        const damping = Math.pow(0.45, dt)
        p.vx *= damping
        p.vy *= Math.pow(0.6, dt)

        p.x += p.vx * dt * motion
        p.y += p.vy * dt * motion

        if (p.age >= p.life || p.y < -p.r * 1.6 || p.y > height + p.r * 1.6) {
          Object.assign(p, spawn(false))
        }
      }
    }

    const render = (seconds: number): void => {
      const sprites = getSmokeSprites()
      if (!sprites) return

      ctx.clearRect(0, 0, width, height)

      // Сначала тёмные чернила (глубина), затем светлый дым (объём).
      for (const pass of ['dark', 'mist'] as const) {
        ctx.globalCompositeOperation = pass === 'mist' ? 'screen' : 'source-over'
        const sprite = pass === 'mist' ? sprites.mist : sprites.dark
        for (const p of plumes) {
          if (p.kind !== pass) continue
          const progress = Math.max(0, Math.min(1, p.age / p.life))
          const envelope = Math.sin(progress * Math.PI)
          const alpha = p.alpha * envelope
          if (alpha <= 0.005) continue

          const swayX = Math.sin(p.phase + seconds * 0.55) * 4
          const r = p.r * (0.9 + 0.2 * envelope)
          ctx.globalAlpha = alpha
          ctx.drawImage(sprite, p.x + swayX - r, p.y - r, r * 2, r * 2)
        }
      }

      ctx.globalAlpha = 1
      ctx.globalCompositeOperation = 'source-over'
    }

    const loop = (now: number): void => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000))
      lastTime = now
      const seconds = now / 1000

      update(seconds, dt)
      render(seconds)
      raf = requestAnimationFrame(loop)
    }

    resize()
    seed()

    const observer = new ResizeObserver(() => resize())
    observer.observe(canvas)

    if (animated && !reduced) {
      lastTime = performance.now()
      raf = requestAnimationFrame(loop)
    } else {
      render(0)
    }

    return () => {
      if (raf) cancelAnimationFrame(raf)
      observer.disconnect()
    }
  }, [animated, reduced])

  return <canvas ref={canvasRef} className="ink-canvas" aria-hidden="true" />
}

export default InkField

