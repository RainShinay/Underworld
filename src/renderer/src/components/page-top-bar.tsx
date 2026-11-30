import React from 'react'
import { motion } from 'framer-motion'
import BackArrow from '@renderer/components/back-arrow'
import StatusPill from '@renderer/components/status-pill'

interface PageTopBarProps {
  /** Куда ведёт стрелка «назад» (по умолчанию — главная). */
  to?: string
  /** Состояние сервиса для пилюли статуса. */
  state?: CoreStatusState
  /** Подпись пилюли статуса. */
  pillLabel?: string
  /** Дополнительный контент между стрелкой и пилюлей. */
  children?: React.ReactNode
  className?: string
}

/**
 * Верхняя строка страницы конфигурации сервиса:
 * слева — стрелка «назад», справа — пилюля статуса в стиле SYSTEM SECURE.
 */
const PageTopBar: React.FC<PageTopBarProps> = ({
  to = '/home',
  state,
  pillLabel,
  children,
  className = ''
}) => (
  <motion.div
    initial={{ opacity: 0, y: -8 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ duration: 0.3, ease: 'easeOut' }}
    className={`top-bar-sticky flex items-center gap-3 ${state ? '' : 'top-bar-plain'} ${className}`}
  >
    <BackArrow to={to} />
    {children}
    {state && <StatusPill state={state} label={pillLabel} className="ml-auto" />}
  </motion.div>
)

export default PageTopBar
