import React, { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { useTgwsStore } from '@renderer/store/tgws-store'
import { useZapretStore } from '@renderer/store/zapret-store'
import { useWarpStore } from '@renderer/store/warp-store'
import { tgwsStart, tgwsStop, zapretStart, zapretStop, warpStart, warpStop } from '@renderer/utils/ipc'
import { toast } from 'sonner'
import { Play, Square, Clock } from 'lucide-react'

function StatusDot({ state }: { state: string }): React.ReactElement {
  const color =
    state === 'running' ? 'bg-green-500' :
    state === 'starting' || state === 'stopping' ? 'bg-yellow-500' :
    state === 'error' ? 'bg-red-500' : 'bg-neutral-600'
  const glow =
    state === 'running' ? 'shadow-[0_0_8px_rgba(34,197,94,0.6)]' :
    state === 'error' ? 'shadow-[0_0_8px_rgba(239,68,68,0.6)]' : ''
  return (
    <motion.span
      className={`inline-block w-2.5 h-2.5 rounded-full ${color} ${glow}`}
      animate={state === 'running' ? { scale: [1, 1.2, 1] } : {}}
      transition={state === 'running' ? { duration: 2, repeat: Infinity } : {}}
    />
  )
}

function formatUptime(startedAt?: number): string {
  if (!startedAt) return ''
  const diff = Date.now() - startedAt
  const seconds = Math.floor(diff / 1000)
  if (seconds < 60) return `${seconds}с`
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes}м`
  const hours = Math.floor(minutes / 60)
  const mins = minutes % 60
  return `${hours}ч ${mins}м`
}

function UptimeDisplay({ startedAt }: { startedAt?: number }): React.ReactElement | null {
  const [, setTick] = useState(0)

  useEffect(() => {
    if (!startedAt) return
    const interval = setInterval(() => setTick((t) => t + 1), 10000)
    return () => clearInterval(interval)
  }, [startedAt])

  if (!startedAt) return null

  return (
    <span className="flex items-center gap-1 text-xs text-neutral-500">
      <Clock size={10} />
      {formatUptime(startedAt)}
    </span>
  )
}

const containerVariants = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: { staggerChildren: 0.1 }
  }
}

const cardVariants = {
  hidden: { opacity: 0, y: 20 },
  show: { opacity: 1, y: 0 }
}

const Home: React.FC = () => {
  const tgws = useTgwsStore((s) => s.status)
  const zapret = useZapretStore((s) => s.status)
  const warp = useWarpStore((s) => s.status)

  const toggleTgws = async (): Promise<void> => {
    try {
      if (tgws.state === 'running') await tgwsStop()
      else await tgwsStart()
    } catch (e) { toast.error(`TG WS: ${e}`) }
  }

  const toggleZapret = async (): Promise<void> => {
    try {
      if (zapret.state === 'running') await zapretStop()
      else await zapretStart()
    } catch (e) { toast.error(`Zapret: ${e}`) }
  }

  const toggleWarp = async (): Promise<void> => {
    try {
      if (warp.state === 'running') await warpStop()
      else await warpStart()
    } catch (e) { toast.error(`WARP: ${e}`) }
  }

  const cards = [
    { name: 'TG WS Proxy', status: tgws, toggle: toggleTgws, desc: 'MTProto WS прокси для Telegram' },
    { name: 'Zapret', status: zapret, toggle: toggleZapret, desc: 'Обход DPI для Discord/YouTube' },
    { name: 'WARP', status: warp, toggle: toggleWarp, desc: 'Cloudflare WARP SOCKS5 прокси' }
  ]

  const startAll = async (): Promise<void> => {
    try {
      await Promise.allSettled([tgwsStart(), zapretStart(), warpStart()])
      toast.success('Все сервисы запускаются')
    } catch (e) { toast.error(`Ошибка: ${e}`) }
  }

  const stopAll = async (): Promise<void> => {
    try {
      await Promise.allSettled([tgwsStop(), zapretStop(), warpStop()])
      toast.success('Все сервисы остановлены')
    } catch (e) { toast.error(`Ошибка: ${e}`) }
  }

  return (
    <div className="p-8 max-w-4xl mx-auto">
      <div className="flex items-center justify-between mb-8">
        <div>
          <motion.h1
            className="text-2xl font-bold mb-2"
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
          >
            Underworld
          </motion.h1>
          <motion.p
            className="text-neutral-400"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.15, duration: 0.4 }}
          >
            Единый инструмент обхода блокировок
          </motion.p>
        </div>
        <motion.div
          className="flex gap-2"
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: 0.2, duration: 0.3 }}
        >
          <button
            onClick={startAll}
            className="px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-lg text-sm font-medium cursor-pointer transition-all duration-200 flex items-center gap-2 shadow-lg shadow-green-600/20"
          >
            <Play size={14} />
            Запустить всё
          </button>
          <button
            onClick={stopAll}
            className="px-4 py-2 bg-red-600/80 hover:bg-red-700 text-white rounded-lg text-sm font-medium cursor-pointer transition-all duration-200 flex items-center gap-2 shadow-lg shadow-red-600/20"
          >
            <Square size={14} />
            Остановить всё
          </button>
        </motion.div>
      </div>

      <motion.div
        className="grid grid-cols-1 md:grid-cols-3 gap-4"
        variants={containerVariants}
        initial="hidden"
        animate="show"
      >
        {cards.map((card) => (
          <motion.div
            key={card.name}
            variants={cardVariants}
            whileHover={{ scale: 1.02, y: -2 }}
            transition={{ type: 'spring', stiffness: 300, damping: 20 }}
            className="glass rounded-xl p-5 flex flex-col gap-3"
          >
            <div className="flex items-center justify-between">
              <span className="font-semibold text-sm">{card.name}</span>
              <StatusDot state={card.status.state} />
            </div>
            <p className="text-xs text-neutral-500 flex-1">{card.desc}</p>
            <UptimeDisplay startedAt={card.status.startedAt} />
            <motion.button
              onClick={card.toggle}
              disabled={card.status.state === 'starting' || card.status.state === 'stopping'}
              whileTap={{ scale: 0.97 }}
              className={`w-full py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                card.status.state === 'running'
                  ? 'bg-red-600 hover:bg-red-700 text-white shadow-lg shadow-red-600/20'
                  : 'bg-white hover:bg-neutral-200 text-black shadow-lg shadow-white/10'
              } disabled:opacity-50`}
            >
              {card.status.state === 'running' ? 'Остановить' :
               card.status.state === 'starting' ? 'Запуск…' :
               card.status.state === 'stopping' ? 'Остановка…' : 'Запустить'}
            </motion.button>
          </motion.div>
        ))}
      </motion.div>
    </div>
  )
}

export default Home