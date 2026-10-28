import React from 'react'
import { useWarpStore } from '@renderer/store/warp-store'
import { warpStart, warpStop, warpRestart, warpScan } from '@renderer/utils/ipc'
import { toast } from 'sonner'
import { Globe, Search, Play, Square, RotateCcw } from 'lucide-react'
import PageHeader from '@renderer/components/page-header'
import PageTopBar from '@renderer/components/page-top-bar'
import ActionBar from '@renderer/components/action-bar'

const WarpPage: React.FC = () => {
  const status = useWarpStore((s) => s.status)
  const running = status.state === 'running'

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
    <div className="p-8 max-w-3xl mx-auto min-h-[calc(100vh-2rem)] flex flex-col gap-4">
      <PageTopBar to="/home" state={status.state} />

      <div className="flex-1 flex flex-col justify-center gap-4">
        <PageHeader
          icon={<Globe size={26} />}
          accent="indigo"
          title="Cloudflare WARP"
          subtitle="SOCKS5 прокси через Cloudflare WARP+"
        />

        <div className="glass rounded-2xl px-5 py-4 neon">
          <ActionBar to="/home" rowClassName="flex flex-wrap gap-3 mb-4">
            <button onClick={handleStart} disabled={running || status.state === 'starting'} className="btn-primary">
              <Play size={14} />
              Подключить
            </button>
            <button onClick={handleStop} disabled={status.state === 'stopped' || status.state === 'stopping'} className="btn-ghost">
              <Square size={14} />
              Отключить
            </button>
            <button onClick={handleRestart} disabled={!running} className="btn-ghost">
              <RotateCcw size={14} />
              Перезапуск
            </button>
          </ActionBar>
          <button onClick={handleScan} className="btn-ghost">
            <Search size={14} />
            Сканировать эндпоинты
          </button>
        </div>
      </div>
    </div>
  )
}

export default WarpPage
