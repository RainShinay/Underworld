import React, { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import {
  Cloud, Download, Loader2, LockKeyhole, LogIn, RefreshCw, RotateCcw,
  ShieldCheck, Trash2, X
} from 'lucide-react'
import {
  appRelaunch,
  cloudProfileBackups,
  cloudProfileBackupsClear,
  cloudProfileBackupsDelete,
  cloudProfileBackupsDownload,
  cloudProfileBackupsInspect,
  cloudProfileBackupsUpload,
  profileBackupApply,
  profileBackupCancel
} from '@renderer/utils/ipc'
import { localeTag, useT } from '@renderer/i18n'

type Blocked = 'pro' | 'login' | 'unconfigured' | null
type Busy = 'load' | 'upload' | 'download' | 'inspect' | 'apply' | 'delete' | 'clear' | null

function blockedFrom(code: string): Blocked {
  if (code.includes('PRO_REQUIRED') || code.includes('PRO_FEATURE_REQUIRED')) return 'pro'
  if (code.includes('AUTH_REQUIRED') || code.includes('INVALID_SESSION') || code.includes('SESSION_EXPIRED')) return 'login'
  if (code.includes('CLOUD_NOT_CONFIGURED')) return 'unconfigured'
  return null
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0'
  if (bytes < 1024) return String(bytes) + ' B'
  return (bytes / 1024).toFixed(bytes < 10240 ? 1 : 0) + ' KB'
}

/**
 * Облачные копии профилей.
 *
 * На сервер уходит только зашифрованный конверт: пароль и открытые настройки
 * остаются на устройстве. Восстановление идёт через общий одноразовый
 * предпросмотр, поэтому копию нельзя применить без явного подтверждения.
 */
const CloudProfileBackup: React.FC = () => {
  const t = useT()
  const navigate = useNavigate()
  const [data, setData] = useState<CloudProfileBackupHistory | null>(null)
  const [blocked, setBlocked] = useState<Blocked>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<Busy>(null)
  const [consent, setConsent] = useState(false)
  const [password, setPassword] = useState('')
  const [passwordConfirm, setPasswordConfirm] = useState('')
  const [restoreId, setRestoreId] = useState<string | null>(null)
  const [restorePass, setRestorePass] = useState('')
  const [preview, setPreview] = useState<ProfileBackupPreview | null>(null)
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [clearConfirm, setClearConfirm] = useState(false)

  const showError = (e: unknown): void => {
    const code = String(e)
    const state = blockedFrom(code)
    if (state) {
      setBlocked(state)
      setData(null)
      return
    }
    if (code.includes('BACKUP_BAD_PASSWORD')) toast.error(t('set.ui.backupBadPassword'))
    else if (code.includes('BACKUP_TOO_LARGE')) toast.error(t('set.ui.backupTooLarge'))
    else if (code.includes('BACKUP_BUSY')) toast.error(t('set.ui.backupBusy'))
    else if (code.includes('BACKUP_INVALID') || code.includes('BACKUP_MALFORMED')) toast.error(t('set.ui.backupInvalid'))
    else if (code.includes('PROFILE_BACKUP_LIMIT_REACHED')) toast.error(t('set.ui.cloudLimitReached'))
    else toast.error(t('set.ui.cloudFailed', { error: code }))
  }

  const load = async (): Promise<void> => {
    if (busy) return
    setBusy('load')
    setError(null)
    try {
      const result = await cloudProfileBackups()
      setData(result)
      setBlocked(null)
    } catch (e) {
      const code = String(e)
      const state = blockedFrom(code)
      if (state) {
        setBlocked(state)
        setData(null)
      } else {
        setError(code)
      }
    } finally {
      setBusy(null)
    }
  }

  useEffect(() => {
    void load()
    // Список нужен один раз при открытии; дальше есть кнопка обновления.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const handleUpload = async (): Promise<void> => {
    if (busy) return
    if (!consent) {
      toast.error(t('set.ui.cloudNeedConsent'))
      return
    }
    if (Array.from(password).length < 8) {
      toast.error(t('set.ui.backupPasswordShort'))
      return
    }
    if (password !== passwordConfirm) {
      toast.error(t('set.ui.backupPasswordMismatch'))
      return
    }
    setBusy('upload')
    try {
      const result = await cloudProfileBackupsUpload(true, password)
      setData({
        backups: result.backups,
        retentionDays: result.retentionDays,
        limit: result.limit,
        maxBytes: result.maxBytes
      })
      setConsent(false)
      setPassword('')
      setPasswordConfirm('')
      setBlocked(null)
      toast.success(t('set.ui.cloudUploaded'))
    } catch (e) {
      showError(e)
    } finally {
      setPassword('')
      setPasswordConfirm('')
      setBusy(null)
    }
  }

  const handleDownload = async (id: string): Promise<void> => {
    if (busy) return
    setBusy('download')
    try {
      const result = await cloudProfileBackupsDownload(id)
      if (result) toast.success(t('set.ui.cloudDownloaded'), { description: result.path, duration: 12000 })
    } catch (e) {
      showError(e)
    } finally {
      setBusy(null)
    }
  }

  const handleInspect = async (): Promise<void> => {
    if (busy || !restoreId) return
    if (!restorePass) {
      toast.error(t('set.ui.backupPasswordShort'))
      return
    }
    if (preview) void profileBackupCancel(preview.token).catch(() => undefined)
    setPreview(null)
    setBusy('inspect')
    try {
      const result = await cloudProfileBackupsInspect(restoreId, restorePass)
      setPreview(result)
      setRestoreId(null)
      setRestorePass('')
    } catch (e) {
      setRestorePass('')
      showError(e)
    } finally {
      setBusy(null)
    }
  }

  const selectRestore = (id: string): void => {
    if (preview) {
      void profileBackupCancel(preview.token).catch(() => undefined)
      setPreview(null)
    }
    setDeleteId(null)
    setRestoreId((current) => current === id ? null : id)
    setRestorePass('')
  }

  const handleApply = async (): Promise<void> => {
    if (busy || !preview) return
    setBusy('apply')
    try {
      const result = await profileBackupApply(preview.token)
      setPreview(null)
      toast.success(t('set.ui.backupRestored'), {
        description: t('set.ui.backupRestoredNote', {
          accounts: result.accounts,
          subscriptions: result.subscriptions
        }),
        duration: 15000,
        action: {
          label: t('set.ui.backupRelaunch'),
          onClick: () => void appRelaunch()
        }
      })
    } catch (e) {
      setPreview(null)
      showError(e)
    } finally {
      setBusy(null)
    }
  }

  const handleCancelPreview = (): void => {
    const token = preview?.token
    setPreview(null)
    if (token) void profileBackupCancel(token).catch(() => undefined)
  }

  const handleDelete = async (id: string): Promise<void> => {
    if (busy) return
    setBusy('delete')
    try {
      await cloudProfileBackupsDelete(id)
      setData((current) => current
        ? { ...current, backups: current.backups.filter((item) => item.id !== id) }
        : current)
      setDeleteId(null)
      toast.success(t('set.ui.cloudDeleted'))
    } catch (e) {
      showError(e)
    } finally {
      setBusy(null)
    }
  }

  const handleClear = async (): Promise<void> => {
    if (busy) return
    setBusy('clear')
    try {
      const removed = await cloudProfileBackupsClear()
      setData((current) => current ? { ...current, backups: [] } : current)
      setClearConfirm(false)
      toast.success(t('set.ui.cloudCleared', { n: removed }))
    } catch (e) {
      showError(e)
    } finally {
      setBusy(null)
    }
  }

  return (
    <>
      <section className="backup-card">
        <div className="backup-card-head">
          <span className="backup-card-icon"><Cloud size={17} /></span>
          <div className="backup-card-heading">
            <div className="backup-card-title">
              <h4>{t('set.ui.cloudTitle')}</h4>
              <span className="pro-inline">PRO</span>
            </div>
            <p className="backup-copy">{t('set.ui.cloudHint')}</p>
          </div>
          {!blocked && (
            <button
              type="button"
              className="btn-ghost"
              onClick={() => void load()}
              disabled={busy !== null}
              title={t('set.ui.cloudRefresh')}
              aria-label={t('set.ui.cloudRefresh')}
            >
              <RefreshCw size={14} className={busy === 'load' ? 'animate-spin' : ''} />
            </button>
          )}
        </div>

        {blocked === 'pro' && (
          <div className="backup-warning" role="status">
            <LockKeyhole size={14} />
            <span>{t('set.ui.cloudPro')}</span>
            <button type="button" className="btn-ghost" onClick={() => navigate('/pro')}>
              {t('set.ui.cloudGoPro')}
            </button>
          </div>
        )}
        {blocked === 'login' && (
          <div className="backup-warning" role="status">
            <LogIn size={14} />
            <span>{t('set.ui.cloudLogin')}</span>
            <button type="button" className="btn-ghost" onClick={() => navigate('/account')}>
              {t('set.ui.cloudGoAccount')}
            </button>
          </div>
        )}
        {blocked === 'unconfigured' && (
          <p className="backup-warning" role="status">
            <Cloud size={14} /> {t('set.ui.cloudUnconfigured')}
          </p>
        )}
        {error && !blocked && (
          <p className="backup-warning" role="alert">{t('set.ui.cloudFailed', { error })}</p>
        )}

        {!blocked && (
          <>
            <label className="flex items-start gap-2.5 text-xs text-[var(--text-2)] leading-relaxed">
              <input
                type="checkbox"
                checked={consent}
                onChange={(event) => setConsent(event.target.checked)}
                disabled={busy !== null}
                style={{ accentColor: 'var(--accent)' }}
                className="mt-0.5 shrink-0"
              />
              <span>{t('set.ui.cloudConsent')}</span>
            </label>

            <div className="backup-fields">
              <label className="backup-field" htmlFor="cloud-backup-pass">
                <span>{t('set.ui.cloudPassword')}</span>
                <input
                  id="cloud-backup-pass"
                  type="password"
                  className="backup-input"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  autoComplete="new-password"
                  maxLength={256}
                  spellCheck={false}
                  disabled={busy !== null}
                />
              </label>
              <label className="backup-field" htmlFor="cloud-backup-pass-confirm">
                <span>{t('set.ui.cloudPasswordConfirm')}</span>
                <input
                  id="cloud-backup-pass-confirm"
                  type="password"
                  className="backup-input"
                  value={passwordConfirm}
                  onChange={(event) => setPasswordConfirm(event.target.value)}
                  autoComplete="new-password"
                  maxLength={256}
                  spellCheck={false}
                  disabled={busy !== null}
                />
              </label>
            </div>

            <div className="backup-actions">
              <button
                type="button"
                className="btn-primary"
                onClick={() => void handleUpload()}
                disabled={busy !== null}
              >
                {busy === 'upload' ? <Loader2 size={14} className="animate-spin" /> : <ShieldCheck size={14} />}
                {busy === 'upload' ? t('set.ui.cloudUploading') : t('set.ui.cloudUpload')}
              </button>
              {data && data.backups.length > 0 && (
                clearConfirm ? (
                  <span className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs text-[var(--text-3)]">{t('set.ui.cloudClearConfirm')}</span>
                    <button type="button" className="btn-ghost" onClick={() => void handleClear()} disabled={busy !== null}>
                      {busy === 'clear' ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />}
                      {t('set.ui.cloudDelete')}
                    </button>
                    <button type="button" className="btn-ghost" onClick={() => setClearConfirm(false)} disabled={busy !== null}>
                      {t('set.ui.backupCancel')}
                    </button>
                  </span>
                ) : (
                  <button type="button" className="btn-ghost" onClick={() => setClearConfirm(true)} disabled={busy !== null}>
                    <Trash2 size={14} /> {t('set.ui.cloudClear')}
                  </button>
                )
              )}
            </div>

            <p className="text-[11px] text-[var(--text-3)] leading-relaxed">
              {t('set.ui.cloudLimit', {
                limit: data?.limit ?? 5,
                size: Math.round((data?.maxBytes ?? 786432) / 1024),
                days: data?.retentionDays ?? 90
              })}
            </p>

            {data && data.backups.length === 0 && (
              <p className="backup-meta" role="status">{t('set.ui.cloudEmpty')}</p>
            )}

            {data && data.backups.length > 0 && (
              <div className="space-y-2">
                {data.backups.map((backup) => (
                  <div
                    key={backup.id}
                    className="rounded-lg border border-[var(--line-soft)] bg-[var(--wash)] p-3"
                  >
                    <div className="flex items-start gap-3 flex-wrap">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm text-[var(--text-1)]">
                          {t('set.ui.cloudCreated', {
                            date: new Date(backup.createdAt).toLocaleString(localeTag()),
                            version: backup.appVersion
                          })}
                        </p>
                        <p className="text-[11px] text-[var(--text-3)] mt-0.5">
                          {formatBytes(backup.bytes)}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <button
                          type="button"
                          className="btn-ghost"
                          onClick={() => void handleDownload(backup.id)}
                          disabled={busy !== null}
                          title={t('set.ui.cloudDownload')}
                        >
                          {busy === 'download' ? <Loader2 size={13} className="animate-spin" /> : <Download size={13} />}
                          {t('set.ui.cloudDownload')}
                        </button>
                        <button
                          type="button"
                          className="btn-ghost"
                          onClick={() => selectRestore(backup.id)}
                          disabled={busy !== null}
                        >
                          {restoreId === backup.id ? <X size={13} /> : <RotateCcw size={13} />}
                          {t('set.ui.cloudRestore')}
                        </button>
                        {deleteId === backup.id ? (
                          <span className="flex items-center gap-1.5">
                            <button
                              type="button"
                              className="btn-ghost"
                              onClick={() => void handleDelete(backup.id)}
                              disabled={busy !== null}
                            >
                              {busy === 'delete' ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />}
                              {t('set.ui.cloudDeleteConfirm')}
                            </button>
                            <button
                              type="button"
                              className="btn-ghost"
                              onClick={() => setDeleteId(null)}
                              disabled={busy !== null}
                            >
                              {t('set.ui.backupCancel')}
                            </button>
                          </span>
                        ) : (
                          <button
                            type="button"
                            className="btn-ghost"
                            onClick={() => setDeleteId(backup.id)}
                            disabled={busy !== null}
                            title={t('set.ui.cloudDelete')}
                            aria-label={t('set.ui.cloudDelete')}
                          >
                            <Trash2 size={13} />
                          </button>
                        )}
                      </div>
                    </div>

                    {restoreId === backup.id && (
                      <div className="mt-3 pt-3 border-t border-[var(--line-soft)] flex items-end gap-2 flex-wrap">
                        <label className="backup-field flex-1 min-w-[180px]" htmlFor={'cloud-restore-pass-' + backup.id}>
                          <span>{t('set.ui.cloudRestorePassword')}</span>
                          <input
                            id={'cloud-restore-pass-' + backup.id}
                            type="password"
                            className="backup-input"
                            value={restorePass}
                            onChange={(event) => setRestorePass(event.target.value)}
                            autoComplete="current-password"
                            maxLength={256}
                            spellCheck={false}
                            disabled={busy !== null}
                          />
                        </label>
                        <button
                          type="button"
                          className="btn-ghost"
                          onClick={() => void handleInspect()}
                          disabled={busy !== null || !restorePass}
                        >
                          {busy === 'inspect' ? <Loader2 size={13} className="animate-spin" /> : <LockKeyhole size={13} />}
                          {busy === 'inspect' ? t('set.ui.cloudChecking') : t('set.ui.cloudCheck')}
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </section>

      {preview && (
        <section className="backup-card backup-preview" role="status" aria-live="polite">
          <div className="backup-preview-head">
            <ShieldCheck size={16} />
            <strong>{t('set.ui.cloudPreviewTitle')}</strong>
            <span className="backup-file">{preview.fileName}</span>
          </div>
          <p className="backup-meta">
            {t('set.ui.backupPreviewMeta', {
              date: new Date(preview.createdAt).toLocaleString(localeTag()),
              version: preview.appVersion
            })}
          </p>
          <p className="backup-stats">
            {t('set.ui.backupPreviewCounts', {
              accounts: preview.accounts,
              subscriptions: preview.subscriptions,
              templates: preview.templates,
              nodes: preview.nodes
            })}
          </p>
          {preview.hasLicense && (
            <p className="backup-warning">
              <LockKeyhole size={13} /> {t('set.ui.backupPreviewLicense')}
            </p>
          )}
          <p className="backup-warning">
            <ShieldCheck size={13} /> {t('set.ui.backupApplyWarning')}
          </p>
          <div className="backup-actions backup-preview-actions">
            <button type="button" onClick={() => void handleApply()} disabled={busy !== null} className="btn-primary">
              {busy === 'apply' ? <Loader2 size={14} className="animate-spin" /> : <RotateCcw size={14} />}
              {busy === 'apply' ? t('set.ui.backupApplying') : t('set.ui.backupApply')}
            </button>
            <button type="button" onClick={handleCancelPreview} disabled={busy !== null} className="btn-ghost">
              <X size={14} /> {t('set.ui.backupCancel')}
            </button>
          </div>
          <p className="backup-expiry">
            {t('set.ui.backupExpires', {
              minutes: Math.max(1, Math.ceil((new Date(preview.expiresAt).getTime() - Date.now()) / 60_000))
            })}
          </p>
        </section>
      )}
    </>
  )
}

export default CloudProfileBackup
