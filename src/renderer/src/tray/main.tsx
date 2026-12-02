import React, { useEffect, useState, type CSSProperties } from 'react'
import { createRoot } from 'react-dom/client'
import { ArrowUpRight, Globe2, MessageCircle, Power, ShieldCheck, X } from 'lucide-react'
import './tray.css'

type Lang = 'ru' | 'en' | 'zh'

interface TrayServiceView {
  id: 'tgws' | 'zapret' | 'warp'
  name: string
  state: CoreStatusState
  active: boolean
  busy: boolean
}

interface TrayThemeView {
  id: AppThemePreset
  label: string
  accent: string
  accent2: string
  surface: string
  gradient?: string
  animated?: boolean
}

interface TrayStateView {
  services: TrayServiceView[]
  activeCount: number
  total: number
  allActive: boolean
  busy: boolean
  theme: TrayThemeView
  themes: TrayThemeView[]
  accent: string
  accent2: string
  reduced: boolean
  language: string
}

interface TrayCopy {
  services: string
  serviceActive: string
  servicesActive: string
  servicesNone: string
  hint: string
  enableAll: string
  stopAll: string
  theme: string
  selectTheme: string
  open: string
  quit: string
  hide: string
  toggle: string
  status: Record<CoreStatusState, string>
}

const COPY: Record<Lang, TrayCopy> = {
  ru: {
    services: 'Сервисы',
    serviceActive: 'сервис активен',
    servicesActive: 'сервиса активны',
    servicesNone: 'сервисов активно',
    hint: 'Изменения применяются сразу',
    enableAll: 'Включить все',
    stopAll: 'Остановить все',
    theme: 'Тема',
    selectTheme: 'Выбрать тему',
    open: 'Открыть Underworld',
    quit: 'Завершить',
    hide: 'Скрыть',
    toggle: 'Переключить',
    status: {
      running: 'работает',
      starting: 'запускается',
      stopping: 'останавливается',
      error: 'ошибка',
      stopped: 'выключен'
    }
  },
  en: {
    services: 'Services',
    serviceActive: 'service active',
    servicesActive: 'services active',
    servicesNone: 'services active',
    hint: 'Changes apply instantly',
    enableAll: 'Enable all',
    stopAll: 'Stop all',
    theme: 'Theme',
    selectTheme: 'Select theme',
    open: 'Open Underworld',
    quit: 'Quit',
    hide: 'Hide',
    toggle: 'Toggle',
    status: {
      running: 'running',
      starting: 'starting',
      stopping: 'stopping',
      error: 'error',
      stopped: 'stopped'
    }
  },
  zh: {
    services: '服务',
    serviceActive: '个服务运行中',
    servicesActive: '个服务运行中',
    servicesNone: '个服务运行中',
    hint: '更改即时生效',
    enableAll: '全部启用',
    stopAll: '全部停止',
    theme: '主题',
    selectTheme: '选择主题',
    open: '打开 Underworld',
    quit: '退出',
    hide: '隐藏',
    toggle: '切换',
    status: {
      running: '运行中',
      starting: '启动中',
      stopping: '停止中',
      error: '错误',
      stopped: '已停止'
    }
  }
}

const languageOf = (language: string): Lang => {
  if (language.startsWith('ru')) return 'ru'
  if (language.startsWith('zh')) return 'zh'
  return 'en'
}

const activeLabel = (count: number, lang: Lang, copy: TrayCopy): string => {
  if (lang === 'zh') return copy.servicesActive
  if (count === 0) return copy.servicesNone
  return count === 1 ? copy.serviceActive : copy.servicesActive
}

const ServiceIcon: React.FC<{ id: TrayServiceView['id'] }> = ({ id }) => {
  if (id === 'tgws') return <MessageCircle size={14} strokeWidth={1.8} />
  if (id === 'zapret') return <ShieldCheck size={14} strokeWidth={1.8} />
  return <Globe2 size={14} strokeWidth={1.8} />
}

const MeshMark: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
    <path d="M32 12 16 46h32Z" stroke="currentColor" strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" />
    <circle cx="32" cy="12" r="4.4" fill="currentColor" />
    <circle cx="16" cy="46" r="4.4" fill="currentColor" />
    <circle cx="48" cy="46" r="4.4" fill="currentColor" />
  </svg>
)

const toneOf = (service: TrayServiceView): 'running' | 'busy' | 'error' | 'idle' => {
  if (service.state === 'error') return 'error'
  if (service.busy) return 'busy'
  if (service.active) return 'running'
  return 'idle'
}

