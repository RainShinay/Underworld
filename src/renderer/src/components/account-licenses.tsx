import React, { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Ban, KeyRound, Loader2, MonitorSmartphone, RefreshCw, ShieldCheck, Unlock } from 'lucide-react'
import { cloudClaimLicense, cloudLicenses, cloudUpdateDevice } from '@renderer/utils/ipc'
import { useLocale, useT } from '@renderer/i18n'

interface Props {
  active: boolean
}

const AccountLicenses: React.FC<Props> = ({ active }) => {
  const t = useT()
  const locale = useLocale()
  const [items, setItems] = useState<CloudLicense[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [key, setKey] = useState('')
  const [claiming, setClaiming] = useState(false)
  const [busyDevice, setBusyDevice] = useState('')

  const dateFmt = locale === 'ru' ? 'ru-RU' : locale === 'zh' ? 'zh-CN' : 'en-US'
  const formatDate = (raw: string): string => {
    const date = new Date(raw)
    return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString(dateFmt, { day: 'numeric', month: 'short', year: 'numeric' })
  }

  const load = async (): Promise<void> => {
    setLoading(true)
    try {
      setItems(await cloudLicenses())
      setError('')
    } catch {
      setError(t('account.licenseError'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (!active) {
      setItems([])
      setError('')
      return
    }
    void load()
  }, [active])

  const claim = async (event: React.FormEvent): Promise<void> => {
    event.preventDefault()
    if (claiming || loading || !key.trim()) return
    setClaiming(true)
    setError('')
    try {
      const license = await cloudClaimLicense(key.trim())
      setItems((list) => [license, ...list.filter((item) => item.id !== license.id)])
      setKey('')
      toast.success(t('account.licenseClaimed'))
    } catch {
      setError(t('account.licenseInvalid'))
    } finally {
      setClaiming(false)
    }
  }

  const changeDevice = async (license: CloudLicense, device: CloudDevice, action: 'release' | 'block' | 'unblock'): Promise<void> => {
    const marker = license.id + ':' + device.id
    if (busyDevice) return
    setBusyDevice(marker)
    try {
      const next = await cloudUpdateDevice(license.id, device.id, action)
      setItems((list) => list.map((item) => (item.id === next.id ? next : item)))
      toast.success(t('account.licenseDeviceChanged'))
    } catch {
      setError(t('account.licenseError'))
    } finally {
      setBusyDevice('')
    }
  }

  const statusKey = (status: CloudLicense['status']): 'account.licenseStatusActive' | 'account.licenseStatusExpired' | 'account.licenseStatusRevoked' => {
    if (status === 'revoked') return 'account.licenseStatusRevoked'
    if (status === 'expired') return 'account.licenseStatusExpired'
    return 'account.licenseStatusActive'
  }

  return (
    <div className="account-card account-licenses">
      <div className="account-card-head">
        <KeyRound size={15} />
        <span>{t('account.licensesTitle')}</span>
        <span className="account-session-count">{items.length}</span>
      </div>
      <p className="account-copy">{t('account.licensesNote')}</p>
      <form className="account-license-claim" onSubmit={(e) => void claim(e)}>
        <input
          className="account-input"
          value={key}
          onChange={(e) => setKey(e.target.value.toUpperCase())}
          placeholder={t('account.licenseClaimPlaceholder')}
          spellCheck={false}
          autoComplete="off"
          aria-label={t('account.licenseClaimPlaceholder')}
        />
        <button className="btn-primary" type="submit" disabled={claiming || loading || !key.trim()}>
          {claiming ? <Loader2 size={14} className="spin" /> : <ShieldCheck size={14} />}
          {t('account.licenseClaim')}
        </button>
      </form>
      <p className="account-fine">{t('account.licenseClaimHint')}</p>
      {error && <div className="account-error">{error}</div>}
      {loading ? (
        <div className="account-license-empty"><Loader2 size={14} className="spin" /> {t('account.licenseLoading')}</div>
      ) : items.length === 0 ? (
        <div className="account-license-empty">{t('account.licenseEmpty')}</div>
      ) : (
        <div className="account-license-list">
          {items.map((license) => (
            <div className="account-license" key={license.id}>
              <div className="account-license-head">
                <div>
                  <strong>Pro · {license.termDays === 3650 ? '10 лет' : license.termDays + ' ' + t('account.licenseDays')}</strong>
                  <small>{t('account.licenseExpires', { date: formatDate(license.expiresAt) })}</small>
                </div>
                <span className={'account-license-status is-' + license.status}>{t(statusKey(license.status))}</span>
              </div>
              <div className="account-license-meta">
                <span className="account-mono">{license.prefix}-•••••-•••••-{license.last4}</span>
                <span>{t('account.licenseDevices', { used: license.activations, max: license.maxActivations })}</span>
              </div>
              {license.devices.length === 0 ? (
                <p className="account-license-empty-inline">{t('account.licenseNoDevices')}</p>
              ) : (
                <div className="account-device-list">
                  {license.devices.map((device) => {
                    const marker = license.id + ':' + device.id
                    const busy = busyDevice === marker
                    return (
                      <div className={'account-device' + (device.blockedAt ? ' is-blocked' : '')} key={device.id}>
                        <span className="account-device-icon"><MonitorSmartphone size={14} /></span>
                        <div className="account-device-meta">
                          <strong>{device.label}</strong>
                          <small>
                            {device.blockedAt ? t('account.licenseBlocked') : device.active ? t('account.licenseActiveDevice') : t('account.licenseInactive')}
                            {' · '}{formatDate(device.lastSeenAt)}
                          </small>
                        </div>
                        {device.active && (
                          <>
                            <button className="account-device-action" type="button" onClick={() => void changeDevice(license, device, 'release')} disabled={busy} title={t('account.licenseRelease')} aria-label={t('account.licenseRelease')}>
                              {busy ? <Loader2 size={13} className="spin" /> : <RefreshCw size={13} />}
                            </button>
                            <button className="account-device-action is-danger" type="button" onClick={() => void changeDevice(license, device, 'block')} disabled={busy} title={t('account.licenseBlock')} aria-label={t('account.licenseBlock')}>
                              <Ban size={13} />
                            </button>
                          </>
                        )}
                        {device.blockedAt && (
                          <button className="account-device-action" type="button" onClick={() => void changeDevice(license, device, 'unblock')} disabled={busy} title={t('account.licenseUnblock')} aria-label={t('account.licenseUnblock')}>
                            {busy ? <Loader2 size={13} className="spin" /> : <Unlock size={13} />}
                          </button>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export default AccountLicenses
