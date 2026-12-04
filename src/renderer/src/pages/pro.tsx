import React, { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import {
  BadgeCheck,
  CalendarClock,
  Check,
  FileJson,
  KeyRound,
  LockKeyhole,
  ExternalLink,
  RotateCcw,
  Sparkles,
  Zap
} from 'lucide-react'
import PageHeader from '@renderer/components/page-header'
import { licenseActivate, licenseDeactivate, licenseStatus, openExternal } from '@renderer/utils/ipc'
import { useLocale, useT } from '@renderer/i18n'
import type { TKey } from '@renderer/i18n'

const FEATURE_KEYS = ['pro.feature.auto', 'pro.feature.games', 'pro.feature.export', 'pro.feature.early'] as const

function errorKey(error: unknown): TKey {
  const msg = String(error)
  if (msg.includes('CLOUD_REQUIRED')) return 'pro.error.cloud'
  if (msg.includes('OFFLINE')) return 'pro.error.offline'
  if (msg.includes('REVOKED')) return 'pro.error.revoked'
  if (msg.includes('BLOCKED')) return 'pro.error.blocked'
  if (msg.includes('LIMIT')) return 'pro.error.limit'
  if (msg.includes('RATE')) return 'pro.error.rate'
  if (msg.includes('BAD_RESPONSE')) return 'pro.error.badResponse'
  if (msg.includes('EXPIRED')) return 'pro.error.expired'
  if (msg.includes('MISSING')) return 'pro.error.missing'
  if (msg.includes('UNSUPPORTED')) return 'pro.error.unsupported'
  return 'pro.error.invalid'
}

const ProPage: React.FC = () => {
  const t = useT()
  const locale = useLocale()
  const navigate = useNavigate()
  const [status, setStatus] = useState<LicenseStatus | null>(null)
  const [key, setKey] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const refresh = async (): Promise<void> => {
    try {
      setStatus(await licenseStatus())
    } catch {
      setStatus({ active: false, plan: 'free', features: [] })
    }
  }

  useEffect(() => {
    void refresh()
  }, [])

  const handleActivate = async (): Promise<void> => {
    if (!key.trim()) return
    setBusy(true)
    setError('')
    try {
      const next = await licenseActivate(key.trim())
      setStatus(next)
      setKey('')
      toast.success(t('pro.activated'))
    } catch (e) {
      setError(t(errorKey(e)))
    } finally {
      setBusy(false)
    }
  }

  const handleDeactivate = async (): Promise<void> => {
    setBusy(true)
    try {
      setStatus(await licenseDeactivate())
      toast.success(t('pro.deactivated'))
    } catch (e) {
      toast.error(String(e))
    } finally {
      setBusy(false)
    }
  }

  const dateFmt = locale === 'ru' ? 'ru-RU' : locale === 'zh' ? 'zh-CN' : 'en-US'
 const until = status?.validUntil
 ? new Date(status.validUntil).toLocaleDateString(dateFmt, { day: 'numeric', month: 'long', year: 'numeric' })
 : ''
 const daysLeft = status?.validUntil
 ? Math.max(0, Math.ceil((status.validUntil - Date.now()) / 86_400_000))
 : null
 const expiring = daysLeft !== null && daysLeft <= 30

  return (
    <main className="page-shell">
      <PageHeader
        icon={<Sparkles size={26} />}
        accent="violet"
        eyebrow={t('nav.workspace')}
        back="/home"
        title="Underworld Pro"
        subtitle={t('pro.subtitle')}
        right={
          <span className={'pro-status ' + (status?.active ? 'is-pro' : '')}>
            {status?.active ? <BadgeCheck size={14} /> : <LockKeyhole size={13} />}
            {status?.active ? 'PRO' : 'FREE'}
          </span>
        }
      />

      {status?.active ? (
        <>
          <div className="pro-hero is-active">
            <div className="pro-hero-glow" />
            <div className="relative">
              <span className="pro-eyebrow"><BadgeCheck size={13} /> {t('pro.activeSince')}</span>
              <h2>{t('pro.heroActive')}</h2>
              <p>{t('pro.heroActiveNote')}</p>
              <div className="pro-meta">
                <span>
                  <KeyRound size={13} />
                  {status.keyId ? t('pro.keyId') + ' · ' + status.keyId.slice(0, 8) : status.email}
                </span>
                {status.activations !== undefined && status.maxActivations !== undefined && (
                  <span>
                    <Check size={13} />
                    {t('pro.activations', { used: status.activations, max: status.maxActivations })}
                  </span>
                )}
                {until && <span><CalendarClock size={13} /> {t('pro.validUntil', { date: until })}</span>}
 {expiring && <span className="pro-expiring"><CalendarClock size={13} /> {t('pro.expiresIn', { days: daysLeft ?? 0 })}</span>}
              </div>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="uw-panel p-5">
              <div className="pro-card-head">
                <Zap size={15} />
                <span>{t('pro.feature.auto')}</span>
                <span className="pro-badge">PRO</span>
              </div>
              <p className="pro-copy">{t('pro.autoCopy')}</p>
              <button className="btn-primary mt-1" onClick={() => navigate('/warp')}>
                <Zap size={14} />
                {t('pro.openWarp')}
              </button>
            </div>

            <div className="uw-panel p-5">
              <div className="pro-card-head">
                <FileJson size={15} />
                <span>{t('pro.feature.export')}</span>
                <span className="pro-badge">PRO</span>
              </div>
              <p className="pro-copy">{t('pro.exportCopy')}</p>
              <button className="btn-ghost" onClick={() => navigate('/diagnostics')}>
                <FileJson size={14} />
                {t('pro.openDiag')}
              </button>
            </div>

            <div className="uw-panel p-5 md:col-span-2">
              <div className="pro-card-head"><KeyRound size={15} /><span>{t('pro.license')}</span></div>
              <p className="pro-copy">{t(status.online ? 'pro.licenseNote' : 'pro.licenseNoteLegacy')}</p>
              <button className="btn-ghost" onClick={() => void handleDeactivate()} disabled={busy}>
                <RotateCcw size={14} />
                {t('pro.deactivate')}
              </button>
            </div>

 {daysLeft !== null && (
 <div className={'uw-panel pro-renew p-5 md:col-span-2' + (expiring ? ' is-expiring' : '')}>
 <div className="pro-card-head">
 <CalendarClock size={15} />
 <span>{t('pro.renewTitle')}</span>
 <span className="pro-renew-days">{t('pro.expiresIn', { days: daysLeft })}</span>
 </div>
 <p className="pro-copy">{t('pro.renewCopy')}</p>
 <button
 className={expiring ? 'btn-primary' : 'btn-ghost'}
 onClick={() => void openExternal('https://underworld-nu.vercel.app/buy.html')}
 >
 {t('pro.renewCta')}
 <ExternalLink size={14} />
 </button>
 </div>
 )}
          </div>
        </>
      ) : (
        <>
          <div className="pro-hero">
            <div className="pro-hero-glow" />
            <div className="relative">
              <span className="pro-eyebrow"><Sparkles size={13} /> UNDERWORLD PRO</span>
              <h2>{t('pro.heroFree')}</h2>
              <p>{t('pro.heroFreeNote')}</p>
              <div className="pro-meta">
                <span><Check size={13} /> {t('pro.freeStays')}</span>
              </div>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            {FEATURE_KEYS.map((feature, index) => (
              <div key={feature} className="pro-feature">
                <span className="pro-feature-num">0{index + 1}</span>
                <p>{t(feature)}</p>
              </div>
            ))}
          </div>

          <div className="uw-panel p-5">
            <div className="pro-card-head">
              <KeyRound size={15} />
              <span>{t('pro.activateTitle')}</span>
            </div>
            <p className="pro-copy">{t('pro.activateCopy')}</p>
            <textarea
              value={key}
              onChange={(e) => setKey(e.target.value)}
              placeholder="UW-XXXXX-XXXXX-XXXXX-XXXXX или UW1.…"
              spellCheck={false}
              className="pro-key"
              rows={3}
            />
            {error && <p className="pro-error">{error}</p>}
            {error === t('pro.error.cloud') && (
              <button type="button" className="btn-ghost mb-3" onClick={() => navigate('/account')}>
                <LockKeyhole size={14} />
                {t('nav.account')}
              </button>
            )}
            <div className="flex flex-wrap items-center gap-3">
              <button className="btn-primary" onClick={() => void handleActivate()} disabled={busy || !key.trim()}>
                {busy ? <RotateCcw size={14} className="animate-spin" /> : <KeyRound size={14} />}
                {t('pro.activate')}
              </button>
              <span className="pro-hint">{t('pro.purchaseHint')}</span>
              <button
                type="button"
                className="pro-contact"
                onClick={() => void openExternal('https://underworld-nu.vercel.app/buy.html')}
              >
                <ExternalLink size={13} />
                {t('pro.contact')}
              </button>
            </div>
          </div>
        </>
      )}
    </main>
  )
}

export default ProPage
