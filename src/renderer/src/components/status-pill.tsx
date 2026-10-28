import React from 'react'
import { motion } from 'framer-motion'

interface StatusPillProps {
  state: CoreStatusState
  /** Переопределение подписи (по умолчанию — как у SYSTEM SECURE). */
  label?: string
  className?: string
}

const LABEL: Record<CoreStatusState, string> = {
  running: 'SYSTEM ACTIVE',
  starting: 'STARTING…',
  stopping: 'STOPPING…',
  stopped: 'SYSTEM SECURE',
  error: 'SYSTEM ERROR'
}

const DOT: Record<CoreStatusState, string> = {
  running: 'bg-white animate-pulse-glow',
  starting: 'bg-neutral-400',
  stopping: 'bg-neutral-400',
  stopped: 'bg-neutral-500',
  error: 'bg-neutral-700'
}

/**
 * Пилюля статуса в стиле «SYSTEM SECURE»: выскакивает справа в верхней
 * строке страницы, показывая состояние сервиса.
 */
const StatusPill: React.FC<StatusPillProps> = ({ state, label, className = '' }) => {
  const tone = state === 'running' ? 'on' : state === 'error' ? 'err' : ''

  return (
    <motion.span
      initial={{ opacity: 0, x: 28, scale: 0.8 }}
      animate={{ opacity: 1, x: 0, scale: 1 }}
      transition={{ type: 'spring', stiffness: 340, damping: 24, delay: 0.15 }}
      className={`status-pill font-mono tracking-[0.12em] ${tone} ${className}`}
    >
      <span className={`w-2 h-2 rounded-full ${DOT[state]}`} />
      <motion.span
        key={label ?? LABEL[state]}
        initial={{ opacity: 0, y: -4 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22, ease: 'easeOut' }}
        className="whitespace-nowrap"
      >
        {label ?? LABEL[state]}
      </motion.span>
    </motion.span>
  )
}

export default StatusPill
