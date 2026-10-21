import React, { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { getAppConfig } from '@renderer/utils/ipc'

const BackgroundLayer: React.FC = () => {
  const [bg, setBg] = useState<BackgroundConfig | null>(null)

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

  if (!bg) {
    return <div className="bg-layer" style={{ background: 'linear-gradient(135deg, #0a0a0a 0%, #1a1a2e 100%)' }} />
  }

  const style: React.CSSProperties = {}

  if (bg.type === 'solid') {
    style.background = bg.color || '#000000'
  } else if (bg.type === 'gradient') {
    style.background = `linear-gradient(135deg, ${bg.gradientFrom || '#0a0a0a'} 0%, ${bg.gradientTo || '#1a1a2e'} 100%)`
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