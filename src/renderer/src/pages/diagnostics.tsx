import React, { useState } from 'react'
import { runDiagnostics } from '@renderer/utils/ipc'
import { toast } from 'sonner'
import { Activity, HardDrive, Globe, Cpu, Loader2 } from 'lucide-react'
import CollapsibleSection from '@renderer/components/collapsible-section'
import PageHeader from '@renderer/components/page-header'

function StatusIcon({ status }: { status: 'ok' | 'warn' | 'fail' }): React.ReactElement {
  if (status === 'ok') return <span className="w-2.5 h-2.5 rounded-full bg-white inline-block" />
  if (status === 'warn') return <span className="w-2.5 h-2.5 rounded-full bg-neutral-500 inline-block" />
  return <span className="w-2.5 h-2.5 rounded-full bg-neutral-700 inline-block" />
}

function DiagSection({ title, icon, items }: {
  title: string
  icon: React.ReactNode
  items: DiagResult[]
}): React.ReactElement {
  return (
    <CollapsibleSection title={title} icon={icon} defaultOpen neon="neon">
      <div className="space-y-2">
        {items.map((item, i) => (
          <div key={i} className="flex items-center gap-2.5 text-xs bg-white/[0.03] border border-white/[0.06] rounded-lg px-3 py-2">
            <StatusIcon status={item.status} />
            <span className="text-neutral-300 font-medium">{item.name}</span>
            <span className="text-neutral-500 ml-auto truncate max-w-[200px]" title={item.detail}>
              {item.detail}
            </span>
          </div>
        ))}
      </div>
    </CollapsibleSection>
  )
}

const DiagnosticsPage: React.FC = () => {
  const [report, setReport] = useState<DiagnosticsReport | null>(null)
  const [loading, setLoading] = useState(false)

  const handleRun = async (): Promise<void> => {
    setLoading(true)
    try {
      const result = await runDiagnostics()
      setReport(result)
      toast.success('Диагностика завершена')
    } catch (e) {
      toast.error(`Ошибка диагностики: ${e}`)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="p-8 max-w-3xl mx-auto min-h-[calc(100vh-2rem)] flex flex-col justify-center gap-4">
      <PageHeader
        icon={<Activity size={26} />}
        accent="white"
        title="Диагностика"
        subtitle="Проверка состояния системы и сервисов"
      />

      <button
        onClick={handleRun}
        disabled={loading}
        className="btn-primary self-center neon neon-strong"
      >
        {loading ? <Loader2 size={16} className="animate-spin" /> : <Activity size={16} />}
        {loading ? 'Проверка…' : 'Запустить диагностику'}
      </button>

      {report && (
        <div className="space-y-4 mt-2">
          <DiagSection title="Бинарники" icon={<HardDrive size={14} className="text-neutral-400" />} items={report.binaries} />
          <DiagSection title="DNS" icon={<Globe size={14} className="text-neutral-400" />} items={report.dns} />
          <DiagSection title="Подключение" icon={<Activity size={14} className="text-neutral-400" />} items={report.connectivity} />
          <DiagSection title="Система" icon={<Cpu size={14} className="text-neutral-400" />} items={report.system} />
        </div>
      )}
    </div>
  )
}

export default DiagnosticsPage
