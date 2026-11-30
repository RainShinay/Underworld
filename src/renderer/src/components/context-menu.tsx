import React, { useEffect } from 'react'
import { motion } from 'framer-motion'

export interface ContextMenuItem {
  label: string
  icon?: React.ReactNode
  danger?: boolean
  onClick: () => void
}

interface ContextMenuProps {
  x: number
  y: number
  items: ContextMenuItem[]
  onClose: () => void
}

const MENU_WIDTH = 190

const ContextMenu: React.FC<ContextMenuProps> = ({ x, y, items, onClose }) => {
  useEffect(() => {
    const close = (): void => onClose()
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onClose()
    }
    // Подписываемся на следующем тике: событие contextmenu, которым меню
    // открыли, ещё всплывает до window и мгновенно закрыло бы его.
    const id = window.setTimeout(() => {
      window.addEventListener('click', close)
      window.addEventListener('contextmenu', close)
      window.addEventListener('resize', close)
      window.addEventListener('keydown', onKey)
    }, 0)
    return () => {
      window.clearTimeout(id)
      window.removeEventListener('click', close)
      window.removeEventListener('contextmenu', close)
      window.removeEventListener('resize', close)
      window.removeEventListener('keydown', onKey)
    }
  }, [onClose])

  const left = Math.max(8, Math.min(x, window.innerWidth - MENU_WIDTH - 8))
  const top = Math.max(8, Math.min(y, window.innerHeight - items.length * 38 - 20))

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.9, y: -4 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={{ duration: 0.15, ease: 'easeOut' }}
      className="fixed z-[100] ctx-menu rounded-xl overflow-hidden py-1.5"
      style={{ left, top, minWidth: MENU_WIDTH }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {items.map((item) => (
        <button
          key={item.label}
          type="button"
          onClick={() => {
            item.onClick()
            onClose()
          }}
          className={`w-full text-left px-4 py-2 text-sm flex items-center gap-2.5 cursor-pointer transition-colors ${
            item.danger ? 'text-[var(--text-2)] hover:bg-[var(--wash-hover)] hover:text-white' : 'text-[var(--text-1)] hover:bg-[var(--wash-hover)] hover:text-white'
          }`}
        >
          {item.icon}
          {item.label}
        </button>
      ))}
    </motion.div>
  )
}

export default ContextMenu