const TrayApp: React.FC = () => {
  const [state, setState] = useState<TrayStateView | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let alive = true
    const apply = (next: TrayStateView): void => {
      if (alive) {
        setState(next)
        setFailed(false)
      }
    }
    const onState = (_event: unknown, next: TrayStateView): void => apply(next)
    window.electron.ipcRenderer.on('tray:state', onState)
    window.electron.ipcRenderer.invoke('tray:getState').then((next) => {
      if (next && typeof next === 'object') apply(next as TrayStateView)
    }).catch(() => {
      if (alive) setFailed(true)
    })
    return () => {
      alive = false
      window.electron.ipcRenderer.removeListener('tray:state', onState)
    }
  }, [])

  if (!state) {
    return (
      <div className="tray-shell">
        <div className="tray-loading" aria-label={failed ? 'Underworld unavailable' : 'Loading Underworld'} />
      </div>
    )
  }

  const lang = languageOf(state.language)
  const copy = COPY[lang]
  const serviceAction = (service: TrayServiceView): void => {
    if (state.busy) return
    window.electron.ipcRenderer.send('tray:action', `toggle-${service.id}`)
  }
  const toggleAll = (): void => {
    if (state.busy) return
    window.electron.ipcRenderer.send('tray:action', state.allActive ? 'stop-all' : 'start-all')
  }
  const chooseTheme = (id: AppThemePreset): void => {
    if (id === state.theme.id) return
    window.electron.ipcRenderer.send('tray:setTheme', id)
  }
  const style = {
    '--accent': state.accent,
    '--accent-2': state.accent2,
    '--surface': state.theme.surface
  } as CSSProperties

  return (
    <div
      className="tray-shell"
      data-motion={state.reduced ? 'reduced' : 'full'}
      data-theme={state.theme.id}
      style={style}
    >
      <div className="tray-card">
        <div className="tray-watermark"><MeshMark /></div>

        <header className="tray-head">
          <div className="tray-mark"><MeshMark /></div>
          <div className="tray-brand">
            <strong>UNDERWORLD</strong>
            <small>NETWORK CONTROL</small>
          </div>
          <button
            type="button"
            className="tray-hide"
            title={copy.hide}
            aria-label={copy.hide}
            onClick={() => window.electron.ipcRenderer.send('tray:hide')}
          >
            <X size={13} strokeWidth={1.8} />
          </button>
        </header>

        <div className="tray-summary">
          <div className="summary-count">
            {state.activeCount}
            <em>/{state.total}</em>
          </div>
          <div className="summary-copy">
            <span>{activeLabel(state.activeCount, lang, copy)}</span>
            <small>{copy.hint}</small>
          </div>
          <button type="button" className="summary-action" onClick={toggleAll} disabled={state.busy}>
            {state.allActive ? copy.stopAll : copy.enableAll}
          </button>
        </div>

        <div className="tray-services" role="group" aria-label={copy.services}>
          {state.services.map((service) => {
            const tone = toneOf(service)
            const statusKey = service.busy ? (service.state === 'stopping' ? 'stopping' : 'starting') : service.state
            const status = copy.status[statusKey]
            return (
              <div className="service-row" data-active={service.active} data-tone={tone} key={service.id}>
                <span className="service-icon"><ServiceIcon id={service.id} /></span>
                <span className="service-copy">
                  <strong>{service.name}</strong>
                  <span className="service-state">
                    <span className="state-dot" aria-hidden="true" />
                    {status}
                  </span>
                </span>
                <button
                  type="button"
                  role="switch"
                  className={'switch' + (service.busy ? ' is-busy' : '')}
                  aria-checked={service.active}
                  aria-label={`${copy.toggle} ${service.name}`}
                  aria-busy={service.busy}
                  disabled={state.busy}
                  onClick={() => serviceAction(service)}
                >
                  <span />
                </button>
              </div>
            )
          })}
        </div>

        <section className="tray-theme" aria-labelledby="tray-theme-title">
          <div className="theme-head">
            <span id="tray-theme-title">{copy.theme}</span>
            <span className="theme-current">{state.theme.label}</span>
          </div>
          <div className="theme-grid">
            {state.themes.map((theme) => (
              <button
                type="button"
                className="theme-chip"
                key={theme.id}
                aria-pressed={theme.id === state.theme.id}
                aria-label={`${copy.selectTheme}: ${theme.label}`}
                title={theme.label}
                onClick={() => chooseTheme(theme.id)}
              >
                <i
                  style={{
                    background:
                      theme.gradient ??
                      `linear-gradient(135deg, ${theme.accent} 0%, ${theme.accent2 || theme.accent} 100%)`
                  }}
                />
                <span>{theme.label}</span>
              </button>
            ))}
          </div>
        </section>

        <footer className="tray-foot">
          <button
            type="button"
            className="tray-open"
            onClick={() => window.electron.ipcRenderer.send('tray:action', 'show')}
          >
            {copy.open}
            <ArrowUpRight size={14} strokeWidth={2} />
          </button>
          <button
            type="button"
            className="tray-quit"
            title={copy.quit}
            aria-label={copy.quit}
            onClick={() => window.electron.ipcRenderer.send('tray:action', 'quit')}
          >
            <Power size={14} strokeWidth={1.8} />
          </button>
        </footer>
      </div>
    </div>
  )
}

createRoot(document.getElementById('root')!).render(<TrayApp />)
