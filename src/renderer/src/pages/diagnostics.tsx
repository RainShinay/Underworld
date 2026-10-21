import React, { useState } from 'react'
import { motion } from 'framer-motion'
import { runDiagnostics } from '@renderer/utils/ipc'
import { toast } from 'sonner'
import { Activity, HardDrive, Globe, Cpu, Loader2 } from 'lucide-react'

function StatusIcon({ status }: { status: 'ok' | 'warn' | 'fail' }): React.ReactElement {
  if (status === 'ok') return <span className="w-2.5 h-2.5 rounded-full bg-green-500 inline-block" />
  if (status === 'warn') return <span className="w-2.5 h-2.5 rounded-full bg-yellow-500 inline-block" />
  return <span className="w-2.5 h-2.5 rounded-full bg-red-500 inline-block" />
}

function DiagSection({ title, icon, items }: {
  title: string
  icon: React.ReactNode
  items: DiagResult[]
}): React.ReactElement {
  return (
    <div className="glass rounded-xl p-5">
      <div className="flex items-center gap-2 mb-3">
        {icon}
        <h3 className="text-sm font-semibold">{title}</h3>
      </div>
      <div className="space-y-2">
        {items.map((item, i) => (
          <div key={i} className="flex items-center gap-2 text-xs">
            <StatusIcon status={item.status} />
            <span className="text-neutral-300 font-medium">{item.name}</span>
            <span className="text-neutral-500 ml-auto truncate max-w-[200px]" title={item.detail}>
              {item.detail}
            </span>
          </div>
        ))}
      </div>
    </div>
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
    <div className="p-8 max-w-3xl mx-auto">
      <motion.h1
        className="text-xl font-bold mb-1"
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
      >
        Диагностика
      </motion.h1>
      <p className="text-neutral-400 text-sm mb-6">Проверка состояния системы и сервисов</p>

      <button
        onClick={handleRun}
        disabled={loading}
        className="px-5 py-2.5 bg-white text-black rounded-lg text-sm font-medium hover:bg-neutral-200 disabled:opacity-50 cursor-pointer transition-all duration-200 hover:shadow-lg hover:shadow-white/10 mb-6 flex items-center gap-2"
      >
        {loading ? <Loader2 size={16} className="animate-spin" /> : <Activity size={16} />}
        {loading ? 'Проверка…' : 'Запустить диагностику'}
      </button>

      {report && (
        <motion.div
          className="space-y-4"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
        >
          <DiagSection title="Бинарники" icon={<HardDrive size={14} className="text-neutral-400" />} items={report.binaries} />
          <DiagSection title="DNS" icon={<Globe size={14} className="text-neutral-400" />} items={report.dns} />
          <DiagSection title="Подключение" icon={<Activity size={14} className="text-neutral-400" />} items={report.connectivity} />
          <DiagSection title="Система" icon={<Cpu size={14} className="text-neutral-400" />} items={report.system} />
        </motion.div>
      )}
    </div>
  )
}

export default DiagnosticsPage