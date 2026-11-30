import React, { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { getAppConfig } from '@renderer/utils/ipc'
import AmbientBackground from '@renderer/components/ambient-background'

/**
 * Диспетчер заднего фона.
 *
 * Тип `animated` — монохромный подводный фон: мутная вода, рассеянный свет
 * и взвесь. Остальные типы (solid / gradient / image) остаются статичными
 * слоями.
 */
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

  // Нет конфига фона, анимированный тип ИЛИ тип image без валидного файла —
  // дефолтный подводный фон.
  if (!bg || bg.type === 'animated' || (bg.type === 'image' && (!bg.imageUrl || imageFailed))) {
    return <AmbientBackground />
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