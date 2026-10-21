import React from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import {
  Home as HomeIcon,
  MessageCircle,
  Shield,
  Globe,
  FileText,
  Settings as SettingsIcon
} from 'lucide-react'

const nav = [
  { key: 'home', path: '/home', icon: HomeIcon, label: 'Главная' },
  { key: 'tgws', path: '/tgws', icon: MessageCircle, label: 'TG WS Proxy' },
  { key: 'zapret', path: '/zapret', icon: Shield, label: 'Zapret' },
  { key: 'warp', path: '/warp', icon: Globe, label: 'WARP' },
  { key: 'hosts', path: '/hosts', icon: FileText, label: 'Hosts' },
  { key: 'settings', path: '/settings', icon: SettingsIcon, label: 'Настройки' }
]

const AppSidebar: React.FC = () => {
  const location = useLocation()
  const navigate = useNavigate()

  return (
    <div className="w-16 h-full flex flex-col items-center py-4 gap-1 bg-neutral-950 border-r border-neutral-800 pt-10">
      {nav.map((item) => {
        const Icon = item.icon
        const isActive = location.pathname.startsWith(item.path)
        return (
          <button
            key={item.key}
            onClick={() => navigate(item.path)}
            title={item.label}
            className={`w-12 h-12 flex items-center justify-center rounded-lg transition-colors cursor-pointer ${
              isActive
                ? 'bg-white text-black'
                : 'text-neutral-400 hover:bg-neutral-800 hover:text-white'
            }`}
          >
            <Icon size={20} />
          </button>
        )
      })}
    </div>
  )
}

export default AppSidebar