import React from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  Home as HomeIcon,
  MessageCircle,
  Shield,
  Globe,
  FileText,
  Activity,
  Settings as SettingsIcon
} from 'lucide-react'

const nav = [
  { key: 'home', path: '/home', icon: HomeIcon, label: 'Главная' },
  { key: 'tgws', path: '/tgws', icon: MessageCircle, label: 'TG WS Proxy' },
  { key: 'zapret', path: '/zapret', icon: Shield, label: 'Zapret' },
  { key: 'warp', path: '/warp', icon: Globe, label: 'WARP' },
  { key: 'hosts', path: '/hosts', icon: FileText, label: 'Hosts' },
  { key: 'diagnostics', path: '/diagnostics', icon: Activity, label: 'Диагностика' },
  { key: 'settings', path: '/settings', icon: SettingsIcon, label: 'Настройки' }
]

const AppSidebar: React.FC = () => {
  const location = useLocation()
  const navigate = useNavigate()

  return (
    <div className="w-16 h-full flex flex-col items-center py-4 gap-1 glass-strong pt-10 z-10">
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
            className={`w-12 h-12 flex items-center justify-center rounded-xl transition-all duration-200 cursor-pointer relative ${
              isActive
                ? 'bg-white text-black shadow-lg shadow-white/20'
                : 'text-neutral-400 hover:bg-white/10 hover:text-white'
            }`}
          >
            {isActive && (
              <motion.div
                layoutId="sidebar-indicator"
                className="absolute -left-0.5 w-1 h-6 bg-white rounded-full"
                transition={{ type: 'spring', stiffness: 400, damping: 30 }}
              />
            )}
            <Icon size={20} />
          </motion.button>
        )
      })}
    </div>
  )
}

export default AppSidebar