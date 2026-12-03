import React, { useCallback, useEffect, useRef, useState } from 'react'
import { ShieldCheck } from 'lucide-react'
import { LogoMark } from '@renderer/components/logo'
import { useT } from '@renderer/i18n'
import { getAppVersion } from '@renderer/utils/ipc'
import { useAppearanceStore } from '@renderer/store/appearance-store'

/**
 * Короткая заставка при запуске. Показывается один раз за сессию окна:
 * после неё приложение уже готово, поэтому это не искусственная задержка.
 *
 * Держим заставку минимум до конца анимации (орбиты идут 2.8 с): раньше она
 * закрывалась на 2.5 с и обрывала движение. Пропуск появляется только после
 * того, как брендинг и фон уже проиграли, — случайный клик не срезает анимацию.
 */
const FULL_READY_MS = 1500
const FULL_TOTAL_MS = 2600
const REDUCED_READY_MS = 350
const REDUCED_TOTAL_MS = 1300

const IntroSplash: React.FC = () => {
  const t = useT()
  const reduced = useAppearanceStore((state) => state.reduced)
  const [visible, setVisible] = useState(() => {
    try {
      return sessionStorage.getItem('uw.intro.seen') !== '1'
    } catch {
      return true
    }
  })
  const [closing, setClosing] = useState(false)
const [ready, setReady] = useState(false)
const [phase, setPhase] = useState(0)
const [version, setVersion] = useState('')
const closeTimer = useRef<number | null>(null)
const readyTimer = useRef<number | null>(null)
const phaseTimers = useRef<number[]>([])

  const close = useCallback(() => {
    if (closeTimer.current !== null) window.clearTimeout(closeTimer.current)
    if (readyTimer.current !== null) window.clearTimeout(readyTimer.current)
    setClosing(true)
    try {
      sessionStorage.setItem('uw.intro.seen', '1')
    } catch {
      /* sessionStorage может быть недоступен — заставка просто покажется снова */
    }
    window.setTimeout(() => setVisible(false), 420)
  }, [])

  useEffect(() => {
    if (!visible) return
 void getAppVersion().then(setVersion).catch(() => void 0)
 phaseTimers.current = [
 window.setTimeout(() => setPhase(1), reduced ? 220 : 760),
 window.setTimeout(() => setPhase(2), reduced ? 420 : 1680)
 ]
    readyTimer.current = window.setTimeout(
      () => setReady(true),
      reduced ? REDUCED_READY_MS : FULL_READY_MS,
    )
    closeTimer.current = window.setTimeout(
      close,
      reduced ? REDUCED_TOTAL_MS : FULL_TOTAL_MS,
    )
    return () => {
      if (closeTimer.current !== null) window.clearTimeout(closeTimer.current)
      if (readyTimer.current !== null) window.clearTimeout(readyTimer.current)
 for (const id of phaseTimers.current) window.clearTimeout(id)
 phaseTimers.current = []
    }
  }, [close, reduced, visible])

  // Экран приватности ждёт заставку: событие говорит, что окно уже свободно.
  useEffect(() => {
    if (visible) return
    window.dispatchEvent(new Event('uw:intro-done'))
  }, [visible])

  useEffect(() => {
    if (!visible || !ready) return
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') close()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [close, ready, visible])

  if (!visible) return null

  return (
    <div className={'intro-splash' + (closing ? ' is-closing' : '')} role="presentation">
 <div className="intro-grid" aria-hidden="true" />
 <div className="intro-aurora intro-aurora-a" aria-hidden="true" />
 <div className="intro-aurora intro-aurora-b" aria-hidden="true" />
 <div className="intro-scan" aria-hidden="true" />
 <div className="intro-top">
 <span className="intro-chip">DESKTOP</span>
 {version && <span className="intro-version">v{version}</span>}
 </div>
 <div className="intro-stage">
 <div className="intro-halo" aria-hidden="true" />
 <div className="intro-orbit intro-orbit-a" aria-hidden="true" />
 <div className="intro-orbit intro-orbit-b" aria-hidden="true" />
 <LogoMark size={72} className="intro-logo" />
 <div className="intro-word">UNDERWORLD</div>
 <div className="intro-sub">NETWORK CONTROL</div>
 <div className={'intro-status' + (ready ? ' is-ready' : '')} aria-live="polite">
 <span className={'intro-dot' + (ready ? ' is-ready' : '')} aria-hidden="true" />
 <span>{ready ? t('intro.ready') : t('intro.boot')}</span>
 <span className="intro-count">{ready ? '100' : phase === 2 ? '78' : phase === 1 ? '42' : '12'}%</span>
 </div>
 <div className={'intro-track' + (ready ? ' is-ready' : '')} aria-hidden="true" style={{ '--intro-progress': ready ? '100%' : phase === 2 ? '78%' : phase === 1 ? '42%' : '12%' } as React.CSSProperties}>
 <i />
 </div>
 <div className="intro-phases" aria-hidden="true">
 <span className={phase >= 0 ? 'is-on' : ''}><i />CORE</span>
 <span className={phase >= 1 ? 'is-on' : ''}><i />NETWORK</span>
 <span className={phase >= 2 ? 'is-on' : ''}><i />LICENSES</span>
 </div>
 <div className="intro-note">{t('intro.note')}</div>
 </div>
 <div className="intro-footer">
 <span><ShieldCheck size={11} aria-hidden="true" /> SIGNED LOCALLY</span>
 <span>WINDOWS · x64</span>
 </div>
 {ready && (
 <button type="button" className="intro-skip" onClick={close}>
 {t('intro.skip')}
 </button>
 )}
 </div>
  )
}

export default IntroSplash
