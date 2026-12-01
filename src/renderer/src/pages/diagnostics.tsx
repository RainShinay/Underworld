import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { exportDiagnostics, exportLogs, runDiagnostics } from '@renderer/utils/ipc'
import { toast } from 'sonner'
import { Activity, HardDrive, Globe, Cpu, Download, Loader2, Copy, FileText } from 'lucide-react'
import CollapsibleSection from '@renderer/components/collapsible-section'
import { NetTools } from '@renderer/components/net-tools'
import PageHeader from '@renderer/components/page-header'
import { useT, type TKey } from '@renderer/i18n'

// Статусы читаются цветом, а не оттенком серого: ok — акцент темы,
// предупреждение — янтарный, ошибка — красный.
function StatusIcon({ status }: { status: 'ok' | 'warn' | 'fail' }): React.ReactElement {
  const color = status === 'ok' ? 'var(--accent)' : status === 'warn' ? 'var(--warning)' : 'var(--danger)'
  const glow = status === 'ok' ? 'var(--accent-line)' : 'transparent'
  return <span className="w-2.5 h-2.5 rounded-full inline-block shrink-0" style={{ background: color, boxShadow: `0 0 8px ${glow}` }} />
}

function DiagSection({ title, icon, items }: {
  title: string
  icon: React.ReactNode
  items: DiagResult[]
}): React.ReactElement {
  return (
    <CollapsibleSection title={title} icon={icon} defaultOpen>
      <div className="space-y-2">
        {items.map((item, i) => (
          <div key={i} className="flex items-center gap-2.5 text-xs bg-[var(--wash)] border border-[var(--line-soft)] rounded-lg px-3 py-2">
            <StatusIcon status={item.status} />
            <span className="text-[var(--text-2)] font-medium">{item.name}</span>
            <span className="text-[var(--text-3)] ml-auto truncate max-w-[200px]" title={item.detail}>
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
  const t = useT()
  const navigate = useNavigate()
  const [loading, setLoading] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [logBusy, setLogBusy] = useState(false)
  const [tookMs, setTookMs] = useState<number | null>(null)

  const handleRun = async (): Promise<void> => {
    setLoading(true)
    const started = Date.now()
    try {
      const result = await runDiagnostics()
      setReport(result)
      setTookMs(Date.now() - started)
      toast.success(t('toast.diagnosticsDone'))
    } catch (e) {
      toast.error(t('toast.diagnosticsFailed', { error: String(e) }))
    } finally {
      setLoading(false)
    }
  }

  // Полный отчёт — в буфер: его удобно приложить к issue, не выгружая файл.
  const handleCopy = async (): Promise<void> => {
    if (!report) return
    try {
      await navigator.clipboard.writeText(JSON.stringify(report, null, 2))
      toast.success(t('diag.copied'))
    } catch (e) {
      toast.error(t('toast.diagnosticsFailed', { error: String(e) }))
    }
  }

  // Логи приложения доступны без Pro: это первое, что просят при разборе сбоя.
  const handleLogs = async (): Promise<void> => {
    setLogBusy(true)
    try {
      const path = await exportLogs()
      if (path) toast.success(t('diag.logsSaved'), { description: path })
    } catch (e) {
      toast.error(String(e))
    } finally {
      setLogBusy(false)
    }
  }

  const handleExport = async (): Promise<void> => {
    if (!report) return
    setExporting(true)
    try {
      const path = await exportDiagnostics(report)
      if (path) toast.success(t('diag.exported'), { description: path })
    } catch (e) {
      if (String(e).includes('PRO_REQUIRED')) {
        toast.error(t('diag.proRequired'))
        navigate('/pro')
      } else {
        toast.error(t('toast.diagnosticsFailed', { error: String(e) }))
      }
    } finally {
      setExporting(false)
    }
  }

  return (
    <main className="page-shell">
      <PageHeader
        icon={<Activity size={26} />}
        accent="white"
        eyebrow={t('nav.tools')}
        back="/home"
        title={t('diag.title')}
        subtitle={t('diag.subtitle')}
        right={
          <button
            onClick={handleRun}
            disabled={loading}
            className="btn-primary"
            title={loading ? t('diag.checking') : t('diag.run')}
            aria-label={loading ? t('diag.checking') : t('diag.run')}
          >
            {loading ? <Loader2 size={14} className="animate-spin" /> : <Activity size={14} />}
            {loading ? t('diag.checking') : t('diag.run')}
          </button>
        }
      />

      {!report && (
        <div className="uw-panel page-panel-pad flex items-center gap-3 diag-hint">
          <Activity size={15} className="text-[var(--text-3)] shrink-0" />
          <p className="text-xs text-[var(--text-3)]">{t('diag.hint')}</p>
        </div>
      )}

      {report && (
        <div className="uw-panel page-panel-pad flex flex-wrap items-center gap-3">
          {(
            [
              ['ok', 'diag.ok', 'var(--accent)'],
              ['warn', 'diag.warn', 'var(--warning)'],
              ['fail', 'diag.fail', 'var(--danger)']
            ] as [('ok' | 'warn' | 'fail'), TKey, string][]
          ).map(([key, label, color]) => {
            const all = [...report.binaries, ...report.dns, ...report.connectivity, ...report.system]
            const count = all.filter((r) => r.status === key).length
            return (
              <span key={key} className="inline-flex items-center gap-2 text-xs text-[var(--text-2)]">
                <span className="w-2 h-2 rounded-full" style={{ background: color }} />
                <span className="font-mono text-[13px] text-[var(--text-1)]">{count}</span> {t(label)}
              </span>
            )
          })}
          {tookMs !== null && <span className="text-xs text-[var(--text-3)]">{t('diag.took', { seconds: (tookMs / 1000).toFixed(1) })}</span>}
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <button onClick={() => void handleCopy()} className="btn-ghost">
              <Copy size={13} />
              {t('diag.copy')}
            </button>
            <button onClick={() => void handleLogs()} disabled={logBusy} className="btn-ghost">
              {logBusy ? <Loader2 size={13} className="animate-spin" /> : <FileText size={13} />}
              {t('diag.logs')}
            </button>
            <button onClick={() => void handleExport()} disabled={exporting} className="btn-ghost">
              {exporting ? <Loader2 size={13} className="animate-spin" /> : <Download size={13} />}
              {t('diag.export')}
              <span className="pro-inline">PRO</span>
            </button>
          </div>
        </div>
      )}

      {report && (
        <div className="page-stack">
          <DiagSection title={t('diag.binaries')} icon={<HardDrive size={14} className="text-[var(--text-2)]" />} items={report.binaries} />
          <DiagSection title={t('diag.dns')} icon={<Globe size={14} className="text-[var(--text-2)]" />} items={report.dns} />
          <DiagSection title={t('diag.connectivity')} icon={<Activity size={14} className="text-[var(--text-2)]" />} items={report.connectivity} />
          <DiagSection title={t('diag.system')} icon={<Cpu size={14} className="text-[var(--text-2)]" />} items={report.system} />
        </div>
      )}

      <NetTools />
    </main>
  )
}

export default DiagnosticsPage
