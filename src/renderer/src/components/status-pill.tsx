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

/**
 * Чип состояния сервиса. Та же пара «точка + подпись», что у карточек Главной:
 * приглушённая подложка, акцент только у работающего сервиса.
 */
const StatusPill: React.FC<StatusPillProps> = ({ state, label, className = '' }) => {
  const tone = state === 'running' ? 'on' : state === 'error' ? 'err' : ''

  return (
    <motion.span
      initial={{ opacity: 0, x: 16 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ type: 'spring', stiffness: 340, damping: 26, delay: 0.12 }}
      className={`status-pill ${tone} ${className}`}
      title={label ?? LABEL[state]}
    >
      <span className="status-pill-dot" />
      <motion.span
        key={label ?? LABEL[state]}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.2 }}
        className="whitespace-nowrap"
      >
        {label ?? LABEL[state]}
      </motion.span>
    </motion.span>
  )
}

export default StatusPill
