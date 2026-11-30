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
  RotateCcw,
  Sparkles,
  Zap
} from 'lucide-react'
import PageHeader from '@renderer/components/page-header'
import { licenseActivate, licenseDeactivate, licenseStatus } from '@renderer/utils/ipc'
import { useLocale, useT } from '@renderer/i18n'
import type { TKey } from '@renderer/i18n'

const FEATURE_KEYS = ['pro.feature.auto', 'pro.feature.export', 'pro.feature.early'] as const

function errorKey(error: unknown): TKey {
  const msg = String(error)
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
                <span><KeyRound size={13} /> {status.email}</span>
                {until && <span><CalendarClock size={13} /> {t('pro.validUntil', { date: until })}</span>}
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
              <p className="pro-copy">{t('pro.licenseNote')}</p>
              <button className="btn-ghost" onClick={() => void handleDeactivate()} disabled={busy}>
                <RotateCcw size={14} />
                {t('pro.deactivate')}
              </button>
            </div>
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
              placeholder="UW1.…"
              spellCheck={false}
              className="pro-key"
              rows={3}
            />
            {error && <p className="pro-error">{error}</p>}
            <div className="flex flex-wrap items-center gap-3">
              <button className="btn-primary" onClick={() => void handleActivate()} disabled={busy || !key.trim()}>
                {busy ? <RotateCcw size={14} className="animate-spin" /> : <KeyRound size={14} />}
                {t('pro.activate')}
              </button>
              <span className="pro-hint">{t('pro.purchaseHint')}</span>
            </div>
          </div>
        </>
      )}
    </main>
  )
}

export default ProPage
