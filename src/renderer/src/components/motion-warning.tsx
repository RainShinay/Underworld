import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Loader2, Sparkles, X } from 'lucide-react'
import { toast } from 'sonner'
import { useT } from '@renderer/i18n'
import { useAppearanceStore } from '@renderer/store/appearance-store'
import {
  cancelMotionWarning,
  confirmMotionWarning,
  useMotionWarningStore
} from '@renderer/store/motion-warning-store'

/**
 * Предупреждение перед полной анимацией — общее для всех точек входа.
 * Модальное окно не даёт включить тяжёлый режим случайно и честно
 * перечисляет последствия вместо абстрактного «может тормозить».
 */
const MotionWarningDialog: React.FC = () => {
  const t = useT()
  const open = useMotionWarningStore((s) => s.open)
  const osReduced = useAppearanceStore((s) => s.osReduced)
  const [busy, setBusy] = useState(false)
  const cancelRef = useRef<HTMLButtonElement>(null)
  const previousFocus = useRef<HTMLElement | null>(null)

  useEffect(() => {
    if (!open) {
      setBusy(false)
      return
    }
    previousFocus.current = document.activeElement as HTMLElement | null
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const frame = requestAnimationFrame(() => cancelRef.current?.focus())
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') cancelMotionWarning()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = previousOverflow
      previousFocus.current?.focus?.()
    }
  }, [open])

  if (!open) return null

  const confirm = async (): Promise<void> => {
    if (busy) return
    setBusy(true)
    try {
      await confirmMotionWarning()
    } catch (e) {
      toast.error(t('set.ui.motionError', { error: String(e) }))
    } finally {
      setBusy(false)
    }
  }

  return createPortal(
    <div
      className="uw-modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) cancelMotionWarning()
      }}
    >
      <div
        className="uw-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="uw-motion-warning-title"
        aria-describedby="uw-motion-warning-body"
      >
        <div className="uw-modal-head">
          <span className="uw-modal-icon" aria-hidden="true"><Sparkles size={18} strokeWidth={1.7} /></span>
          <button
            type="button"
            className="uw-modal-close"
            onClick={cancelMotionWarning}
            aria-label={t('set.ui.motionWarnClose')}
          >
            <X size={15} />
          </button>
        </div>
        <h2 id="uw-motion-warning-title">{t('set.ui.motionWarnTitle')}</h2>
        <p id="uw-motion-warning-body">{t('set.ui.motionWarnBody')}</p>
        {osReduced && (
          <div className="uw-modal-note is-warning">{t('set.ui.motionWarnOs')}</div>
        )}
        <div className="uw-modal-note">{t('set.ui.motionWarnNote')}</div>
        <div className="uw-modal-actions">
          <button type="button" className="btn-ghost" ref={cancelRef} onClick={cancelMotionWarning}>
            {t('set.ui.motionWarnCancel')}
          </button>
          <button type="button" className="btn-primary" disabled={busy} onClick={() => { void confirm() }}>
            {busy ? <Loader2 className="ui-icon spin" size={14} /> : <Sparkles className="ui-icon" size={14} />}
            {t('set.ui.motionWarnConfirm')}
          </button>
        </div>
      </div>
    </div>,
    document.body
  )
}

export default MotionWarningDialog