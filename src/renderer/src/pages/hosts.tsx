import React, { useEffect, useState } from 'react'
import { hostsStatus, hostsGenerate, hostsApply, hostsRemove, hostsRestore } from '@renderer/utils/ipc'
import { toast } from 'sonner'
import { FileText, Check, Trash2, RotateCcw } from 'lucide-react'
import CollapsibleSection from '@renderer/components/collapsible-section'
import PageHeader from '@renderer/components/page-header'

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
    <div className="p-8 max-w-3xl mx-auto min-h-[calc(100vh-2rem)] flex flex-col justify-center gap-4">
      <PageHeader
        icon={<FileText size={26} />}
        accent="violet"
        title="Генератор Hosts"
        subtitle="Управление системным файлом hosts"
      />

      <div className="glass rounded-2xl px-5 py-4 neon">
        <textarea
          value={domainInput}
          onChange={(e) => setDomainInput(e.target.value)}
          placeholder={'example.com\nsubdomain.example.com'}
          className="w-full h-32 bg-white/[0.04] border border-white/10 rounded-xl p-3 text-sm resize-none focus:outline-none focus:border-white/25 transition-colors placeholder:text-neutral-600 font-mono"
        />
        <div className="flex flex-wrap gap-3 mt-4">
          <button onClick={handleApply} className="btn-primary">
            <Check size={14} />
            Применить
          </button>
          <button onClick={handleRemove} disabled={!status.active} className="btn-ghost">
            <Trash2 size={14} />
            Удалить записи
          </button>
          <button onClick={handleRestore} disabled={!status.backupExists} className="btn-ghost">
            <RotateCcw size={14} />
            Восстановить бэкап
          </button>
        </div>
      </div>

      {status.entries.length > 0 && (
        <CollapsibleSection title="Текущие записи" icon={<FileText size={14} className="text-neutral-400" />} neon="neon">
          <div className="space-y-1 max-h-40 overflow-y-auto">
            {status.entries.map((e, i) => (
              <div key={i} className="text-xs text-neutral-400 font-mono bg-white/[0.03] rounded px-2 py-1">{e}</div>
            ))}
          </div>
        </CollapsibleSection>
      )}
    </div>
  )
}

export default HostsPage
