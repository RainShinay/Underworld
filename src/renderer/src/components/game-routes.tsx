import React, { useEffect, useMemo, useState } from 'react'
import { ArrowRight, Gauge, Globe2, Loader2, Lock, Radar, RefreshCw, Route, Timer } from 'lucide-react'
import { useT } from '@renderer/i18n'
import { gamesCatalog, gamesPing } from '@renderer/utils/ipc'

/**
 * Игровые маршруты.
 *
 * Каталог игр публичный. Замер RTT идёт через сервер и закрыт Pro на стороне
 * API: интерфейс лишь показывает результат, но не решает, положен ли доступ.
 * Выбор маршрутов пока не реализован, поэтому статусы «planned» честно
 * подписаны как планы, а не выдаются за работающее ускорение.
 */
export function GameRoutes({ onOpenSubscriptions, onOpenAccount }: { onOpenSubscriptions: () => void; onOpenAccount: () => void }): React.ReactElement {
 const t = useT()
 const [catalog, setCatalog] = useState<CloudGameCatalog | null>(null)
 const [loading, setLoading] = useState(true)
 const [loadError, setLoadError] = useState('')
 const [selectedId, setSelectedId] = useState('')
 const [ping, setPing] = useState<CloudGamePing | null>(null)
 const [pingBusy, setPingBusy] = useState(false)
 const [pingError, setPingError] = useState('')
 const [pingGate, setPingGate] = useState<'login' | 'pro' | ''>('')

 const selected = useMemo<CloudGame | null>(
 () => catalog?.games.find((game) => game.id === selectedId) ?? catalog?.games[0] ?? null,
 [catalog, selectedId]
 )

 const load = (): void => {
 setLoading(true)
 setLoadError('')
 gamesCatalog()
 .then((data) => {
 setCatalog(data)
 setSelectedId((current) => current || data.games[0]?.id || '')
 })
 .catch((error: unknown) => setLoadError(error instanceof Error ? error.message : String(error)))
 .finally(() => setLoading(false))
 }

 useEffect(() => {
 let alive = true
 setLoading(true)
 gamesCatalog()
 .then((data) => {
 if (!alive) return
 setCatalog(data)
 setSelectedId((current) => current || data.games[0]?.id || '')
 })
 .catch((error: unknown) => { if (alive) setLoadError(error instanceof Error ? error.message : String(error)) })
 .finally(() => { if (alive) setLoading(false) })
 return () => { alive = false }
 }, [])

 const choose = (game: CloudGame): void => {
 setSelectedId(game.id)
 setPing(null)
 setPingError('')
 setPingGate('')
 }

 const measure = async (): Promise<void> => {
 if (!selected || pingBusy) return
 setPingBusy(true)
 setPingError('')
 setPingGate('')
 try {
 setPing(await gamesPing(selected.id))
 } catch (error) {
 const message = error instanceof Error ? error.message : String(error)
 if (message === 'PRO_REQUIRED') setPingGate('pro')
 else if (message === 'AUTH_REQUIRED') setPingGate('login')
 else setPingError(message)
 setPing(null)
 } finally {
 setPingBusy(false)
 }
 }

 const gateText = pingGate === 'pro' ? t('games.proRequired') : pingGate === 'login' ? t('games.loginRequired') : ''

 return (
 <section className="uw-panel p-5 game-routes">
 <div className="uw-panel-title game-routes-head">
 <Route size={14} />
 <strong>{t('games.title')}</strong>
 <span className="game-badge-free">{t('games.freeBadge')}</span>
 <span className="game-badge-pro">{t('games.proBadge')}</span>
 <span className="net-tools-sub">{t('games.subtitle')}</span>
 <button type="button" className="game-refresh" onClick={load} disabled={loading} title={t('games.reload')}>
 <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
 </button>
 </div>

 {loadError && (
 <div className="game-error">
 <span>{t('games.error', { error: loadError })}</span>
 <button type="button" className="btn-ghost game-retry" onClick={load}>{t('games.reload')}</button>
 </div>
 )}

 {loading && !catalog && (
 <div className="game-loading"><Loader2 size={16} className="animate-spin" /><span>{t('games.loading')}</span></div>
 )}

 {catalog && catalog.games.length === 0 && !loading && (
 <p className="game-empty">{t('games.catalogEmpty')}</p>
 )}

 {catalog && catalog.games.length > 0 && (
 <div className="game-layout">
 <div className="game-grid">
 {catalog.games.map((game) => (
 <button
 key={game.id}
 type="button"
 role="listitem"
 className={'game-card' + (selected?.id === game.id ? ' is-selected' : '')}
 onClick={() => choose(game)}
 aria-pressed={selected?.id === game.id}
 style={{ ['--game-accent']: game.accent } as React.CSSProperties}
 >
 <span className="game-card-icon"><Radar size={16} /></span>
 <span className="game-card-copy"><b>{game.name}</b><small>{game.genre}</small></span>
 <ArrowRight size={14} className="game-card-arrow" />
 </button>
 ))}
 </div>

 <div className="game-detail">
 {selected && (
 <>
 <div className="game-detail-head">
 <span className="game-detail-icon" style={{ color: selected.accent, background: selected.accent + '1a' }}><Radar size={18} /></span>
 <div><strong>{selected.name}</strong><small>{t('games.selectHint')}</small></div>
 </div>
 <button type="button" className="btn-primary game-measure" onClick={() => void measure()} disabled={pingBusy}>
 {pingBusy ? <Loader2 size={15} className="animate-spin" /> : <Gauge size={15} />}
 {pingBusy ? t('games.pinging') : t('games.ping')}
 </button>
 <p className="game-measure-hint">{t('games.pingFreeHint')}</p>

 {gateText && (
 <div className="game-gate">
 <Lock size={15} />
 <span>{gateText}</span>
 <button type="button" className="btn-ghost game-gate-btn" onClick={pingGate === 'login' ? onOpenAccount : onOpenSubscriptions}>
  {pingGate === 'login' ? t('games.loginAction') : t('games.proBadge')}
  </button>
 </div>
 )}

 {pingError && <p className="game-error-line">{t('games.error', { error: pingError })}</p>}

 {ping && (
 <div className={ping.reachable ? 'game-ping' : 'game-ping is-down'}>
 <div className="game-ping-main">
 <span className="game-ping-icon">{ping.reachable ? <Timer size={18} /> : <Globe2 size={18} />}</span>
 <div>
 <small>{ping.reachable ? t('games.latency') : t('games.unreachable')}</small>
 <b>{ping.reachable && ping.latencyMs != null ? ping.latencyMs + ' ms' : '—'}</b>
 </div>
 </div>
 <div className="game-ping-facts">
 <span>{t('games.jitter')}</span><b>{ping.jitterMs != null ? ping.jitterMs + ' ms' : '—'}</b>
 <span>{t('games.target')}</span><b className="font-mono">{ping.target}</b>
 <span>{t('games.samples')}</span><b className="font-mono">{ping.samples.map((value) => value == null ? '—' : value + ' ms').join(' · ')}</b>
 <span>RTT</span><b>{new Date(ping.measuredAt).toLocaleTimeString()}</b>
 </div>
 </div>
 )}
 </>
 )}

 {catalog.routes.length > 0 && (
 <div className="game-routes-list">
 <div className="game-routes-title"><Route size={13} /><b>{t('games.routes')}</b><span>{t('games.routesHint')}</span></div>
 <div className="game-route-pills">
 {catalog.routes.map((route) => (
 <span key={route.id} className={'game-route-pill ' + (route.status === 'planned' ? 'is-planned' : 'is-active')} title={route.note || undefined}>
 {route.label}
 <em>{route.status === 'planned' ? t('games.routesPlanned') : route.status}</em>
 </span>
 ))}
 </div>
 </div>
 )}

 <p className="game-footnote"><Lock size={12} />{t('games.note')}</p>
 </div>
 </div>
 )}
 </section>
 )
}
