import React, { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { ChevronDown } from 'lucide-react'

interface CollapsibleSectionProps {
  title: string
  icon?: React.ReactNode
  right?: React.ReactNode
  defaultOpen?: boolean
  neon?: string
  variant?: 'card' | 'inset'
  children: React.ReactNode
}

const CollapsibleSection: React.FC<CollapsibleSectionProps> = ({
  title,
  icon,
  right,
  defaultOpen = false,
  neon,
  variant = 'card',
  children
}) => {
  const [open, setOpen] = useState(defaultOpen)

  return (
    <div
      className={
        variant === 'inset'
          ? 'rounded-xl border border-white/[0.07] bg-white/[0.035] overflow-hidden'
          : `glass rounded-2xl overflow-hidden transition-shadow duration-300 ${neon ?? ''}`
      }
    >
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={
          variant === 'inset'
            ? 'w-full flex items-center gap-2.5 cursor-pointer transition-colors text-left px-5 py-4 hover:bg-white/[0.03]'
            : 'w-full flex items-center gap-2.5 cursor-pointer hover:bg-white/5 transition-colors text-left px-5 py-4'
        }
      >
        {icon}
        <span
          className={
            variant === 'inset'
              ? 'text-[13px] font-bold uppercase tracking-[0.05em] text-neutral-100'
              : 'text-[13px] font-semibold font-display uppercase tracking-[0.12em] text-neutral-200'
          }
        >
          {title}
        </span>
        {right && (
          <span className="ml-auto flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
            {right}
          </span>
        )}
        <motion.span
          animate={{ rotate: open ? 180 : 0 }}
          transition={{ duration: 0.25 }}
          className={right ? 'pl-2' : 'ml-auto'}
        >
          <ChevronDown size={15} className="text-neutral-500" />
        </motion.span>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            key="content"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.28, ease: 'easeInOut' }}
          >
            <div
              className={variant === 'inset' ? 'px-5 pb-5' : 'px-5 pb-5 pt-1 border-t border-white/[0.06]'}
            >
              {children}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

export default CollapsibleSection
