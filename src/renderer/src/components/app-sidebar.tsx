import React from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  Home as HomeIcon,
  Settings as SettingsIcon
} from 'lucide-react'
import { LogoMark } from '@renderer/components/logo'

const nav = [
  { key: 'home', path: '/home', icon: HomeIcon, label: 'Главная' },
  { key: 'settings', path: '/settings', icon: SettingsIcon, label: 'Настройки' }
]

const AppSidebar: React.FC = () => {
  const location = useLocation()
  const navigate = useNavigate()

  return (
    <div className="app-sidebar h-full flex flex-col items-center py-3 gap-1 glass-strong pt-9 z-10">
      <LogoMark size={20} className="sb-logo mb-2 mt-1" />
      {nav.map((item, index) => {
        const Icon = item.icon
        const isActive = location.pathname.startsWith(item.path)
        return (
          <motion.button
            key={item.key}
            onClick={() => navigate(item.path)}
            title={item.label}
            initial={{ opacity: 0, x: -12 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: index * 0.05, duration: 0.25 }}
            whileHover={{ scale: 1.1 }}
            whileTap={{ scale: 0.95 }}
            className={`sb-btn flex items-center justify-center rounded-lg transition-all duration-200 cursor-pointer relative neon neon-sm ${
              isActive
                ? 'neon-strong bg-white text-black'
                : 'text-neutral-400 hover:bg-white/10 hover:text-white'
            }`}
          >
            {isActive && (
              <motion.div
                layoutId="sidebar-indicator"
                className="sb-indicator absolute -left-0.5 w-0.5 h-4 bg-white rounded-full"
                transition={{ type: 'spring', stiffness: 400, damping: 30 }}
              />
            )}
            <Icon size={16} className="sb-icon" />
          </motion.button>
        )
      })}
    </div>
  )
}

export default AppSidebar