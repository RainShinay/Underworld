import React, { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  diagnosticsHistory,
  diagnosticsHistoryClear,
  diagnosticsHistoryGet,
  exportDiagnostics,
  exportLogs,
  runDiagnostics
} from '@renderer/utils/ipc'
import { toast } from 'sonner'
import {
  Activity,
  ChevronDown,
  ChevronUp,
  Copy,
  Cpu,
  Download,
  FileText,
  Globe,
  HardDrive,
  History,
  Loader2,
  Trash2
} from 'lucide-react'
import CloudDiagnostics from '@renderer/components/cloud-diagnostics'
import CollapsibleSection from '@renderer/components/collapsible-section'
import { GameRoutes } from '@renderer/components/game-routes'
import { NetTools } from '@renderer/components/net-tools'
import PageHeader from '@renderer/components/page-header'
import { localeTag, useT, type TKey } from '@renderer/i18n'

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

function historyDate(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleString(localeTag(), {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  })
}

const DiagnosticsPage: React.FC = () => {
  const [report, setReport] = useState<DiagnosticsReport | null>(null)
  const t = useT()
  const navigate = useNavigate()
  const [loading, setLoading] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [logBusy, setLogBusy] = useState(false)
  const [tookMs, setTookMs] = useState<number | null>(null)
  const [reportAt, setReportAt] = useState<string | null>(null)

  const [history, setHistory] = useState<DiagnosticsHistoryMeta[]>([])
  const [historyLoading, setHistoryLoading] = useState(true)
  const [historyError, setHistoryError] = useState<string | null>(null)
  const [historyExpanded, setHistoryExpanded] = useState(true)
  const [historyAll, setHistoryAll] = useState(false)
  const [historyClear, setHistoryClear] = useState(false)
  const [historyBusy, setHistoryBusy] = useState(false)
  const [activeHistoryId, setActiveHistoryId] = useState<string | null>(null)

  const refreshHistory = async (): Promise<void> => {
    setHistoryLoading(true)
    try {
      setHistory(await diagnosticsHistory())
      setHistoryError(null)
    } catch (e) {
      setHistoryError(String(e))
    } finally {
      setHistoryLoading(false)
    }
  }

  useEffect(() => {
    void refreshHistory()
  }, [])

  const handleRun = async (): Promise<void> => {
    if (loading) return
    setLoading(true)
    const started = Date.now()
    try {
      const result = await runDiagnostics()
      setReport(result)
      setTookMs(Date.now() - started)
      setReportAt(new Date().toISOString())
      setActiveHistoryId(null)
      toast.success(t('toast.diagnosticsDone'))
      await refreshHistory()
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

  const handleOpenHistory = async (entry: DiagnosticsHistoryMeta): Promise<void> => {
    if (historyBusy) return
    setHistoryBusy(true)
    try {
      const historical = await diagnosticsHistoryGet(entry.id)
      if (!historical) {
        toast.error(t('diag.historyMissing'))
        await refreshHistory()
        return
      }
      setReport(historical)
      setTookMs(entry.tookMs)
      setReportAt(entry.createdAt)
      setActiveHistoryId(entry.id)
      window.setTimeout(() => {
        document.getElementById('diag-report')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      }, 80)
    } catch (e) {
      toast.error(t('diag.historyLoadFailed', { error: String(e) }))
    } finally {
      setHistoryBusy(false)
    }
  }

  const handleClearHistory = async (): Promise<void> => {
    if (historyBusy) return
    setHistoryBusy(true)
    try {
      await diagnosticsHistoryClear()
      setHistory([])
      setHistoryClear(false)
      if (activeHistoryId) {
        setReport(null)
        setTookMs(null)
        setReportAt(null)
        setActiveHistoryId(null)
      }
      toast.success(t('diag.historyCleared'))
    } catch (e) {
      toast.error(t('diag.historyClearFailed', { error: String(e) }))
    } finally {
      setHistoryBusy(false)
    }
  }

  const shownHistory = historyAll ? history : history.slice(0, 5)
  const allItems = report ? [...report.binaries, ...report.dns, ...report.connectivity, ...report.system] : []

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

      {history.length > 0 && (
        <section className="uw-panel diag-history" aria-label={t('diag.history')}>
          <div className="diag-history-head">
            <button
              type="button"
              className="diag-history-title"
              onClick={() => setHistoryExpanded((value) => !value)}
              aria-expanded={historyExpanded}
            >
              <History size={14} className="text-[var(--text-3)] shrink-0" />
              <span>{t('diag.history')}</span>
              <span className="diag-history-badge">{history.length}</span>
              {historyExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            </button>
            {!historyClear && (
              <button
                type="button"
                className="btn-ghost diag-history-clear"
                onClick={() => setHistoryClear(true)}
                disabled={historyBusy}
              >
                <Trash2 size={13} />
                {t('diag.historyClear')}
              </button>
            )}
          </div>

          {historyError && (
            <p className="diag-history-error">
              {t('diag.historyLoadFailed', { error: historyError })}
            </p>
          )}

          {historyClear && (
            <div className="diag-history-confirm" role="group" aria-label={t('diag.historyClearConfirm')}>
              <p>{t('diag.historyClearConfirm')}</p>
              <div className="diag-history-confirm-actions">
                <button
                  type="button"
                  className="btn-ghost is-danger"
                  onClick={() => void handleClearHistory()}
                  disabled={historyBusy}
                >
                  {historyBusy ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />}
                  {t('diag.historyClearAction')}
                </button>
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => setHistoryClear(false)}
                  disabled={historyBusy}
                >
                  {t('diag.historyCancel')}
                </button>
              </div>
            </div>
          )}

          {historyExpanded && (
            <>
              <p className="diag-history-hint">{t('diag.historyHint', { n: 20 })}</p>
              {historyLoading && history.length === 0 ? (
                <div className="diag-history-empty">
                  <Loader2 size={14} className="animate-spin" /> {t('diag.checking')}
                </div>
              ) : (
                <div className="diag-history-list">
                  {shownHistory.map((entry) => {
                    const active = entry.id === activeHistoryId
                    return (
                      <button
                        key={entry.id}
                        type="button"
                        className={`diag-history-row${active ? ' is-active' : ''}`}
                        onClick={() => void handleOpenHistory(entry)}
                        disabled={historyBusy}
                        title={entry.issues.join(' · ') || t('diag.historyClean')}
                      >
                        <span className="diag-history-date">
                          <strong>{historyDate(entry.createdAt)}</strong>
                          <em>v{entry.appVersion}</em>
                        </span>
                        <span className="diag-history-counts">
                          {([
                            ['ok', 'diag.ok'],
                            ['warn', 'diag.warn'],
                            ['fail', 'diag.fail']
                          ] as const).map(([status, key]) => (
                            <span key={status} className={`diag-history-count is-${status}`} title={t(key)}>
                              <i />
                              {entry.counts[status]}
                            </span>
                          ))}
                        </span>
                        <span className="diag-history-issues">
                          {entry.issues.length ? entry.issues.join(' · ') : t('diag.historyClean')}
                        </span>
                        <span className="diag-history-meta">
                          {entry.tookMs !== null
                            ? t('diag.historyTook', { seconds: (entry.tookMs / 1000).toFixed(1) })
                            : ''}
                        </span>
                        <span className="diag-history-open">
                          {active ? t('diag.historyOpened') : t('diag.historyOpen')}
                        </span>
                      </button>
                    )
                  })}
                </div>
              )}
              {history.length > 5 && (
                <button
                  type="button"
                  className="btn-ghost diag-history-more"
                  onClick={() => setHistoryAll((value) => !value)}
                >
                  {historyAll ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                  {historyAll
                    ? t('diag.historyShowLess')
                    : t('diag.historyShowAll', { n: history.length })}
                </button>
              )}
            </>
          )}
        </section>
      )}

      <CloudDiagnostics />

      {!report && (
        <div className="uw-panel page-panel-pad flex items-center gap-3 diag-hint">
          <Activity size={15} className="text-[var(--text-3)] shrink-0" />
          <p className="text-xs text-[var(--text-3)]">{t('diag.hint')}</p>
        </div>
      )}

      {report && (
        <div id="diag-report" className="uw-panel page-panel-pad flex flex-wrap items-center gap-3">
          {activeHistoryId && reportAt && (
            <div className="diag-history-viewing">
              <History size={13} className="text-[var(--text-3)]" />
              <span>{t('diag.historyViewing', { date: new Date(reportAt).toLocaleString(localeTag()) })}</span>
              <button type="button" className="btn-ghost" onClick={() => void handleRun()} disabled={loading}>
                {loading ? <Loader2 size={13} className="animate-spin" /> : <Activity size={13} />}
                {t('diag.historyRunFresh')}
              </button>
            </div>
          )}
          {(
            [
              ['ok', 'diag.ok', 'var(--accent)'],
              ['warn', 'diag.warn', 'var(--warning)'],
              ['fail', 'diag.fail', 'var(--danger)']
            ] as [('ok' | 'warn' | 'fail'), TKey, string][]
          ).map(([key, label, color]) => {
            const count = allItems.filter((r) => r.status === key).length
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
      <GameRoutes onOpenSubscriptions={() => navigate('/subscriptions')} onOpenAccount={() => navigate('/account')} />
    </main>
  )
}

export default DiagnosticsPage
