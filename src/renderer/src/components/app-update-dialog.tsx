import React, { useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowRight, Check, Download, Loader2, ShieldCheck, Sparkles, X } from 'lucide-react'
import { toast } from 'sonner'
import { LogoMark } from '@renderer/components/logo'
import { useT } from '@renderer/i18n'
import { useAppearanceStore } from '@renderer/store/appearance-store'
import { usePrivacyConsentStore } from '@renderer/store/privacy-consent-store'
import {
  appUpdateInstall,
  appUpdateState,
  type AppUpdateState,
  onAppUpdateState
} from '@renderer/utils/ipc'

/**
 * Окно обновления при входе. Появляется только когда новая версия уже
 * скачана: до этого в фоне идёт загрузка, и предлагать «сейчас» рано.
 * «Позже» действует до конца запуска — при следующем старте предложение
 * вернётся, а скачанный установщик не пропадёт.
 */

const SKIP_KEY = 'uw.update.skipped'

function formatSpeed(value?: number): string {
  if (!value || value <= 0) return '—'
  return (value / 1024 / 1024).toFixed(1)
}

const AppUpdateDialog: React.FC = () => {
  const t = useT()
  const reduced = useAppearanceStore((state) => state.reduced)
  const privacyOpen = usePrivacyConsentStore((state) => state.open)
  const [state, setState] = useState<AppUpdateState | null>(null)
  const [introDone, setIntroDone] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem('uw.intro.seen') === '1'
    } catch {
      return true
    }
  })
  const [skipped, setSkipped] = useState<string | null>(() => {
    try {
      return sessionStorage.getItem(SKIP_KEY)
    } catch {
      return null
    }
  })
  const [installing, setInstalling] = useState(false)

  useEffect(() => {
    let alive = true
    void appUpdateState().then((value) => {
      if (alive) setState(value)
    }).catch(() => void 0)
    const off = onAppUpdateState((value) => {
      if (alive) setState(value)
    })
    return () => {
      alive = false
      off()
    }
  }, [])

  // Ждём заставку и, если он открыт, экран приватности: два модальных окна
  // одновременно выглядят как ошибка.
  useEffect(() => {
    if (introDone) return
    const done = (): void => setIntroDone(true)
    window.addEventListener('uw:intro-done', done)
    const fallback = window.setTimeout(done, 6500)
    return () => {
      window.removeEventListener('uw:intro-done', done)
      window.clearTimeout(fallback)
    }
  }, [introDone])

  const version = state?.latestVersion || ''
  const visible = Boolean(
    state &&
    introDone &&
    !privacyOpen &&
    state.status === 'downloaded' &&
    version &&
    version !== skipped
  )

  useEffect(() => {
    if (!visible) return
    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape' || installing) return
      dismiss()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const dismiss = (): void => {
    if (installing) return
    if (version) {
      setSkipped(version)
      try {
        sessionStorage.setItem(SKIP_KEY, version)
      } catch {
        /* сессия без storage — просто скроем до перезагрузки */
      }
    }
  }

  const install = async (): Promise<void> => {
    if (installing) return
    setInstalling(true)
    try {
      await appUpdateInstall()
    } catch (error) {
      setInstalling(false)
      toast.error(t('appUpdate.error'), { description: String(error), duration: 8000 })
    }
  }

  const notes = useMemo(() => {
    const text = state?.releaseNotes?.trim()
    if (!text) return ''
    return text.length > 1100 ? text.slice(0, 1097) + '…' : text
  }, [state?.releaseNotes])

  const speed = formatSpeed(state?.bytesPerSecond)

  return (
    <AnimatePresence>
      {visible && state && (
        <motion.div
          className="update-dialog-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduced ? 0 : 0.22 }}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) dismiss()
          }}
        >
          <motion.section
            className="update-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="update-dialog-title"
            initial={reduced ? { opacity: 0 } : { opacity: 0, y: 18, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.98 }}
            transition={{ duration: reduced ? 0 : 0.28, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="update-dialog-glow" aria-hidden="true" />
            <header className="update-dialog-head">
              <span className="update-dialog-mark"><LogoMark size={34} /></span>
              <div className="update-dialog-heading">
                <span className="update-dialog-kicker"><Sparkles size={11} /> UNDERWORLD RELEASE</span>
                <h2 id="update-dialog-title">{t('appUpdate.readyTitle')}</h2>
              </div>
              <button
                type="button"
                className="update-dialog-close"
                onClick={dismiss}
                aria-label={t('appUpdate.later')}
                disabled={installing}
              >
                <X size={16} />
              </button>
            </header>

            <p className="update-dialog-lead">{t('appUpdate.lead', { version })}</p>

            <div className="update-dialog-versions" aria-hidden="true">
              <div className="update-version-card">
                <small>{t('appUpdate.current')}</small>
                <strong>v{state.currentVersion}</strong>
              </div>
              <ArrowRight size={16} className="update-version-arrow" />
              <div className="update-version-card is-new">
                <small>{t('appUpdate.next')}</small>
                <strong>v{version}</strong>
              </div>
              <span className="update-ready-badge"><Check size={11} /> READY</span>
            </div>

            {notes && (
              <div className="update-dialog-notes">
                <span>{t('appUpdate.notes')}</span>
                <p>{notes}</p>
              </div>
            )}

            {state.status === 'downloading' && (
              <div className="update-dialog-progress" aria-live="polite">
                <div><span>{t('appUpdate.downloading')}</span><b>{t('appUpdate.progress', { percent: state.percent ?? 0, speed })}</b></div>
                <div className="update-dialog-bar"><i style={{ width: `${state.percent ?? 0}%` }} /></div>
              </div>
            )}

            <div className="update-dialog-actions">
              <button type="button" className="btn-ghost update-later" onClick={dismiss} disabled={installing}>
                {t('appUpdate.later')}
              </button>
              <button type="button" className="btn-primary update-now" onClick={() => void install()} disabled={installing}>
                {installing ? <Loader2 size={15} className="spin" /> : <Download size={15} />}
                {installing ? t('appUpdate.installing') : t('appUpdate.now')}
              </button>
            </div>

            <footer className="update-dialog-foot">
              <span><ShieldCheck size={11} /> {t('appUpdate.foot')}</span>
              <span className="update-dialog-safe">KEYS · SETTINGS · CONNECTIONS</span>
            </footer>
          </motion.section>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

export default AppUpdateDialog
