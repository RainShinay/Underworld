import React, { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Cloud, Loader2, Lock, LogIn, RefreshCw, Trash2, UploadCloud } from 'lucide-react'
import { toast } from 'sonner'
import {
  cloudDiagnostics,
  cloudDiagnosticsClear,
  cloudDiagnosticsDelete,
  cloudDiagnosticsUpload
} from '@renderer/utils/ipc'
import { localeTag, useT } from '@renderer/i18n'

type Busy = 'load' | 'upload' | 'delete' | 'clear' | null
type Blocked = 'pro' | 'login' | 'unconfigured' | null

function cloudDate(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleString(localeTag(), {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  })
}

function blockedFrom(code: string): Blocked {
  if (code.includes('PRO_REQUIRED')) return 'pro'
  if (code.includes('AUTH_REQUIRED') || code.includes('INVALID_SESSION') || code.includes('SESSION_EXPIRED')) return 'login'
  if (code.includes('CLOUD_NOT_CONFIGURED')) return 'unconfigured'
  return null
}

/**
 * Облачная история проверок — только метаданные и только после явного согласия.
 * Полный отчёт остаётся локальным; компонент не получает и не показывает его.
 */
const CloudDiagnostics: React.FC = () => {
  const t = useT()
  const navigate = useNavigate()
  const [cloud, setCloud] = useState<CloudDiagnosticsHistory | null>(null)
  const [consent, setConsent] = useState(false)
  const [busy, setBusy] = useState<Busy>(null)
  const [error, setError] = useState<string | null>(null)
  const [blocked, setBlocked] = useState<Blocked>(null)
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [clearConfirm, setClearConfirm] = useState(false)

  const load = async (): Promise<void> => {
    if (busy) return
    setBusy('load')
    setError(null)
    try {
      const data = await cloudDiagnostics()
      setCloud(data)
      setBlocked(null)
    } catch (e) {
      const code = String(e)
      const state = blockedFrom(code)
      setBlocked(state)
      setCloud(null)
      if (!state) setError(code)
    } finally {
      setBusy(null)
    }
  }

  useEffect(() => {
    void load()
    // Загрузка нужна один раз при открытии страницы; дальше — кнопка обновления.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const handleUpload = async (): Promise<void> => {
    if (busy) return
    if (!consent) {
      toast.error(t('diag.cloudNeedConsent'))
      return
    }
    setBusy('upload')
    setError(null)
    try {
      const result = await cloudDiagnosticsUpload(true)
      setCloud({ runs: result.runs, retentionDays: result.retentionDays, limit: result.limit })
      setConsent(false)
      const extra: string[] = []
      if (result.skippedStale > 0) extra.push(t('diag.cloudSkippedStale', { n: result.skippedStale }))
      if (result.skippedInvalid > 0) extra.push(t('diag.cloudSkippedInvalid', { n: result.skippedInvalid }))
      toast.success(t('diag.cloudUploaded', { n: result.accepted }), extra.length ? { description: extra.join(' · ') } : {})
    } catch (e) {
      const code = String(e)
      const state = blockedFrom(code)
      if (state) {
        setBlocked(state)
        setCloud(null)
      } else {
        setError(code)
        toast.error(t('diag.cloudFailed', { error: code }))
      }
    } finally {
      setBusy(null)
    }
  }

  const handleDelete = async (id: string): Promise<void> => {
    if (busy) return
    setBusy('delete')
    setError(null)
    try {
      const removed = await cloudDiagnosticsDelete(id)
      if (removed !== 1) throw new Error('DIAGNOSTICS_NOT_FOUND')
      setCloud((current) => current ? { ...current, runs: current.runs.filter((run) => run.id !== id) } : current)
      setDeleteId(null)
      toast.success(t('diag.cloudDeleted'))
    } catch (e) {
      toast.error(t('diag.cloudFailed', { error: String(e) }))
    } finally {
      setBusy(null)
    }
  }

  const handleClear = async (): Promise<void> => {
    if (busy) return
    setBusy('clear')
    setError(null)
    try {
      await cloudDiagnosticsClear()
      setCloud((current) => current ? { ...current, runs: [] } : current)
      setClearConfirm(false)
      toast.success(t('diag.cloudCleared'))
    } catch (e) {
      toast.error(t('diag.cloudClearFailed', { error: String(e) }))
    } finally {
      setBusy(null)
    }
  }

  const header = (
    <div className="flex items-start gap-3">
      <span className="w-9 h-9 shrink-0 rounded-lg flex items-center justify-center border border-[var(--line-soft)] bg-[var(--wash)]">
        <Cloud size={16} className="text-[var(--accent)]" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2 flex-wrap">
          <h2 className="text-sm font-semibold text-[var(--text-1)]">{t('diag.cloud')}</h2>
          <span className="pro-inline">PRO</span>
        </div>
        <p className="text-xs text-[var(--text-3)] mt-1">{t('diag.cloudHint')}</p>
      </div>
      {!blocked && (
        <button
          type="button"
          className="btn-ghost"
          onClick={() => void load()}
          disabled={busy !== null}
          title={t('diag.cloudRefresh')}
          aria-label={t('diag.cloudRefresh')}
        >
          {busy === 'load' ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
        </button>
      )}
    </div>
  )

  if (blocked) {
    const message = blocked === 'pro'
      ? t('diag.cloudProRequired')
      : blocked === 'login'
        ? t('diag.cloudLoginRequired')
        : t('diag.cloudNotConfigured')
    return (
      <section className="uw-panel page-panel-pad space-y-3" aria-label={t('diag.cloud')}>
        {header}
        <div className="rounded-lg border border-[var(--line-soft)] bg-[var(--wash)] px-3 py-3">
          <p className="text-xs text-[var(--text-2)]">{message}</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <button type="button" className="btn-primary" onClick={() => navigate(blocked === 'pro' ? '/pro' : '/account')} disabled={blocked === 'unconfigured'}>
              {blocked === 'pro' ? <Lock size={13} /> : <LogIn size={13} />}
              {blocked === 'pro' ? t('diag.cloudUpgrade') : t('diag.cloudLogin')}
            </button>
            <button type="button" className="btn-ghost" onClick={() => void load()} disabled={busy !== null}>
              {busy === 'load' ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} />}
              {t('diag.cloudRetry')}
            </button>
          </div>
        </div>
      </section>
    )
  }

  return (
    <section className="uw-panel page-panel-pad space-y-3" aria-label={t('diag.cloud')}>
      {header}

      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-[var(--line-soft)] bg-[var(--wash)] px-3 py-2.5">
        <label className="flex items-start gap-2 text-xs text-[var(--text-2)] mr-auto max-w-[560px]">
          <input
            type="checkbox"
            className="mt-0.5 accent-[var(--accent)]"
            checked={consent}
            onChange={(event) => setConsent(event.target.checked)}
            disabled={busy !== null}
          />
          <span>{t('diag.cloudConsent')}</span>
        </label>
        <button
          type="button"
          className="btn-primary"
          onClick={() => void handleUpload()}
          disabled={!consent || busy !== null}
        >
          {busy === 'upload' ? <Loader2 size={13} className="animate-spin" /> : <UploadCloud size={13} />}
          {busy === 'upload' ? t('diag.cloudUploading') : t('diag.cloudUpload')}
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-[var(--danger)]/40 bg-[var(--danger)]/10 px-3 py-2 text-xs text-[var(--text-1)]" role="alert">
          {t('diag.cloudLoadFailed', { error })}
        </div>
      )}

      {cloud && (
        <div className="space-y-2">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[11px] text-[var(--text-3)]">
              {t('diag.cloudRetention', { days: cloud.retentionDays, n: cloud.limit })}
            </span>
            {!clearConfirm && cloud.runs.length > 0 && (
              <button type="button" className="btn-ghost ml-auto" onClick={() => setClearConfirm(true)} disabled={busy !== null}>
                <Trash2 size={13} />
                {t('diag.cloudClear')}
              </button>
            )}
          </div>

          {clearConfirm && (
            <div className="rounded-lg border border-[var(--danger)]/40 bg-[var(--danger)]/10 px-3 py-2">
              <p className="text-xs text-[var(--text-2)]">{t('diag.cloudClearConfirm')}</p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <button type="button" className="btn-ghost is-danger" onClick={() => void handleClear()} disabled={busy !== null}>
                  {busy === 'clear' ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />}
                  {t('diag.cloudClearYes')}
                </button>
                <button type="button" className="btn-ghost" onClick={() => setClearConfirm(false)} disabled={busy !== null}>
                  {t('diag.historyCancel')}
                </button>
              </div>
            </div>
          )}

          {cloud.runs.length === 0 ? (
            <div className="text-xs text-[var(--text-3)] rounded-lg border border-dashed border-[var(--line-soft)] px-3 py-4 text-center">
              {t('diag.cloudEmpty')}
            </div>
          ) : (
            <div className="space-y-1.5">
              {cloud.runs.map((run) => {
                const confirming = deleteId === run.id
                return (
                  <div key={run.id} className="rounded-lg border border-[var(--line-soft)] bg-[var(--wash)]">
                    <div className="flex items-center gap-2 px-3 py-2 text-xs">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline gap-2 flex-wrap">
                          <strong className="text-[var(--text-1)] font-medium">{cloudDate(run.createdAt)}</strong>
                          <em className="text-[var(--text-3)] not-italic font-mono">v{run.appVersion}</em>
                          {run.tookMs !== null && (
                            <span className="text-[var(--text-3)]">{t('diag.historyTook', { seconds: (run.tookMs / 1000).toFixed(1) })}</span>
                          )}
                        </div>
                        <div className="text-[var(--text-3)] truncate mt-0.5" title={run.issues.join(' · ') || t('diag.historyClean')}>
                          {run.issues.length ? run.issues.join(' · ') : t('diag.historyClean')}
                        </div>
                      </div>
                      <span className="hidden sm:inline-flex items-center gap-1.5 text-[11px] text-[var(--text-2)]" title={t('diag.ok')}>
                        <span className="w-2 h-2 rounded-full" style={{ background: 'var(--accent)' }} />{run.counts.ok}
                      </span>
                      <span className="hidden sm:inline-flex items-center gap-1.5 text-[11px] text-[var(--text-2)]" title={t('diag.warn')}>
                        <span className="w-2 h-2 rounded-full" style={{ background: 'var(--warning)' }} />{run.counts.warn}
                      </span>
                      <span className="hidden sm:inline-flex items-center gap-1.5 text-[11px] text-[var(--text-2)]" title={t('diag.fail')}>
                        <span className="w-2 h-2 rounded-full" style={{ background: 'var(--danger)' }} />{run.counts.fail}
                      </span>
                      <button
                        type="button"
                        className="btn-ghost shrink-0"
                        onClick={() => setDeleteId(confirming ? null : run.id)}
                        disabled={busy !== null}
                        title={t('diag.cloudDelete')}
                        aria-label={t('diag.cloudDelete')}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                    {confirming && (
                      <div className="border-t border-[var(--line-soft)] px-3 py-2">
                        <p className="text-xs text-[var(--text-2)]">{t('diag.cloudDeleteConfirm')}</p>
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          <button type="button" className="btn-ghost is-danger" onClick={() => void handleDelete(run.id)} disabled={busy !== null}>
                            {busy === 'delete' ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />}
                            {t('diag.cloudDeleteYes')}
                          </button>
                          <button type="button" className="btn-ghost" onClick={() => setDeleteId(null)} disabled={busy !== null}>
                            {t('diag.historyCancel')}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}
    </section>
  )
}

export default CloudDiagnostics
