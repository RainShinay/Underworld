import React from 'react'
import { useWarpStore } from '@renderer/store/warp-store'
import { warpStart, warpStop, warpRestart, warpScan } from '@renderer/utils/ipc'
import { toast } from 'sonner'

const WarpPage: React.FC = () => {
  const status = useWarpStore((s) => s.status)

  const handleStart = async (): Promise<void> => {
    try { await warpStart() } catch (e) { toast.error(`${e}`) }
  }
  const handleStop = async (): Promise<void> => {
    try { await warpStop() } catch (e) { toast.error(`${e}`) }
  }
  const handleRestart = async (): Promise<void> => {
    try { await warpRestart() } catch (e) { toast.error(`${e}`) }
  }
  const handleScan = async (): Promise<void> => {
    try {
      const endpoints = await warpScan()
      toast.success(`Найдено ${endpoints.length} эндпоинтов`)
    } catch (e) { toast.error(`Скан: ${e}`) }
  }

  return (
    <div className="p-8 max-w-3xl mx-auto">
      <h1 className="text-xl font-bold mb-1">Cloudflare WARP</h1>
      <p className="text-neutral-400 text-sm mb-6">SOCKS5 прокси через Cloudflare WARP+</p>

      <div className="glass rounded-xl p-6">
        <div className="flex items-center gap-3 mb-4">
          <span className={`w-3 h-3 rounded-full ${
            status.state === 'running' ? 'bg-green-500 animate-pulse-glow' :
            status.state === 'error' ? 'bg-red-500' : 'bg-neutral-600'
          }`} />
          <span className="text-sm">
            {status.state === 'running' ? `Работает (PID: ${status.pid})` :
             status.state === 'starting' ? 'Подключение…' :
             status.state === 'error' ? `Ошибка: ${status.lastError}` : 'Остановлен'}
          </span>
        </div>

        <div className="flex gap-3 mb-4">
          <button
            onClick={handleStart}
            disabled={status.state === 'running' || status.state === 'starting'}
            className="px-4 py-2 bg-white text-black rounded-lg text-sm font-medium hover:bg-neutral-200 disabled:opacity-50 cursor-pointer transition-all duration-200 hover:shadow-lg hover:shadow-white/10"
          >
            Подключить
          </button>
          <button
            onClick={handleStop}
            disabled={status.state === 'stopped' || status.state === 'stopping'}
            className="px-4 py-2 bg-neutral-700/60 text-white rounded-lg text-sm font-medium hover:bg-neutral-600 disabled:opacity-50 cursor-pointer transition-all duration-200"
          >
            Отключить
          </button>
          <button
            onClick={handleRestart}
            disabled={status.state !== 'running'}
            className="px-4 py-2 bg-neutral-700/60 text-white rounded-lg text-sm font-medium hover:bg-neutral-600 disabled:opacity-50 cursor-pointer transition-all duration-200"
          >
            Перезапуск
          </button>
        </div>

        <button
          onClick={handleScan}
          className="px-4 py-2 bg-neutral-800/60 border border-neutral-700/50 text-white rounded-lg text-sm hover:bg-neutral-700 cursor-pointer transition-all duration-200"
        >
          Сканировать эндпоинты
        </button>
      </div>
    </div>
  )
}

export default WarpPage