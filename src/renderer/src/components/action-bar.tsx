import React, { useState } from 'react'
import { motion } from 'framer-motion'
import BackArrow from '@renderer/components/back-arrow'

interface ActionBarProps {
  /** Кнопки панели действий. */
  children: React.ReactNode
  /** Куда ведёт выскакивающая стрелка. */
  to?: string
  /** Всегда показывать стрелку (иначе — только при наведении). */
  always?: boolean
  className?: string
  /** Класс для внутреннего ряда кнопок. */
  rowClassName?: string
}

/**
 * Панель действий: при наведении слева выскакивает стрелка «назад».
 * Слева резервируется раскрывающийся слот — кнопки плавно отодвигаются вправо,
 * поэтому стрелка ничего не перекрывает.
 */
const ActionBar: React.FC<ActionBarProps> = ({
  children,
  to = '/home',
  always = false,
  className = '',
  rowClassName = ''
}) => {
  const [hovered, setHovered] = useState(false)
  const pushed = always || hovered

  return (
    <div
      className={`relative flex items-center ${className}`}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocusCapture={() => setHovered(true)}
      onBlurCapture={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setHovered(false)
      }}
    >
      {/* Слот под стрелку: плавно раскрывается, сдвигая кнопки вправо */}
      <motion.div
        className="relative shrink-0 overflow-visible"
        initial={false}
        animate={{ width: pushed ? 38 : 0 }}
        transition={{ type: 'spring', stiffness: 380, damping: 32, mass: 0.7 }}
      >
        <motion.div
          className="absolute left-0 top-1/2 -translate-y-1/2 z-20"
          initial={false}
          animate={{
            opacity: pushed ? 1 : 0,
            x: pushed ? 0 : -24,
            scale: pushed ? 1 : 0.5
          }}
          transition={{ type: 'spring', stiffness: 460, damping: 30 }}
          style={{ pointerEvents: pushed ? 'auto' : 'none' }}
        >
          <BackArrow to={to} size={16} />
        </motion.div>
      </motion.div>

      <div className={`flex items-center flex-wrap min-w-0 ${rowClassName}`}>{children}</div>
    </div>
  )
}

export default ActionBar
