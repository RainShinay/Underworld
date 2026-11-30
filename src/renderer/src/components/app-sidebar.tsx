import React, { useEffect } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  Activity,
  BookOpen,
  Boxes,
  ChevronRight,
  Gauge,
  Home as HomeIcon,
  Layers as LayersIcon,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings as SettingsIcon,
  ShieldCheck,
  Sparkles,
  UserRound
} from 'lucide-react'
import { LogoMark } from '@renderer/components/logo'
import { useTgwsStore } from '@renderer/store/tgws-store'
import { useZapretStore } from '@renderer/store/zapret-store'
import { useWarpStore } from '@renderer/store/warp-store'
import { useSidebarStore } from '@renderer/store/sidebar-store'
import { binariesStatus } from '@renderer/utils/ipc'
import { useT } from '@renderer/i18n'

const SHORTCUTS: Record<string, string> = {
  '/home': '1',
  '/tgws': '2',
  '/zapret': '3',
  '/warp': '4',
  '/hosts': '5',
  '/diagnostics': '6',
  '/settings': '7'
}

type NavItem = {
  key: string
  path: string
  icon: typeof HomeIcon
  label: string
  hint?: string
}

const AppSidebar: React.FC = () => {
  const location = useLocation()
  const navigate = useNavigate()
  const t = useT()
  const autoHide = useSidebarStore((s) => s.autoHide)
  const revealed = useSidebarStore((s) => s.revealed)
  const setAutoHide = useSidebarStore((s) => s.setAutoHide)
  const reveal = useSidebarStore((s) => s.reveal)
  const conceal = useSidebarStore((s) => s.conceal)
  // Переход по разделу закрывает выдвижную панель: контент важнее меню.
  useEffect(() => {
    conceal()
  }, [location.pathname, conceal])

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      const target = event.target as HTMLElement | null
      const typing = target instanceof HTMLElement && target.closest('input, textarea, select, [contenteditable="true"]')
      if (!typing && (event.ctrlKey || event.metaKey) && !event.shiftKey && !event.altKey && event.key.toLowerCase() === 'b') {
        event.preventDefault()
        if (!autoHide) {
          void setAutoHide(true).catch(() => void 0)
          return
        }
        if (revealed) conceal(); else reveal()
        return
      }
      if (event.key === 'Escape' && autoHide) conceal()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [autoHide, revealed, conceal, reveal, setAutoHide])

  const primaryNav: NavItem[] = [
    {
      key: 'home',
      path: '/home',
      icon: HomeIcon,
      label: t('nav.overview'),
      hint: t('nav.hintOverview')
    },
    {
      key: 'subscriptions',
      path: '/subscriptions',
      icon: LayersIcon,
      label: t('nav.subscriptions'),
      hint: t('nav.hintSubscriptions')
    },
    {
      key: 'pro',
      path: '/pro',
      icon: Sparkles,
      label: t('nav.pro'),
      hint: t('nav.hintPro')
    }
  ]

  const toolsNav: NavItem[] = [
    { key: 'tgws', path: '/tgws', icon: Boxes, label: t('nav.tgws') },
    { key: 'zapret', path: '/zapret', icon: ShieldCheck, label: t('nav.zapret') },
    { key: 'warp', path: '/warp', icon: Gauge, label: t('nav.warp') },
    { key: 'hosts', path: '/hosts', icon: BookOpen, label: t('nav.hosts') },
    { key: 'diagnostics', path: '/diagnostics', icon: Activity, label: t('nav.diagnostics') }
  ]

  const tgwsState = useTgwsStore((s) => s.status.state)
  const zapretState = useZapretStore((s) => s.status.state)
  const warpState = useWarpStore((s) => s.status.state)
  const states = [tgwsState, zapretState, warpState]
  const running = states.filter((s) => s === 'running').length
  const busy = states.some((s) => s === 'starting' || s === 'stopping')
  const failed = states.some((s) => s === 'error')

  const [missingBins, setMissingBins] = React.useState(0)
  useEffect(() => {
    const refresh = (): void => {
      binariesStatus()
        .then((list) => setMissingBins(list.filter((b) => !b.installed).length))
        .catch(() => setMissingBins(0))
    }
    refresh()
    window.addEventListener('underworld:binaries-changed', refresh)
    return () => window.removeEventListener('underworld:binaries-changed', refresh)
  }, [])

  const core = failed
    ? { title: t('core.attention'), note: t('core.attentionNote'), dot: 'is-bad' }
    : missingBins > 0
      ? { title: t('core.installNeeded'), note: t('core.missingNote', { n: missingBins }), dot: 'is-warn' }
      : busy
        ? { title: t('core.switching'), note: t('core.switchingNote'), dot: 'is-warn' }
        : running > 0
          ? { title: t('core.active'), note: t('core.activeNote', { n: running }), dot: '' }
          : { title: t('core.waiting'), note: t('core.waitingNote'), dot: 'is-idle' }

  const renderItem = (item: NavItem, index: number): React.ReactElement => {
    const Icon = item.icon
    const isActive = location.pathname.startsWith(item.path)
    const title =
      item.label +
      (item.hint ? ' — ' + item.hint : '') +
      (SHORTCUTS[item.path] ? ' (Ctrl+' + SHORTCUTS[item.path] + ')' : '')
    return (
      <motion.button
        key={item.key}
        onClick={() => navigate(item.path)}
        initial={{ opacity: 0, x: -10 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ delay: index * 0.035, duration: 0.22 }}
        whileTap={{ scale: 0.985 }}
        className={'sidebar-link ' + (isActive ? 'is-active' : '')}
        title={title}
      >
        {isActive && <motion.div layoutId="sidebar-indicator" className="sidebar-active-bar" />}
        <span className="sidebar-icon">
          <Icon size={16} strokeWidth={1.8} />
        </span>
        <span className="sidebar-label">{item.label}</span>
        {SHORTCUTS[item.path] && <kbd className="sidebar-kbd">Ctrl {SHORTCUTS[item.path]}</kbd>}
      </motion.button>
    )
  }

  const asideClass =
    'app-sidebar z-10' +
    (autoHide ? ' is-auto' : '') +
    (autoHide && revealed ? ' is-open' : '')

  return (
    <>
      {autoHide && (
        <button
          type="button"
          className={'sidebar-handle' + (revealed ? ' is-open' : '')}
          onClick={revealed ? conceal : reveal}
          aria-label={revealed ? t('sidebar.hide') : t('sidebar.show')}
          aria-expanded={revealed}
          aria-controls="app-sidebar"
          title={revealed ? t('sidebar.hide') : t('sidebar.show')}
        >
          <ChevronRight size={16} strokeWidth={2} />
        </button>
      )}

      <aside
        id="app-sidebar"
        className={asideClass}
        aria-hidden={autoHide && !revealed}
      >
        <div className="sidebar-aura" aria-hidden="true">
          <span />
          <span />
        </div>
        <div className="sidebar-inner">
          <div className="sidebar-top">
            <button
              className="sidebar-brand"
              onClick={() => navigate('/home')}
              aria-label={t('nav.openOverview')}
            >
              <LogoMark size={22} className="sb-logo" />
              <span>
                <strong>UNDERWORLD</strong>
                <small>NETWORK CONTROL</small>
              </span>
            </button>
            <button
              type="button"
              className="sidebar-pin"
              onClick={() => {
                void setAutoHide(!autoHide).catch(() => void 0)
              }}
              title={autoHide ? t('sidebar.pinHint') : t('sidebar.unpinHint')}
              aria-label={autoHide ? t('sidebar.pin') : t('sidebar.unpin')}
            >
              {autoHide ? <PanelLeftOpen size={15} /> : <PanelLeftClose size={15} />}
            </button>
          </div>

          <button
            className="sidebar-palette"
            onClick={() => window.dispatchEvent(new Event('underworld:palette'))}
            title={t('palette.searchHint')}
          >
            <Search size={14} strokeWidth={1.8} />
            <span>{t('palette.search')}</span>
            <kbd className="sidebar-kbd">Ctrl K</kbd>
          </button>

          <div className="sidebar-section-label">{t('nav.workspace')}</div>
          <nav className="sidebar-nav">{primaryNav.map(renderItem)}</nav>

          <div className="sidebar-section-label sidebar-tools-label">{t('nav.tools')}</div>
          <nav className="sidebar-nav">
            {toolsNav.map((item, index) => renderItem(item, index + 2))}
          </nav>

          <div className="sidebar-spacer" />

          <button
            type="button"
            className={'sidebar-account' + (location.pathname.startsWith('/account') ? ' is-active' : '')}
            onClick={() => navigate('/account')}
            title={t('nav.hintAccount')}
            aria-current={location.pathname.startsWith('/account') ? 'page' : undefined}
          >
            <span className="sidebar-account-avatar">
              <UserRound size={16} strokeWidth={1.8} />
            </span>
            <span className="sidebar-account-copy">
              <strong>{t('nav.account')}</strong>
              <small>{t('nav.hintAccount')}</small>
            </span>
            <ChevronRight className="sidebar-account-arrow" size={14} strokeWidth={1.8} />
          </button>

          <button
            className="sidebar-status sidebar-status-btn"
            onClick={() => navigate('/diagnostics')}
            title={t('nav.openDiagnostics')}
          >
            <span className={'status-dot ' + core.dot} />
            <div>
              <strong>{core.title}</strong>
              <small>{core.note}</small>
            </div>
          </button>

          <button
            className={'sidebar-link sidebar-settings ' + (location.pathname.startsWith('/settings') ? 'is-active' : '')}
            onClick={() => navigate('/settings')}
            title={t('nav.settingsTitle')}
          >
            <span className="sidebar-icon">
              <SettingsIcon size={16} strokeWidth={1.8} />
            </span>
            <span className="sidebar-label">{t('nav.settings')}</span>
            <kbd className="sidebar-kbd">Ctrl 7</kbd>
          </button>
        </div>
      </aside>
    </>
  )
}

export default AppSidebar
