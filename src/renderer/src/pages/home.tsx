import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { useTgwsStore } from '@renderer/store/tgws-store'
import { useZapretStore } from '@renderer/store/zapret-store'
import { useWarpStore } from '@renderer/store/warp-store'
import { tgwsStart, tgwsStop, zapretStart, zapretStop, warpStart, warpStop } from '@renderer/utils/ipc'
import { toast } from 'sonner'
import { MessageCircle, Shield, Globe, Settings2, Play, Square, ChevronUp } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import ContextMenu from '@renderer/components/context-menu'
import type { ContextMenuItem } from '@renderer/components/context-menu'
import { LogoFull } from '@renderer/components/logo'
import ZapBolt from '@renderer/components/zap-bolt'

function statusLabel(state: string): string {
  if (state === 'running') return 'Работает'
  if (state === 'starting') return 'Запуск…'
  if (state === 'stopping') return 'Остановка…'
  if (state === 'error') return 'Ошибка'
  return 'Остановлен'
}

interface Service {
  key: string
  name: string
  desc: string
  icon: LucideIcon
  customIcon?: React.ReactNode
  color: string
  neon: string
  state: string
  path: string
  toggle: () => Promise<void>
}

interface ServiceCircleProps {
  svc: Service
  index: number
  onContextMenu: (e: React.MouseEvent, svc: Service) => void
}

/** Кружок сервиса: иконка, анимация волн и стрелка с кнопкой «Конфигурация». */
const ServiceCircle: React.FC<ServiceCircleProps> = ({ svc, index, onContextMenu }) => {
  const navigate = useNavigate()
  const Icon = svc.icon
  const running = svc.state === 'running'
  const busy = svc.state === 'starting' || svc.state === 'stopping'
  const [hovered, setHovered] = useState(false)
  const [expanded, setExpanded] = useState(false)

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay: 0.15 + index * 0.1 }}
      className="flex flex-col items-center gap-4"
    >
      <div
        className="relative flex flex-col items-center"
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => {
          setHovered(false)
          setExpanded(false)
        }}
      >
        {/* Стрелочка: выезжает из кружка при наведении и открывает кнопку «Конфигурация» */}
        <AnimatePresence>
          {hovered && !expanded && (
            <motion.button
              type="button"
              key="arrow"
              initial={{ opacity: 0, y: 8, scale: 0.5 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.5 }}
              transition={{ duration: 0.18, ease: 'easeOut' }}
              onClick={() => setExpanded(true)}
              title="Конфигурация"
              className="svc-arrow absolute -top-3 z-20 w-7 h-7 flex items-center justify-center rounded-full bg-white/10 border border-white/20 cursor-pointer"
            >
              <ChevronUp size={14} className="text-white" />
            </motion.button>
          )}
        </AnimatePresence>

        <motion.button
          type="button"
          whileHover={{ scale: 1.06 }}
          whileTap={{ scale: 0.94 }}
          disabled={busy}
          onClick={() => void svc.toggle()}
          onContextMenu={(e) => {
            e.preventDefault()
            onContextMenu(e, svc)
          }}
          className={`relative rounded-full bg-white/[0.04] flex items-center justify-center cursor-pointer disabled:opacity-60 neon ${svc.neon} ${running ? 'neon-strong' : ''}`}
          style={{ width: 'clamp(130px, 15vw, 190px)', height: 'clamp(130px, 15vw, 190px)' }}
        >
          {running && (
            <>
              <span className={`ripple-ring ${svc.color}`} />
              <span className={`ripple-ring r2 ${svc.color}`} />
              <span className={`ripple-ring r3 ${svc.color}`} />
            </>
          )}
          {svc.customIcon ?? <Icon size={42} className={svc.color} />}
        </motion.button>

        {/* Кнопка «Конфигурация»: открывается стрелочкой и ведёт на страницу сервиса */}
        <AnimatePresence>
          {expanded && (
            <motion.button
              type="button"
              key="config"
              initial={{ opacity: 0, y: -6, scale: 0.9 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -6, scale: 0.9 }}
              transition={{ duration: 0.2, ease: 'easeOut' }}
              onClick={() => navigate(svc.path)}
              className="svc-balloon absolute -top-14 z-30 flex items-center gap-1.5 rounded-full bg-white/[0.08] border border-white/20 px-3.5 py-1.5 text-xs font-medium text-white whitespace-nowrap cursor-pointer hover:bg-white/15 transition-colors"
            >
              <Settings2 size={13} />
              Конфигурация
            </motion.button>
          )}
        </AnimatePresence>
      </div>

      <div className="text-center">
        <div className="font-display text-sm tracking-wider text-gradient">{svc.name}</div>
        <div className={`text-xs mt-1 ${running ? 'text-white' : 'text-neutral-500'}`}>
          {statusLabel(svc.state)}
        </div>
        <div className="text-[10px] text-neutral-600 mt-0.5">{svc.desc}</div>
      </div>
    </motion.div>
  )
}

const Home: React.FC = () => {
  const navigate = useNavigate()
  const tgws = useTgwsStore((s) => s.status)
  const zapret = useZapretStore((s) => s.status)
  const warp = useWarpStore((s) => s.status)
  const [menu, setMenu] = useState<{ x: number; y: number; svc: Service } | null>(null)

  const services: Service[] = [
    {
      key: 'tgws', name: 'TG WS', desc: 'MTProto WS прокси', icon: MessageCircle,
      color: 'text-white', neon: 'neon', state: tgws.state, path: '/tgws',
      toggle: async () => {
        try { if (tgws.state === 'running') await tgwsStop(); else await tgwsStart() } catch (e) { toast.error(`TG WS: ${e}`) }
      }
    },
    {
      key: 'zapret', name: 'Zapret', desc: 'Обход DPI', icon: Shield,
      customIcon: <ZapBolt size={42} />,
      color: 'text-white', neon: 'neon', state: zapret.state, path: '/zapret',
      toggle: async () => {
        try { if (zapret.state === 'running') await zapretStop(); else await zapretStart() } catch (e) { toast.error(`Zapret: ${e}`) }
      }
    },
    {
      key: 'warp', name: 'WARP', desc: 'Cloudflare WARP+', icon: Globe,
      color: 'text-white', neon: 'neon', state: warp.state, path: '/warp',
      toggle: async () => {
        try { if (warp.state === 'running') await warpStop(); else await warpStart() } catch (e) { toast.error(`WARP: ${e}`) }
      }
    }
  ]

  const menuItems: ContextMenuItem[] = menu
    ? [
        { label: 'Настроить', icon: <Settings2 size={14} />, onClick: () => navigate(menu.svc.path) },
        menu.svc.state === 'running'
          ? { label: 'Остановить', icon: <Square size={14} />, danger: true, onClick: () => void menu.svc.toggle() }
          : { label: 'Запустить', icon: <Play size={14} />, onClick: () => void menu.svc.toggle() }
      ]
    : []

  return (
    <div className="min-h-[calc(100vh-2rem)] flex flex-col items-center justify-center gap-12 p-8">
      <LogoFull />
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, delay: 0.1 }}
        className="flex flex-wrap items-start justify-center gap-10"
      >
        {services.map((svc, idx) => (
          <ServiceCircle
            key={svc.key}
            svc={svc}
            index={idx}
            onContextMenu={(e, s) => setMenu({ x: e.clientX, y: e.clientY, svc: s })}
          />
        ))}
      </motion.div>
      {menu && <ContextMenu x={menu.x} y={menu.y} items={menuItems} onClose={() => setMenu(null)} />}
    </div>
  )
}

export default Home
