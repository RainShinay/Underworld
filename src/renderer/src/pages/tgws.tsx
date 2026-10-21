import React from 'react'
import { useTgwsStore } from '@renderer/store/tgws-store'
import { tgwsStart, tgwsStop, tgwsRestart } from '@renderer/utils/ipc'
import { toast } from 'sonner'

const TgwsPage: React.FC = () => {
  const status = useTgwsStore((s) => s.status)

  const handleStart = async (): Promise<void> => {
    try { await tgwsStart() } catch (e) { toast.error(`${e}`) }
  }
  const handleStop = async (): Promise<void> => {
    try { await tgwsStop() } catch (e) { toast.error(`${e}`) }
  }
  const handleRestart = async (): Promise<void> => {
    try { await tgwsRestart() } catch (e) { toast.error(`${e}`) }
  }

  return (
    <div className="p-8 max-w-3xl mx-auto">
      <h1 className="text-xl font-bold mb-1">TG WS Proxy</h1>
      <p className="text-neutral-400 text-sm mb-6">MTProto WebSocket прокси для Telegram</p>

      <div className="glass rounded-xl p-6">
        <div className="flex items-center gap-3 mb-4">
          <span className={`w-3 h-3 rounded-full ${
            status.state === 'running' ? 'bg-green-500 animate-pulse-glow' :
            status.state === 'error' ? 'bg-red-500' : 'bg-neutral-600'
          }`} />
          <span className="text-sm">
            {status.state === 'running' ? `Работает (PID: ${status.pid})` :
             status.state === 'starting' ? 'Запуск…' :
             status.state === 'stopping' ? 'Остановка…' :
             status.state === 'error' ? `Ошибка: ${status.lastError}` : 'Остановлен'}
          </span>
        </div>

        <div className="flex gap-3">
          <button
            onClick={handleStart}
            disabled={status.state === 'running' || status.state === 'starting'}
            className="px-4 py-2 bg-white text-black rounded-lg text-sm font-medium hover:bg-neutral-200 disabled:opacity-50 cursor-pointer transition-all duration-200 hover:shadow-lg hover:shadow-white/10"
          >
            Запустить
          </button>
          <button
            onClick={handleStop}
            disabled={status.state === 'stopped' || status.state === 'stopping'}
            className="px-4 py-2 bg-neutral-700/60 text-white rounded-lg text-sm font-medium hover:bg-neutral-600 disabled:opacity-50 cursor-pointer transition-all duration-200"
          >
            Остановить
          </button>
          <button
            onClick={handleRestart}
            disabled={status.state !== 'running'}
            className="px-4 py-2 bg-neutral-700/60 text-white rounded-lg text-sm font-medium hover:bg-neutral-600 disabled:opacity-50 cursor-pointer transition-all duration-200"
          >
            Перезапуск
          </button>
        </div>
      </div>
    </div>
  )
}

export default TgwsPage