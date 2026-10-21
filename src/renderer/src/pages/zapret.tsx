import React, { useEffect, useState } from 'react'
import { useZapretStore } from '@renderer/store/zapret-store'
import { zapretStart, zapretStop, zapretRestart, zapretListStrategies, getAppConfig, patchAppConfig } from '@renderer/utils/ipc'
import { toast } from 'sonner'

const ZapretPage: React.FC = () => {
  const status = useZapretStore((s) => s.status)
  const [strategies, setStrategies] = useState<{ file: string; title: string; description: string }[]>([])
  const [applyHosts, setApplyHosts] = useState(false)
  const [hostsDomains, setHostsDomains] = useState('')

  useEffect(() => {
    zapretListStrategies().then(setStrategies).catch(() => void 0)
    getAppConfig().then((cfg) => {
      setApplyHosts(cfg.zapret?.applyHosts ?? false)
      setHostsDomains((cfg.zapret?.hostsDomains ?? []).join('\n'))
    }).catch(() => void 0)
  }, [])

  const handleStart = async (): Promise<void> => {
    try { await zapretStart() } catch (e) { toast.error(`${e}`) }
  }
  const handleStop = async (): Promise<void> => {
    try { await zapretStop() } catch (e) { toast.error(`${e}`) }
  }
  const handleRestart = async (): Promise<void> => {
    try { await zapretRestart() } catch (e) { toast.error(`${e}`) }
  }

  const handleApplyHostsToggle = async (checked: boolean): Promise<void> => {
    setApplyHosts(checked)
    try {
      await patchAppConfig({ zapret: { enabled: true, applyHosts: checked } as ZapretConfig })
    } catch (e) { toast.error(`${e}`) }
  }

  const handleHostsDomainsChange = async (value: string): Promise<void> => {
    setHostsDomains(value)
    const domains = value.split('\n').map((d) => d.trim()).filter(Boolean)
    try {
      await patchAppConfig({ zapret: { enabled: true, hostsDomains: domains } as ZapretConfig })
    } catch (e) { toast.error(`${e}`) }
  }

  return (
    <div className="p-8 max-w-3xl mx-auto">
      <h1 className="text-xl font-bold mb-1">Zapret</h1>
      <p className="text-neutral-400 text-sm mb-6">Обход DPI для Discord и YouTube</p>

      <div className="glass rounded-xl p-6 mb-4">
        <div className="flex items-center gap-3 mb-4">
          <span className={`w-3 h-3 rounded-full ${
            status.state === 'running' ? 'bg-green-500 animate-pulse-glow' :
            status.state === 'error' ? 'bg-red-500' : 'bg-neutral-600'
          }`} />
          <span className="text-sm">
            {status.state === 'running' ? 'Работает' :
             status.state === 'starting' ? 'Запуск…' :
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

      {strategies.length > 0 && (
        <div className="glass rounded-xl p-6 mb-4">
          <h3 className="text-sm font-semibold mb-3">Доступные стратегии</h3>
          <div className="space-y-2">
            {strategies.map((s) => (
              <div key={s.file} className="flex items-center gap-3 text-sm">
                <span className="text-neutral-300">{s.title}</span>
                {s.description && <span className="text-neutral-500 text-xs">{s.description}</span>}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="glass rounded-xl p-6">
        <h3 className="text-sm font-semibold mb-3">Hosts для Zapret</h3>
        <p className="text-neutral-500 text-xs mb-4">
          Некоторые провайдеры подменяют DNS-ответы. При запуске Zapret записи будут добавлены в системный файл hosts, при остановке — удалены.
        </p>

        <label className="flex items-center gap-3 mb-4 cursor-pointer">
          <input
            type="checkbox"
            checked={applyHosts}
            onChange={(e) => handleApplyHostsToggle(e.target.checked)}
            className="w-4 h-4 rounded border-neutral-600 bg-neutral-800 text-white focus:ring-neutral-500"
          />
          <span className="text-sm text-neutral-300">Применять записи hosts при запуске</span>
        </label>

        {applyHosts && (
          <textarea
            value={hostsDomains}
            onChange={(e) => handleHostsDomainsChange(e.target.value)}
            placeholder={"discord.com\nyoutube.com\ngooglevideo.com"}
            className="w-full h-24 bg-neutral-800 border border-neutral-700 rounded-lg p-3 text-sm resize-none focus:outline-none focus:border-neutral-500 font-mono"
          />
        )}
      </div>
    </div>
  )
}

export default ZapretPage