import React, { useEffect, useState } from 'react'
import { hostsStatus, hostsGenerate, hostsApply, hostsRemove, hostsRestore } from '@renderer/utils/ipc'
import { toast } from 'sonner'

const HostsPage: React.FC = () => {
  const [status, setStatus] = useState<{ active: boolean; entries: string[]; backupExists: boolean }>({
    active: false, entries: [], backupExists: false
  })
  const [domainInput, setDomainInput] = useState('')

  useEffect(() => {
    hostsStatus().then(setStatus).catch(() => void 0)
  }, [])

  const refresh = async (): Promise<void> => {
    try { setStatus(await hostsStatus()) } catch { /* noop */ }
  }

  const handleApply = async (): Promise<void> => {
    const domains = domainInput.split('\n').map((d) => d.trim()).filter(Boolean)
    if (!domains.length) { toast.error('Введите хотя бы один домен'); return }
    try {
      const entries = await hostsGenerate(domains)
      await hostsApply(entries)
      toast.success(`Применено ${entries.length} записей`)
      setDomainInput('')
      await refresh()
    } catch (e) { toast.error(`${e}`) }
  }

  const handleRemove = async (): Promise<void> => {
    try {
      await hostsRemove()
      toast.success('Записи удалены из hosts')
      await refresh()
    } catch (e) { toast.error(`${e}`) }
  }

  const handleRestore = async (): Promise<void> => {
    try {
      await hostsRestore()
      toast.success('Hosts восстановлен из бэкапа')
      await refresh()
    } catch (e) { toast.error(`${e}`) }
  }

  return (
    <div className="p-8 max-w-3xl mx-auto">
      <h1 className="text-xl font-bold mb-1">Генератор Hosts</h1>
      <p className="text-neutral-400 text-sm mb-6">Управление системным файлом hosts</p>

      <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-6 mb-4">
        <div className="flex items-center gap-3 mb-4">
          <span className={`w-3 h-3 rounded-full ${status.active ? 'bg-green-500' : 'bg-neutral-600'}`} />
          <span className="text-sm">
            {status.active ? `Активно (${status.entries.length} записей)` : 'Не активно'}
          </span>
        </div>

        <textarea
          value={domainInput}
          onChange={(e) => setDomainInput(e.target.value)}
          placeholder={"example.com\nsubdomain.example.com"}
          className="w-full h-32 bg-neutral-800 border border-neutral-700 rounded-lg p-3 text-sm resize-none focus:outline-none focus:border-neutral-500"
        />

        <div className="flex gap-3 mt-4">
          <button
            onClick={handleApply}
            className="px-4 py-2 bg-white text-black rounded-lg text-sm font-medium hover:bg-neutral-200 cursor-pointer"
          >
            Применить
          </button>
          <button
            onClick={handleRemove}
            disabled={!status.active}
            className="px-4 py-2 bg-neutral-700 text-white rounded-lg text-sm font-medium hover:bg-neutral-600 disabled:opacity-50 cursor-pointer"
          >
            Удалить записи
          </button>
          <button
            onClick={handleRestore}
            disabled={!status.backupExists}
            className="px-4 py-2 bg-neutral-700 text-white rounded-lg text-sm font-medium hover:bg-neutral-600 disabled:opacity-50 cursor-pointer"
          >
            Восстановить бэкап
          </button>
        </div>
      </div>

      {status.entries.length > 0 && (
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-6">
          <h3 className="text-sm font-semibold mb-3">Текущие записи</h3>
          <div className="space-y-1 max-h-40 overflow-y-auto">
            {status.entries.map((e, i) => (
              <div key={i} className="text-xs text-neutral-400 font-mono">{e}</div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

export default HostsPage