import React, { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import {
  BadgeCheck,
  Check,
  Cloud,
  CloudOff,
  Copy,
  Database,
  Eye,
  EyeOff,
  Globe2,
  KeyRound,
  Loader2,
  LockKeyhole,
  LogIn,
  LogOut,
  Pencil,
  RefreshCw,
  MonitorSmartphone,
  Server,
  ShieldCheck,
  Trash2,
  UserPlus,
  X,
  UserRound,
  WifiOff
} from 'lucide-react'
import PageHeader from '@renderer/components/page-header'
import AccountLicenses from '@renderer/components/account-licenses'
import {
  cloudChangePassword,
  cloudDelete,
  cloudLogin,
  cloudLogout,
  cloudRegister,
  cloudRevokeOtherSessions,
  cloudRevokeSession,
  cloudSessions,
  cloudSetEndpoint,
  cloudStatus,
  cloudUpdateProfile,
  openExternal,
  telemetrySet,
  telemetryStatus
} from '@renderer/utils/ipc'
import { requestTelemetryConsent } from '@renderer/store/privacy-consent-store'
import { useLocale, useT } from '@renderer/i18n'
import type { TKey } from '@renderer/i18n'

const CONSENT_VERSION = '2026-11-29'
const PRIVACY_URL = 'https://underworld.app/privacy.html'
const TERMS_URL = 'https://underworld.app/terms.html'

function authErrorKey(error: unknown): TKey {
  const code = String(error)
  if (code.includes('EMAIL_TAKEN')) return 'account.error.emailTaken'
  if (code.includes('INVALID_EMAIL')) return 'account.error.email'
  if (code.includes('WEAK_PASSWORD')) return 'account.error.password'
  if (code.includes('INVALID_CREDENTIALS')) return 'account.error.credentials'
  if (code.includes('TERMS_REQUIRED')) return 'account.error.terms'
  if (code.includes('RATE_LIMITED')) return 'account.error.rate'
  if (code.includes('TIMEOUT')) return 'account.error.timeout'
  if (code.includes('NETWORK')) return 'account.error.network'
  if (code.includes('HTTPS_REQUIRED') || code.includes('BAD_ENDPOINT')) return 'account.error.endpoint'
  if (code.includes('CLOUD_NOT_CONFIGURED')) return 'account.error.notConfigured'
  return 'account.error.generic'
}

const AccountPage: React.FC = () => {
  const t = useT()
  const locale = useLocale()
  const [status, setStatus] = useState<CloudStatus | null>(null)
  const [telemetry, setTelemetry] = useState<TelemetryStatus | null>(null)
  const [tab, setTab] = useState<'login' | 'register'>('login')
  const [view, setView] = useState<'auth' | 'profile' | 'licenses' | 'devices' | 'security' | 'privacy'>('auth')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [acceptTerms, setAcceptTerms] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [endpoint, setEndpoint] = useState('')
  const [editingEndpoint, setEditingEndpoint] = useState(false)
  const [deletePassword, setDeletePassword] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [editingName, setEditingName] = useState(false)
  const [nameDraft, setNameDraft] = useState('')
  const [savingName, setSavingName] = useState(false)
  const [editingPassword, setEditingPassword] = useState(false)
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmNewPassword, setConfirmNewPassword] = useState('')
  const [savingPassword, setSavingPassword] = useState(false)
  const [passwordError, setPasswordError] = useState('')
  const [sessions, setSessions] = useState<CloudSession[]>([])
  const [sessionsBusy, setSessionsBusy] = useState(false)
  const [sessionsError, setSessionsError] = useState('')
  const [confirmRevokeOthers, setConfirmRevokeOthers] = useState(false)

  const refresh = async (force = false): Promise<void> => {
    try {
      const next = await cloudStatus(force)
      setStatus(next)
      setEndpoint(next.endpoint)
    } catch {
      setStatus({ configured: false, endpoint: '', connected: false })
    }
    try {
      setTelemetry(await telemetryStatus())
    } catch {
      setTelemetry(null)
    }
  }

  useEffect(() => {
    void refresh(true)
  }, [])

  useEffect(() => {
    if (status?.connected && view === 'auth') setView('profile')
    if (status && !status.connected && view !== 'privacy' && view !== 'auth') setView('auth')
  }, [status?.connected])

  const loadSessions = async (): Promise<void> => {
    setConfirmRevokeOthers(false)
    setSessionsBusy(true)
    try {
      setSessions(await cloudSessions())
      setSessionsError('')
    } catch {
      setSessionsError(t('account.sessionsError'))
    } finally {
      setSessionsBusy(false)
    }
  }

  // Список сессий нужен только при активном входе. После выхода он очищается.
  useEffect(() => {
    setConfirmRevokeOthers(false)
    if (!status?.connected) {
      setSessions([])
      setSessionsError('')
      return
    }
    void loadSessions()
  }, [status?.connected])

  // Статус очереди меняется в main-процессе после фоновой отправки.
  // Без опроса карточка показывала бы «в очереди» вечно.
  useEffect(() => {
    const timer = setInterval(() => {
      void telemetryStatus().then(setTelemetry).catch(() => void 0)
    }, 15000)
    return () => clearInterval(timer)
  }, [])

  const dateFmt = locale === 'ru' ? 'ru-RU' : locale === 'zh' ? 'zh-CN' : 'en-US'
  const memberSince = useMemo(() => {
    const raw = status?.account?.createdAt
    if (!raw) return ''
    const date = new Date(raw)
    return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString(dateFmt, { day: 'numeric', month: 'long', year: 'numeric' })
  }, [status, dateFmt])

  const formatSession = (raw: string): string => {
    const date = new Date(raw)
    if (Number.isNaN(date.getTime())) return '—'
    return date.toLocaleString(dateFmt, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
  }

  const submitAuth = async (event: React.FormEvent): Promise<void> => {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const next =
        tab === 'login'
          ? await cloudLogin({ email, password })
          : await cloudRegister({ email, password, name, acceptTerms })
      setStatus(next)
      setPassword('')
      setAcceptTerms(false)
      setView('profile')
      toast.success(t(tab === 'login' ? 'account.welcomeBack' : 'account.created'))
      await refresh(true)
    } catch (e) {
      setError(t(authErrorKey(e)))
    } finally {
      setBusy(false)
    }
  }

  const saveEndpoint = async (): Promise<void> => {
    setBusy(true)
    setError('')
    try {
      const next = await cloudSetEndpoint(endpoint)
      setStatus(next)
      setEditingEndpoint(false)
      toast.success(t('account.serverSaved'))
      await refresh(true)
    } catch (e) {
      setError(t(authErrorKey(e)))
    } finally {
      setBusy(false)
    }
  }

  const logout = async (): Promise<void> => {
    setBusy(true)
    try {
      setStatus(await cloudLogout())
      setView('auth')
      toast.success(t('account.loggedOut'))
      await refresh(true)
    } catch (e) {
      toast.error(t(authErrorKey(e)))
    } finally {
      setBusy(false)
    }
  }

  const saveName = async (event: React.FormEvent): Promise<void> => {
    event.preventDefault()
    if (savingName) return
    setSavingName(true)
    setError('')
    try {
      setStatus(await cloudUpdateProfile(nameDraft))
      setEditingName(false)
      toast.success(t('account.nameSaved'))
    } catch (e) {
      setError(t(authErrorKey(e)))
    } finally {
      setSavingName(false)
    }
  }

  const togglePasswordEditor = (): void => {
    if (editingPassword) {
      setCurrentPassword('')
      setNewPassword('')
      setConfirmNewPassword('')
      setPasswordError('')
    }
    setEditingPassword((v) => !v)
  }

  const savePassword = async (event: React.FormEvent): Promise<void> => {
    event.preventDefault()
    if (savingPassword) return
    setPasswordError('')
    if (newPassword.length < 10) {
      setPasswordError(t('account.passwordMin'))
      return
    }
    if (newPassword !== confirmNewPassword) {
      setPasswordError(t('account.passwordMismatch'))
      return
    }
    if (newPassword === currentPassword) {
      setPasswordError(t('account.passwordSame'))
      return
    }
    setSavingPassword(true)
    try {
      await cloudChangePassword(currentPassword, newPassword)
      setEditingPassword(false)
      setCurrentPassword('')
      setNewPassword('')
      setConfirmNewPassword('')
      toast.success(t('account.passwordChanged'))
      await loadSessions()
    } catch (e) {
      setPasswordError(t(authErrorKey(e)))
    } finally {
      setSavingPassword(false)
    }
  }

  const revokeSession = async (id: string): Promise<void> => {
    if (sessionsBusy) return
    setConfirmRevokeOthers(false)
    setSessionsBusy(true)
    try {
      await cloudRevokeSession(id)
      setSessions((list) => list.filter((session) => session.id !== id))
      toast.success(t('account.sessionRevoked'))
    } catch {
      setSessionsError(t('account.sessionsError'))
    } finally {
      setSessionsBusy(false)
    }
  }

  const revokeOtherSessions = async (): Promise<void> => {
    if (sessionsBusy) return
    if (!confirmRevokeOthers) {
      setConfirmRevokeOthers(true)
      return
    }
    setSessionsBusy(true)
    setSessionsError('')
    try {
      await cloudRevokeOtherSessions()
      setSessions((list) => list.filter((session) => session.current))
      setConfirmRevokeOthers(false)
      toast.success(t('account.sessionsRevoked'))
    } catch {
      setSessionsError(t('account.sessionsError'))
    } finally {
      setSessionsBusy(false)
    }
  }

  const removeAccount = async (): Promise<void> => {
    if (!deletePassword || deleting) return
    setDeleting(true)
    setError('')
    try {
      setStatus(await cloudDelete(deletePassword))
      setDeletePassword('')
      setConfirmDelete(false)
      toast.success(t('account.deleteDone'))
      await refresh(true)
    } catch (e) {
      setError(t(authErrorKey(e)))
    } finally {
      setDeleting(false)
    }
  }

  // Включение идёт через общий экран приватности: он же показывается один раз
  // при первом запуске. Выключение доступно всегда и без вопросов.
  const saveTelemetry = async (enabled: boolean): Promise<void> => {
    setBusy(true)
    setError('')
    try {
      if (enabled) {
        const allowed = await requestTelemetryConsent()
        if (!allowed) return
      } else {
        await telemetrySet(false, CONSENT_VERSION)
      }
      setTelemetry(await telemetryStatus())
      toast.success(t(enabled ? 'account.telemetryOn' : 'account.telemetryOff'))
    } catch {
      setError(t('account.error.generic'))
    } finally {
      setBusy(false)
    }
  }

  const copyInstallId = async (): Promise<void> => {
    if (!telemetry?.installId) return
    try {
      await navigator.clipboard.writeText(telemetry.installId)
      toast.success(t('account.copied'))
    } catch {
      toast.error(t('account.copyFailed'))
    }
  }

  const account = status?.account
  const configured = status?.configured === true
  const isPro = account?.plan === 'pro'
  const viewTabs = (
    <div className="account-view-tabs" role="tablist" aria-label={t('account.title')}>
      {(account
        ? ([
            ['profile', 'account.tab.profile'],
            ['licenses', 'account.tab.licenses'],
            ['devices', 'account.tab.devices'],
            ['security', 'account.tab.security'],
            ['privacy', 'account.tab.privacy']
          ] as const)
        : ([
            ['auth', 'account.loginTab'],
            ['privacy', 'account.tab.privacy']
          ] as const)
      ).map(([id, label]: readonly [typeof view, TKey]) => (
        <button
          key={id}
          type="button"
          role="tab"
          aria-selected={view === id}
          className={view === id ? 'is-active' : ''}
          onClick={() => setView(id)}
        >
          {t(label)}
        </button>
      ))}
    </div>
  )

  return (
    <main className="page-shell">
      <PageHeader
        icon={<UserRound size={26} />}
        accent="cyan"
        eyebrow={t('nav.workspace')}
        back="/home"
        title={t('account.title')}
        subtitle={t('account.subtitle')}
        right={
          <span className={'pro-status ' + (account ? 'is-pro' : '')}>
            {account ? <Cloud size={13} /> : <CloudOff size={13} />}
            {account ? t('account.connected') : t('account.localOnly')}
          </span>
        }
      />

      <div className="account-layout">
        <section className="account-main">
          {!configured ? (
            <div className="account-card account-setup">
              <div className="account-setup-icon"><Server size={22} /></div>
              <div>
                <h2>{t('account.notConfiguredTitle')}</h2>
                <p>{t('account.notConfiguredNote')}</p>
              </div>
              <label className="account-label" htmlFor="cloud-endpoint">{t('account.endpointLabel')}</label>
              <div className="account-row">
                <input
                  id="cloud-endpoint"
                  className="account-input"
                  value={endpoint}
                  onChange={(e) => setEndpoint(e.target.value)}
                  placeholder="https://api.underworld.app"
                  spellCheck={false}
                  autoComplete="url"
                />
                <button className="btn-primary" onClick={() => void saveEndpoint()} disabled={busy || !endpoint.trim()}>
                  {busy ? <Loader2 size={14} className="spin" /> : <Cloud size={14} />}
                  {t('account.connect')}
                </button>
              </div>
              <p className="account-fine">{t('account.endpointHint')}</p>
              {error && <div className="account-error">{error}</div>}
            </div>
          ) : account ? (
            <>
              <div className="account-hero">
                <div className="account-avatar">{account.name?.trim()?.[0]?.toUpperCase() || account.email[0]?.toUpperCase() || 'U'}</div>
                <div className="account-identity">
                  <div className="account-name-row">
                    {editingName ? (
                      <form className="account-name-form" onSubmit={(e) => void saveName(e)}>
                        <input
                          className="account-input account-name-input"
                          value={nameDraft}
                          onChange={(e) => setNameDraft(e.target.value)}
                          maxLength={60}
                          autoFocus
                          aria-label={t('account.editName')}
                        />
                        <button className="account-name-action" type="submit" disabled={savingName || !nameDraft.trim()} aria-label={t('account.saveName')}>
                          {savingName ? <Loader2 size={13} className="spin" /> : <Check size={13} />}
                        </button>
                        <button className="account-name-action" type="button" onClick={() => setEditingName(false)} aria-label={t('account.cancel')}>
                          <X size={13} />
                        </button>
                      </form>
                    ) : (
                      <>
                        <h2>{account.name || t('account.noName')}</h2>
                        <button
                          className="account-name-edit"
                          type="button"
                          onClick={() => { setNameDraft(account.name || ''); setEditingName(true) }}
                          aria-label={t('account.editName')}
                          title={t('account.editName')}
                        >
                          <Pencil size={12} />
                        </button>
                      </>
                    )}
                    <span className={'account-plan ' + (isPro ? 'is-pro' : '')}>
                      {isPro ? <BadgeCheck size={12} /> : <LockKeyhole size={12} />}
                      {isPro ? 'PRO' : 'FREE'}
                    </span>
                  </div>
                  <p>{account.email}</p>
                  {memberSince && <small>{t('account.memberSince', { date: memberSince })}</small>}
                </div>
                <button className="btn-ghost account-logout" onClick={() => void logout()} disabled={busy}>
                  <LogOut size={14} />
                  {t('account.logout')}
                </button>
              </div>

              {viewTabs}

              {view === 'profile' && (<div className="account-grid">
                <div className="account-card">
                  <div className="account-card-head"><Cloud size={15} /><span>{t('account.cloudCard')}</span></div>
                  <p className="account-copy">{t('account.cloudNote')}</p>
                  <div className="account-kv">
                    <span>{t('account.plan')}</span><b>{isPro ? 'Pro' : 'Free'}</b>
                  </div>
                  <div className="account-kv">
                    <span>{t('account.server')}</span><b className="account-mono">{status.endpoint.replace(/^https?:\/\//, '')}</b>
                  </div>
                  <div className="account-kv">
                    <span>{t('account.session')}</span><b>{status.persisted ? t('account.sessionEncrypted') : t('account.sessionMemory')}</b>
                  </div>
                  <button className="btn-ghost mt-2" onClick={() => setEditingEndpoint((v) => !v)}>
                    <Server size={14} />
                    {editingEndpoint ? t('account.cancel') : t('account.changeServer')}
                  </button>
                  {editingEndpoint && (
                    <div className="account-endpoint-edit">
                      <input
                        className="account-input"
                        value={endpoint}
                        onChange={(e) => setEndpoint(e.target.value)}
                        spellCheck={false}
                      />
                      <button className="btn-primary" onClick={() => void saveEndpoint()} disabled={busy || !endpoint.trim()}>
                        {busy ? <Loader2 size={14} className="spin" /> : <Check size={14} />}
                        {t('account.save')}
                      </button>
                    </div>
                  )}
                </div>

                <div className="account-card">
                  <div className="account-card-head"><KeyRound size={15} /><span>{t('account.proTitle')}</span></div>
                  <p className="account-copy">{t('account.proNote')}</p>
                  <div className="account-offer">
                    <span className="account-offer-icon"><BadgeCheck size={17} /></span>
                    <div>
                      <strong>{t('account.proOffer')}</strong>
                      <small>{t('account.proOfferNote')}</small>
                    </div>
                  </div>
                  <p className="account-fine">{t('account.proLicenseNote')}</p>
                </div>
              </div>)}

              {view === 'licenses' && <AccountLicenses active={Boolean(account)} />}

              {view === 'devices' && (<div className="account-card account-sessions">
                <div className="account-card-head">
                  <MonitorSmartphone size={15} />
                  <span>{t('account.sessionsTitle')}</span>
                  <span className="account-session-count">{sessions.length}</span>
                </div>
                <p className="account-copy">{t('account.sessionsNote')}</p>
                {sessionsError ? (
                  <div className="account-session-empty account-error">{sessionsError}</div>
                ) : sessionsBusy && sessions.length === 0 ? (
                  <div className="account-session-empty"><Loader2 size={14} className="spin" /> {t('account.sessionsLoading')}</div>
                ) : sessions.length === 0 ? (
                  <div className="account-session-empty">{t('account.sessionsEmpty')}</div>
                ) : (
                  <div className="account-session-list">
                    {sessions.map((session) => (
                      <div
                        className={'account-session-row' + (session.current ? ' is-current' : '')}
                        key={session.id}
                        data-session-id={session.id}
                        data-current={session.current ? 'true' : 'false'}
                      >
                        <span className="account-session-icon"><MonitorSmartphone size={15} /></span>
                        <div className="account-session-meta">
                          <strong>{session.current ? t('account.sessionCurrent') : t('account.sessionOther')}</strong>
                          <small>
                            {t('account.sessionSeen', { date: formatSession(session.lastSeenAt) })}
                            {' · '}
                            {t('account.sessionCreated', { date: formatSession(session.createdAt) })}
                          </small>
                        </div>
                        {!session.current && (
                          <button
                            type="button"
                            className="account-session-revoke"
                            title={t('account.sessionRevoke')}
                            aria-label={t('account.sessionRevoke')}
                            onClick={() => void revokeSession(session.id)}
                            disabled={sessionsBusy}
                          >
                            <X size={14} />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
                <div className="account-session-actions">
                  <button className="btn-ghost" onClick={() => void loadSessions()} disabled={sessionsBusy}>
                    <RefreshCw size={13} className={sessionsBusy ? 'spin' : ''} />
                    {t('account.sessionsRefresh')}
                  </button>
                  {sessions.length > 1 && (
                    <button className="btn-ghost is-danger" onClick={() => void revokeOtherSessions()} disabled={sessionsBusy}>
                      <LogOut size={13} />
                      {confirmRevokeOthers ? t('account.sessionsConfirm') : t('account.sessionsRevokeOthers')}
                    </button>
                  )}
                  {confirmRevokeOthers && <span className="account-confirm-note">{t('account.sessionsConfirmNote')}</span>}
                </div>
              </div>)}

              {view === 'security' && (<>
                <div className="account-card">
                  <div className="account-card-head"><KeyRound size={15} /><span>{t('account.securityTitle')}</span></div>
                  <p className="account-copy">{t('account.securityNote')}</p>
                  <button
                    type="button"
                    className="account-security-toggle"
                    onClick={togglePasswordEditor}
                  >
                    <KeyRound size={13} />
                    {editingPassword ? t('account.cancel') : t('account.changePassword')}
                  </button>
                  {editingPassword && (
                    <form className="account-password-form" onSubmit={(e) => void savePassword(e)}>
                      <label className="account-field">
                        <span>{t('account.currentPassword')}</span>
                        <input
                          className="account-input"
                          type="password"
                          value={currentPassword}
                          onChange={(e) => setCurrentPassword(e.target.value)}
                          autoComplete="current-password"
                          required
                        />
                      </label>
                      <label className="account-field">
                        <span>{t('account.newPassword')}</span>
                        <input
                          className="account-input"
                          type="password"
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          autoComplete="new-password"
                          minLength={10}
                          required
                        />
                        <small>{t('account.passwordHint')}</small>
                      </label>
                      <label className="account-field">
                        <span>{t('account.confirmPassword')}</span>
                        <input
                          className="account-input"
                          type="password"
                          value={confirmNewPassword}
                          onChange={(e) => setConfirmNewPassword(e.target.value)}
                          autoComplete="new-password"
                          minLength={10}
                          required
                        />
                      </label>
                      {passwordError && <div className="account-error">{passwordError}</div>}
                      <button className="btn-primary account-password-submit" type="submit" disabled={savingPassword || !currentPassword || newPassword.length < 10 || !confirmNewPassword}>
                        {savingPassword ? <Loader2 size={14} className="spin" /> : <Check size={14} />}
                        {savingPassword ? t('account.working') : t('account.savePassword')}
                      </button>
                    </form>
                  )}
                </div>

                {!editingPassword && (<div className="account-card account-danger">
                <div className="account-card-head"><Trash2 size={15} /><span>{t('account.deleteTitle')}</span></div>
                <p className="account-copy">{t('account.deleteNote')}</p>
                <div className="account-row">
                  <input
                    className="account-input"
                    type="password"
                    value={deletePassword}
                    onChange={(e) => { setDeletePassword(e.target.value); setConfirmDelete(false) }}
                    placeholder={t('account.password')}
                    autoComplete="current-password"
                  />
                  <button
                    className="btn-ghost is-danger"
                    onClick={() => {
                      if (!confirmDelete) {
                        setConfirmDelete(true)
                        return
                      }
                      void removeAccount()
                    }}
                    disabled={!deletePassword || deleting}
                  >
                    {deleting ? <Loader2 size={14} className="spin" /> : <Trash2 size={14} />}
                    {confirmDelete ? t('account.deleteConfirm') : t('account.delete')}
                  </button>
                </div>
                {confirmDelete && <p className="account-confirm-note">{t('account.deleteConfirmNote')}</p>}
                {error && <div className="account-error">{error}</div>}
                </div>)}
              </>)}
            </>
          ) : (
            <>
              {viewTabs}
              {view !== 'privacy' && (<>
              <div className="account-auth-card">
                <div className="account-tabs" role="tablist">
                  <button
                    role="tab"
                    aria-selected={tab === 'login'}
                    className={tab === 'login' ? 'is-active' : ''}
                    onClick={() => { setTab('login'); setError('') }}
                  >
                    <LogIn size={14} /> {t('account.loginTab')}
                  </button>
                  <button
                    role="tab"
                    aria-selected={tab === 'register'}
                    className={tab === 'register' ? 'is-active' : ''}
                    onClick={() => { setTab('register'); setError('') }}
                  >
                    <UserPlus size={14} /> {t('account.registerTab')}
                  </button>
                </div>
                <div className="account-auth-head">
                  <h2>{t(tab === 'login' ? 'account.loginTitle' : 'account.registerTitle')}</h2>
                  <p>{t(tab === 'login' ? 'account.loginNote' : 'account.registerNote')}</p>
                </div>
                <form className="account-form" onSubmit={(e) => void submitAuth(e)}>
                  {tab === 'register' && (
                    <label className="account-field">
                      <span>{t('account.name')}</span>
                      <input
                        className="account-input"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder={t('account.namePlaceholder')}
                        autoComplete="nickname"
                        maxLength={60}
                      />
                    </label>
                  )}
                  <label className="account-field">
                    <span>{t('account.email')}</span>
                    <input
                      className="account-input"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      autoComplete="email"
                      required
                    />
                  </label>
                  <label className="account-field">
                    <span>{t('account.password')}</span>
                    <div className="account-password">
                      <input
                        className="account-input"
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••••"
                        autoComplete={tab === 'login' ? 'current-password' : 'new-password'}
                        minLength={10}
                        required
                      />
                      <button type="button" className="account-eye" onClick={() => setShowPassword((v) => !v)} aria-label={t('account.togglePassword')}>
                        {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                      </button>
                    </div>
                    {tab === 'register' && <small>{t('account.passwordHint')}</small>}
                  </label>
                  {tab === 'register' && (
                    <label className="account-check">
                      <input type="checkbox" checked={acceptTerms} onChange={(e) => setAcceptTerms(e.target.checked)} />
                      <span>
                        {t('account.acceptTerms')}{' '}
                        <button type="button" className="account-link" onClick={() => void openExternal(TERMS_URL)}>
                          {t('account.termsLink')}
                        </button>
                      </span>
                    </label>
                  )}
                  {error && <div className="account-error">{error}</div>}
                  <button
                    className="btn-primary account-submit"
                    type="submit"
                    disabled={busy || !email.trim() || password.length < 10 || (tab === 'register' && !acceptTerms)}
                  >
                    {busy ? <Loader2 size={15} className="spin" /> : tab === 'login' ? <LogIn size={15} /> : <UserPlus size={15} />}
                    {busy ? t('account.working') : t(tab === 'login' ? 'account.login' : 'account.register')}
                  </button>
                </form>
                <div className="account-switch-hint">
                  {t('account.localHint')}
                  <button className="account-link" onClick={() => setEditingEndpoint((v) => !v)}>{t('account.changeServer')}</button>
                </div>
                {editingEndpoint && (
                  <div className="account-endpoint-edit">
                    <input className="account-input" value={endpoint} onChange={(e) => setEndpoint(e.target.value)} spellCheck={false} />
                    <button className="btn-ghost" onClick={() => void saveEndpoint()} disabled={busy || !endpoint.trim()}>
                      <Check size={14} /> {t('account.save')}
                    </button>
                  </div>
                )}
              </div>
              {status?.error && (
                <div className="account-offline">
                  <WifiOff size={15} />
                  <div>
                    <strong>{t('account.offlineTitle')}</strong>
                    <span>{t('account.offlineNote')}</span>
                  </div>
                  <button className="btn-ghost btn-sm" onClick={() => void refresh(true)}><RefreshCw size={13} /> {t('account.retry')}</button>
                </div>
              )}
              </>)}
            </>
          )}

          {view === 'privacy' && (<div className="account-card account-telemetry">
            <div className="account-card-head">
              <ShieldCheck size={15} />
              <span>{t('account.privacyTitle')}</span>
              <span className={'telemetry-chip ' + (telemetry?.enabled ? 'is-on' : '')}>
                {telemetry?.enabled ? t('account.telemetryEnabled') : t('account.telemetryDisabled')}
              </span>
            </div>
            <p className="account-copy">{t('account.privacyNote')}</p>
            <div className="account-field-chips">
              {['version', 'os', 'locale', 'page', 'error'].map((field) => (
                <span key={field}>{t(('account.field.' + field) as TKey)}</span>
              ))}
            </div>
            {!telemetry?.available && (
              <p className="account-fine warn">
                {t('account.telemetryNotSent')}
              </p>
            )}
            {telemetry?.enabled ? (
              <>
                <div className="account-kv">
                  <span>{t('account.installId')}</span>
                  <b className="account-mono account-install-id">{telemetry.installId}</b>
                </div>
                <div className="account-kv"><span>{t('account.queued')}</span><b>{telemetry.queued}</b></div>
                <div className="account-kv">
                  <span>{t('account.lastSent')}</span>
                  <b>{telemetry.lastSentAt ? new Date(telemetry.lastSentAt).toLocaleString(dateFmt) : t('account.never')}</b>
                </div>
                <div className="account-row">
                  <button className="btn-ghost" onClick={() => void saveTelemetry(false)} disabled={busy}>
                    <ShieldCheck size={14} /> {t('account.disableTelemetry')}
                  </button>
                  <button className="btn-ghost" onClick={() => void copyInstallId()}>
                    <Copy size={14} /> {t('account.copyId')}
                  </button>
                </div>
              </>
            ) : (
              <>
                <p className="account-copy">{t('account.telemetryEnableHint')}</p>
                <div className="account-row">
                  <button
                    className="btn-primary"
                    onClick={() => void saveTelemetry(true)}
                    disabled={busy}
                  >
                    {busy ? <Loader2 size={14} className="spin" /> : <ShieldCheck size={14} />}
                    {t('account.enableTelemetry')}
                  </button>
                  <button className="account-link" onClick={() => void openExternal(PRIVACY_URL)}>
                    {t('account.privacyPolicy')}
                  </button>
                </div>
              </>
            )}
            <div className="account-fine account-consent-meta">
              <span><Database size={12} /> {t('account.retention')}</span>
              {telemetry?.acceptedVersion === CONSENT_VERSION && (
                <span><Globe2 size={12} /> {t('account.consentVersion', { version: CONSENT_VERSION })}</span>
              )}
              <button className="account-link" onClick={() => void openExternal(PRIVACY_URL)}>{t('account.privacyPolicy')}</button>
            </div>
            {error && <div className="account-error">{error}</div>}
          </div>)}
        </section>

        <aside className="account-aside">
          <div className="account-card account-side-note">
            <div className="account-side-icon"><LockKeyhole size={18} /></div>
            <h3>{t('account.localFirstTitle')}</h3>
            <p>{t('account.localFirstNote')}</p>
          </div>
          <div className="account-card account-side-note">
            <div className="account-side-icon"><Server size={18} /></div>
            <h3>{t('account.selfHostTitle')}</h3>
            <p>{t('account.selfHostNote')}</p>
          </div>
        </aside>
      </div>
    </main>
  )
}

export default AccountPage
