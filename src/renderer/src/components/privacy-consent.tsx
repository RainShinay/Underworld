import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, Loader2, ShieldCheck, X } from 'lucide-react'
import { toast } from 'sonner'
import { useT, type TKey } from '@renderer/i18n'
import { openExternal } from '@renderer/utils/ipc'
import {
  answerPrivacyConsent,
  PRIVACY_URL,
  TELEMETRY_CONSENT_VERSION,
  usePrivacyConsentStore
} from '@renderer/store/privacy-consent-store'

/**
 * Экран приватности при первом запуске.
 *
 * Показывает, какие обезличенные события уходят, и просит разрешение один раз.
 * Модальное окно не закрывается кликом мимо и без ответа: у пользователя есть
 * только два равноправных пути — разрешить или отказаться (крестик и Esc — отказ).
 */
const PrivacyConsentDialog: React.FC = () => {
  const t = useT()
  const open = usePrivacyConsentStore((s) => s.open)
  const available = usePrivacyConsentStore((s) => s.available)
  const [busy, setBusy] = useState(false)
  const declineRef = useRef<HTMLButtonElement>(null)
  const previousFocus = useRef<HTMLElement | null>(null)
  const fields: TKey[] = ['account.field.version', 'account.field.os', 'account.field.locale', 'account.field.page', 'account.field.error']

  useEffect(() => {
    if (!open) {
      setBusy(false)
      return
    }
    previousFocus.current = document.activeElement as HTMLElement | null
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const frame = requestAnimationFrame(() => declineRef.current?.focus())
    return () => {
      cancelAnimationFrame(frame)
      document.body.style.overflow = previousOverflow
      previousFocus.current?.focus?.()
    }
  }, [open])

  if (!open) return null

  const answer = async (allow: boolean): Promise<void> => {
    if (busy) return
    setBusy(true)
    try {
      await answerPrivacyConsent(allow)
      toast.success(t(allow ? 'privacy.allowToast' : 'privacy.declineToast'))
    } catch (e) {
      toast.error(t('account.error.generic'), { description: String(e).slice(0, 160) })
    } finally {
      setBusy(false)
    }
  }

  return createPortal(
    <div className="uw-modal-backdrop">
      <div
        className="uw-modal uw-privacy"
        role="dialog"
        aria-modal="true"
        aria-labelledby="uw-privacy-title"
        aria-describedby="uw-privacy-lead"
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.stopPropagation()
            void answer(false)
          }
        }}
      >
        <div className="uw-modal-head">
          <span className="uw-modal-icon" aria-hidden="true"><ShieldCheck size={18} strokeWidth={1.7} /></span>
          <button
            type="button"
            className="uw-modal-close"
            onClick={() => void answer(false)}
            disabled={busy}
            aria-label={t('privacy.decline')}
          >
            <X size={15} />
          </button>
        </div>
        <h2 id="uw-privacy-title">{t('privacy.title')}</h2>
        <p id="uw-privacy-lead">{t('privacy.lead')}</p>
        <div className="uw-privacy-collect">
          <span className="uw-privacy-label">{t('privacy.collect')}</span>
          <div className="account-field-chips">
            {fields.map((field) => (
              <span key={field}>{t(field)}</span>
            ))}
          </div>
        </div>
        <div className="uw-modal-note">{t('privacy.notSent')}</div>
        {!available && <div className="uw-modal-note is-warning">{t('privacy.unavailable')}</div>}
        <div className="uw-modal-note">{t('privacy.revoke')}</div>
        <div className="uw-privacy-foot">
          <button type="button" className="account-link" onClick={() => void openExternal(PRIVACY_URL)}>
            {t('account.privacyPolicy')}
          </button>
          <span className="uw-privacy-version">
            {t('account.consentVersion', { version: TELEMETRY_CONSENT_VERSION })} · {t('account.retention')}
          </span>
        </div>
        <div className="uw-modal-actions">
          <button type="button" className="btn-ghost" ref={declineRef} disabled={busy} onClick={() => void answer(false)}>
            {t('privacy.decline')}
          </button>
          <button type="button" className="btn-primary" disabled={busy} onClick={() => void answer(true)}>
            {busy ? <Loader2 className="ui-icon spin" size={14} /> : <Check className="ui-icon" size={14} />}
            {t('privacy.allow')}
          </button>
        </div>
      </div>
    </div>,
    document.body
  )
}

export default PrivacyConsentDialog
