import React from 'react'
import { motion } from 'framer-motion'

type Accent = 'cyan' | 'violet' | 'indigo' | 'white'

interface PageHeaderProps {
  icon: React.ReactNode
  accent: Accent
  title: string
  subtitle: string
  right?: React.ReactNode
  className?: string
}

const TILE: Record<Accent, string> = {
  cyan: 'bg-white/10 text-white neon',
  violet: 'bg-white/10 text-white neon',
  indigo: 'bg-white/10 text-white neon',
  white: 'bg-white/10 text-white neon'
}

/** Единый заголовок страницы категории: неоновая иконка + градиентный титул + подзаголовок. */
const PageHeader: React.FC<PageHeaderProps> = ({ icon, accent, title, subtitle, right, className = '' }) => (
  <motion.div
    initial={{ opacity: 0, y: 12 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ duration: 0.3, ease: 'easeOut' }}
    className={`flex items-center gap-4 mb-6 ${className}`}
  >
    <div className={`w-14 h-14 shrink-0 flex items-center justify-center rounded-2xl ${TILE[accent]}`}>
      {icon}
    </div>
    <div className="min-w-0 flex-1">
      <h1 className="text-2xl font-bold font-display tracking-wide text-gradient leading-tight">{title}</h1>
      <p className="text-neutral-400 text-sm mt-0.5 truncate">{subtitle}</p>
    </div>
    {right}
  </motion.div>
)

export default PageHeader