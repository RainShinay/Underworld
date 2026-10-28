import React, { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { getAppConfig } from '@renderer/utils/ipc'

interface Petal {
  x: number
  y: number
  size: number
  speed: number
  sway: number
  phase: number
  rot: number
  rotSpeed: number
  alpha: number
  shade: number
}

/**
 * Чёрно-белая сакура: процедурные монохромные лепестки на canvas.
 * Рендерится в родном разрешении экрана (devicePixelRatio), т.е. выглядит
 * crisp на любом размере вплоть до 4K, в отличие от GIF-файлов.
 */
const SakuraBackground: React.FC = () => {
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    let width = 0
    let height = 0
    let raf = 0
    let t = 0
    let petals: Petal[] = []

    const spawn = (initial = false): Petal => {
      const size = 6 + Math.random() * 14
      return {
        x: Math.random() * width,
        y: initial ? Math.random() * height : -30,
        size,
        speed: 0.4 + Math.random() * 1.1 + size * 0.02,
        sway: 20 + Math.random() * 40,
        phase: Math.random() * Math.PI * 2,
        rot: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 0.02,
        alpha: 0.2 + Math.random() * 0.55,
        shade: 170 + Math.floor(Math.random() * 85)
      }
    }

    const resize = (): void => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      width = window.innerWidth
      height = window.innerHeight
      canvas.width = Math.floor(width * dpr)
      canvas.height = Math.floor(height * dpr)
      canvas.style.width = `${width}px`
      canvas.style.height = `${height}px`
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      const target = Math.min(150, Math.max(50, Math.floor((width * height) / 22000)))
      petals = Array.from({ length: target }, () => spawn(true))
    }

    const draw = (): void => {
      t += 0.016
      ctx.clearRect(0, 0, width, height)
      for (const p of petals) {
        p.y += p.speed
        p.phase += 0.01
        p.rot += p.rotSpeed
        if (p.y - p.size > height) Object.assign(p, spawn())
        const x = p.x + Math.sin(p.phase + t) * p.sway * 0.2
        ctx.save()
        ctx.translate(x, p.y)
        ctx.rotate(p.rot)
        ctx.globalAlpha = p.alpha
        ctx.shadowColor = 'rgba(255, 255, 255, 0.35)'
        ctx.shadowBlur = p.size * 0.7
        ctx.fillStyle = `rgb(${p.shade},${p.shade},${Math.min(255, p.shade + 10)})`
        ctx.beginPath()
        ctx.moveTo(0, -p.size / 2)
        ctx.quadraticCurveTo(p.size / 2, -p.size / 4, 0, p.size / 2)
        ctx.quadraticCurveTo(-p.size / 2, -p.size / 4, 0, -p.size / 2)
        ctx.fill()
        ctx.restore()
      }
      raf = requestAnimationFrame(draw)
    }

    resize()
    window.addEventListener('resize', resize)
    raf = requestAnimationFrame(draw)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', resize)
    }
  }, [])

  return (
    <div className="bg-layer overflow-hidden bg-abyss">
      <div className="aurora-blob aurora-blob-1" />
      <div className="aurora-blob aurora-blob-2" />
      <div className="aurora-blob aurora-blob-3" />
      <canvas ref={canvasRef} className="absolute inset-0" />
      <div className="absolute inset-0 bg-water-sheen pointer-events-none" />
      <div
        className="absolute inset-0 pointer-events-none"
        style={{ background: 'radial-gradient(ellipse at center, transparent 45%, rgba(0,0,0,0.55) 100%)' }}
      />
    </div>
  )
}

const BackgroundLayer: React.FC = () => {
  const [bg, setBg] = useState<BackgroundConfig | null>(null)
  const [imageFailed, setImageFailed] = useState(false)

  useEffect(() => {
    getAppConfig()
      .then((cfg) => setBg(cfg.background ?? null))
      .catch(() => void 0)

    const listener = (_e: unknown, payload: { background?: BackgroundConfig }): void => {
      if (payload.background) setBg(payload.background)
    }
    window.electron.ipcRenderer.on('config:updated', listener)
    return () => {
      window.electron.ipcRenderer.removeListener('config:updated', listener)
    }
  }, [])

  // Предзагрузка кастомной картинки: если файл отсутствует или не читается —
  // возвращаемся к дефолтному водному фону вместо пустого (белого) канваса.
  useEffect(() => {
    if (!bg || bg.type !== 'image' || !bg.imageUrl) {
      setImageFailed(false)
      return
    }
    setImageFailed(false)
    const img = new Image()
    img.onload = () => setImageFailed(false)
    img.onerror = () => setImageFailed(true)
    img.src = bg.imageUrl
  }, [bg])

  // Нет конфига фона, анимированный тип ИЛИ тип image без валидного файла — дефолтный водный фон
  if (!bg || bg.type === 'animated' || (bg.type === 'image' && (!bg.imageUrl || imageFailed))) {
    return <SakuraBackground />
  }

  const style: React.CSSProperties = {}

  if (bg.type === 'solid') {
    style.background = bg.color || '#000000'
  } else if (bg.type === 'gradient') {
    style.background = `linear-gradient(135deg, ${bg.gradientFrom || '#0a0a0a'} 0%, ${bg.gradientTo || '#161616'} 100%)`
  } else if (bg.type === 'image' && bg.imageUrl) {
    style.backgroundImage = `url("${bg.imageUrl}")`
    style.backgroundSize = 'cover'
    style.backgroundPosition = 'center'
    style.backgroundRepeat = 'no-repeat'
  }

  if (bg.opacity !== undefined && bg.opacity < 1) {
    style.opacity = bg.opacity
  }

  return (
    <motion.div
      className="bg-layer"
      style={style}
      initial={{ opacity: 0 }}
      animate={{ opacity: bg.opacity ?? 1 }}
      transition={{ duration: 0.8, ease: 'easeOut' }}
    />
  )
}

export default BackgroundLayer