import React from 'react'
import { useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { ChevronLeft } from 'lucide-react'
import { useT } from '@renderer/i18n'

interface BackArrowProps {
  /** Куда ведёт стрелка (по умолчанию — главная). */
  to?: string
  /** Размер иконки в пикселях. */
  size?: number
  className?: string
}

/**
 * Стрелка «назад» в левом верхнем углу страницы.
 * Используется на страницах конфигурации сервисов (TG WS / Zapret / WARP).
 */
const BackArrow: React.FC<BackArrowProps> = ({ to = '/home', size = 18, className = '' }) => {
  const navigate = useNavigate()
  const t = useT()

  return (
    <motion.button
      type="button"
      aria-label={t('common.back')}
      title={t('common.back')}
      onClick={() => navigate(to)}
      whileHover={{ scale: 1.1 }}
      whileTap={{ scale: 0.88 }}
      transition={{ type: 'spring', stiffness: 520, damping: 30 }}
      className={`back-arrow no-drag flex items-center justify-center shrink-0 ${className}`}
    >
      <ChevronLeft size={size} />
    </motion.button>
  )
}

export default BackArrow
