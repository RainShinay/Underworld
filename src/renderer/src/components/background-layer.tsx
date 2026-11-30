import React, { useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { getAppConfig } from '@renderer/utils/ipc'
import AmbientBackground from '@renderer/components/ambient-background'
import { isLocalPath, isVideoPath, mediaUrl } from '@renderer/utils/media'

/**
 * Диспетчер заднего фона.
 *
 * Тип `animated` — монохромный подводный фон: мутная вода, рассеянный свет
 * и взвесь. `solid` / `gradient` — статичные слои. `image` — свой файл:
 * картинка или GIF рисуется CSS-фоном, видео играет в <video> на весь экран.
 */
const BackgroundLayer: React.FC = () => {
  const [bg, setBg] = useState<BackgroundConfig | null>(null)
  const [mediaFailed, setMediaFailed] = useState(false)
  const videoRef = useRef<HTMLVideoElement | null>(null)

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

  // Файл из проводника (mediaPath) или путь из старого imageUrl.
  const file = bg ? (bg.mediaPath ?? (bg.imageUrl && isLocalPath(bg.imageUrl) ? bg.imageUrl : '')) : ''
  const source = file ? mediaUrl(file) : mediaUrl(bg?.imageUrl)
  const kind: BackgroundMediaKind = file
    ? (bg?.mediaKind ?? (isVideoPath(file) ? 'video' : 'image'))
    : 'image'
  const video = kind === 'video'

  // Файл могли удалить или переименовать: тогда показываем штатный фон, а не
  // пустой чёрный канвас.
  useEffect(() => {
    setMediaFailed(false)
    if (!bg || bg.type !== 'image' || !source) return
    if (video) {
      const probe = document.createElement('video')
      const fail = (): void => setMediaFailed(true)
      probe.addEventListener('error', fail)
      probe.src = source
      probe.load()
      return () => {
        probe.removeEventListener('error', fail)
        probe.removeAttribute('src')
        probe.load()
      }
    }
    const img = new Image()
    img.onerror = () => setMediaFailed(true)
    img.src = source
    return () => { img.onerror = null }
  }, [bg?.type, source, video])

  // Окно скрыто — видео на паузе, как и атмосферный фон: не жжём батарею.
  useEffect(() => {
    if (!video) return
    const onVisibility = (): void => {
      const node = videoRef.current
      if (!node) return
      if (document.hidden) node.pause()
      else void node.play().catch(() => void 0)
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [video])

  if (!bg || bg.type === 'animated' || (bg.type === 'image' && (!source || mediaFailed))) {
    return <AmbientBackground />
  }

  const layerClass = `bg-layer${bg.type === 'image' ? ' is-media' : ''}`

  if (bg.type === 'image' && video) {
    return (
      <motion.div
        className={layerClass}
        initial={{ opacity: 0 }}
        animate={{ opacity: bg.opacity ?? 1 }}
        transition={{ duration: 0.8, ease: 'easeOut' }}
      >
        <video
          ref={videoRef}
          className="bg-video"
          src={source}
          autoPlay
          muted
          loop
          playsInline
          onError={() => setMediaFailed(true)}
        />
      </motion.div>
    )
  }

  const style: React.CSSProperties = {}

  if (bg.type === 'solid') {
    style.background = bg.color || '#000000'
  } else if (bg.type === 'gradient') {
    style.background = `linear-gradient(135deg, ${bg.gradientFrom || '#0a0a0a'} 0%, ${bg.gradientTo || '#161616'} 100%)`
  } else if (bg.type === 'image' && source) {
    style.backgroundImage = `url("${source}")`
    style.backgroundSize = 'cover'
    style.backgroundPosition = 'center'
    style.backgroundRepeat = 'no-repeat'
  }

  if (bg.opacity !== undefined && bg.opacity < 1) {
    style.opacity = bg.opacity
  }

  return (
    <motion.div
      className={layerClass}
      style={style}
      initial={{ opacity: 0 }}
      animate={{ opacity: bg.opacity ?? 1 }}
      transition={{ duration: 0.8, ease: 'easeOut' }}
    />
  )
}

export default BackgroundLayer
