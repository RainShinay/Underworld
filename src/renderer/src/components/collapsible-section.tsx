import React, { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { ChevronDown } from 'lucide-react'

interface CollapsibleSectionProps {
  title: string
  icon?: React.ReactNode
  right?: React.ReactNode
  defaultOpen?: boolean
  /** Управляемое раскрытие: позволяет держать открытой только одну секцию. */
  open?: boolean
  onToggle?: () => void
  /** Устарел: белые неоновые рамки убраны, панель всегда в стиле Главной. */
  neon?: string
  variant?: 'card' | 'inset'
  children: React.ReactNode
}

/** Панель с раскрывающимся содержимым: та же карточка, что и на Главной. */
const CollapsibleSection: React.FC<CollapsibleSectionProps> = ({
  title,
  icon,
  right,
  defaultOpen = false,
  open,
  onToggle,
  variant = 'card',
  children
}) => {
  const [innerOpen, setInnerOpen] = useState(defaultOpen)
  const isOpen = open ?? innerOpen

  return (
    <section className={`uw-panel ${isOpen ? 'is-open' : ''}`}>
      <button
        type="button"
        onClick={() => (onToggle ? onToggle() : setInnerOpen((o) => !o))}
        className="uw-panel-head"
      >
        {icon}
        <strong
          className={
            variant === 'inset' ? '!font-bold !normal-case !tracking-[0.05em] !text-[13px]' : ''
          }
        >
          {title}
        </strong>
        {right && (
          <span className="uw-panel-actions flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
            {right}
          </span>
        )}
        <motion.span
          animate={{ rotate: isOpen ? 180 : 0 }}
          transition={{ duration: 0.25 }}
          className={right ? 'pl-2' : 'ml-auto'}
        >
          <ChevronDown size={15} className="text-[var(--text-3)]" />
        </motion.span>
      </button>
      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.div
            key="content"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.28, ease: 'easeInOut' }}
          >
            <div className="uw-panel-body">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  )
}

export default CollapsibleSection
