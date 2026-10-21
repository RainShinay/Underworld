import React from 'react'
import { useTgwsStore } from '@renderer/store/tgws-store'
import { useZapretStore } from '@renderer/store/zapret-store'
import { useWarpStore } from '@renderer/store/warp-store'
import { tgwsStart, tgwsStop, zapretStart, zapretStop, warpStart, warpStop } from '@renderer/utils/ipc'
import { toast } from 'sonner'

function StatusDot({ state }: { state: string }): React.ReactElement {
  const color =
    state === 'running' ? 'bg-green-500' :
    state === 'starting' || state === 'stopping' ? 'bg-yellow-500' :
    state === 'error' ? 'bg-red-500' : 'bg-neutral-600'
  return <span className={`inline-block w-2.5 h-2.5 rounded-full ${color}`} />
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

  return (
    <div className="p-8 max-w-4xl mx-auto">
      <h1 className="text-2xl font-bold mb-2">Underworld</h1>
      <p className="text-neutral-400 mb-8">Единый инструмент обхода блокировок</p>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {cards.map((card) => (
          <div
            key={card.name}
            className="bg-neutral-900 border border-neutral-800 rounded-xl p-5 flex flex-col gap-3"
          >
            <div className="flex items-center justify-between">
              <span className="font-semibold text-sm">{card.name}</span>
              <StatusDot state={card.status.state} />
            </div>
            <p className="text-xs text-neutral-500 flex-1">{card.desc}</p>
            <button
              onClick={card.toggle}
              disabled={card.status.state === 'starting' || card.status.state === 'stopping'}
              className={`w-full py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                card.status.state === 'running'
                  ? 'bg-red-600 hover:bg-red-700 text-white'
                  : 'bg-white hover:bg-neutral-200 text-black'
              } disabled:opacity-50`}
            >
              {card.status.state === 'running' ? 'Остановить' :
               card.status.state === 'starting' ? 'Запуск…' :
               card.status.state === 'stopping' ? 'Остановка…' : 'Запустить'}
            </button>
          </div>
        ))}
      </div>
    </div>
  )
}

export default Home