import React from 'react'
import { useTgwsStore } from '@renderer/store/tgws-store'
import { tgwsStart, tgwsStop, tgwsRestart } from '@renderer/utils/ipc'
import { toast } from 'sonner'
import { MessageCircle, Play, Square, RotateCcw } from 'lucide-react'
import PageHeader from '@renderer/components/page-header'
import PageTopBar from '@renderer/components/page-top-bar'
import ActionBar from '@renderer/components/action-bar'

const TgwsPage: React.FC = () => {
  const status = useTgwsStore((s) => s.status)
  const running = status.state === 'running'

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
    <div className="p-8 max-w-3xl mx-auto min-h-[calc(100vh-2rem)] flex flex-col gap-4">
      <PageTopBar to="/home" state={status.state} />

      <div className="flex-1 flex flex-col justify-center gap-4">
        <PageHeader
          icon={<MessageCircle size={26} />}
          accent="cyan"
          title="TG WS Proxy"
          subtitle="MTProto WebSocket прокси для Telegram"
        />

        <div className="glass rounded-2xl px-5 py-4 neon">
          <ActionBar to="/home" rowClassName="flex flex-wrap gap-3">
            <button onClick={handleStart} disabled={running || status.state === 'starting'} className="btn-primary">
              <Play size={14} />
              Запустить
            </button>
            <button onClick={handleStop} disabled={status.state === 'stopped' || status.state === 'stopping'} className="btn-ghost">
              <Square size={14} />
              Остановить
            </button>
            <button onClick={handleRestart} disabled={!running} className="btn-ghost">
              <RotateCcw size={14} />
              Перезапуск
            </button>
          </ActionBar>
        </div>
      </div>
    </div>
  )
}

export default TgwsPage
