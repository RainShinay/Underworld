import React, { useEffect, useMemo, useState } from 'react'
import { Gauge, Globe2, Loader2, Lock, Radar, RefreshCw, Route, Search, Star, Timer, X } from 'lucide-react'
import { useT } from '@renderer/i18n'
import { gamesCatalog, gamesPing, gamesPingLocal } from '@renderer/utils/ipc'
import { compareRouteLatency } from '../../../shared/route-compare'
import { gameProbeFallback } from '../../../shared/game-probes'
import {
  readFavorites,
  toggleFavoriteId,
  writeFavorites,
  type FavoritesStore
} from './game-favorites'

const MAX_BENCHMARK = 5

interface BenchmarkEntry {
  game: CloudGame
  /** Замер с этого компьютера: бесплатный и не зависит от сервера. */
  local?: LocalGamePing
  result?: CloudGamePing
  error?: string
}

function favoritesStore(): FavoritesStore | null {
  try {
    return localStorage
  } catch {
    return null
  }
}

/**
 * Игровые маршруты.
 *
 * Каталог игр публичный. Замер RTT идёт через сервер и закрыт Pro на стороне
 * API: интерфейс лишь показывает результат, но не решает, положен ли доступ.
 * Избранное хранится только на этом устройстве. Выбор маршрутов пока не
 * реализован, поэтому статусы «planned» честно подписаны как планы, а не
 * выдаются за работающее ускорение.
 */
export function GameRoutes({
  onOpenSubscriptions,
  onOpenAccount
}: {
  onOpenSubscriptions: () => void
  onOpenAccount: () => void
}): React.ReactElement {
  const t = useT()
  const [catalog, setCatalog] = useState<CloudGameCatalog | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [selectedId, setSelectedId] = useState('')
  const [ping, setPing] = useState<CloudGamePing | null>(null)
  const [pingBusy, setPingBusy] = useState(false)
  const [pingError, setPingError] = useState('')
  const [pingGate, setPingGate] = useState<'login' | 'pro' | ''>('')
  const [localPing, setLocalPing] = useState<LocalGamePing | null>(null)
  const [localBusy, setLocalBusy] = useState(false)
  const [localError, setLocalError] = useState('')

  const [query, setQuery] = useState('')
  const [genre, setGenre] = useState<'all' | 'favorites' | string>('all')
  const [favorites, setFavorites] = useState<string[]>(() => {
    const store = favoritesStore()
    return store ? readFavorites(store) : []
  })
  const [benchmark, setBenchmark] = useState<BenchmarkEntry[]>([])
  const [benchmarkBusy, setBenchmarkBusy] = useState(false)
  const [benchmarkGate, setBenchmarkGate] = useState<'login' | 'pro' | ''>('')

  const genres = useMemo(() => {
    const unique = new Set((catalog?.games ?? []).map((game) => game.genre).filter(Boolean))
    return [...unique].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }))
  }, [catalog])

  const normalizedQuery = query.trim().toLocaleLowerCase()

  const visibleGames = useMemo(() => {
    let games = catalog?.games ?? []
    if (genre === 'favorites') games = games.filter((game) => favorites.includes(game.id))
    else if (genre !== 'all') games = games.filter((game) => game.genre === genre)
    if (normalizedQuery) {
      games = games.filter((game) =>
        (game.name + ' ' + game.genre).toLocaleLowerCase().includes(normalizedQuery)
      )
    }
    return games
  }, [catalog, genre, favorites, normalizedQuery])

  const selected = useMemo<CloudGame | null>(
    () => visibleGames.find((game) => game.id === selectedId) ?? visibleGames[0] ?? null,
    [visibleGames, selectedId]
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
      .catch((error: unknown) => {
        if (alive) setLoadError(error instanceof Error ? error.message : String(error))
      })
      .finally(() => {
        if (alive) setLoading(false)
      })
    return () => {
      alive = false
    }
  }, [])

  // При смене фильтра выбранная карточка не должна исчезать из вида.
  useEffect(() => {
    if (!visibleGames.length) return
    if (visibleGames.some((game) => game.id === selectedId)) return
    setSelectedId(visibleGames[0].id)
    setPing(null)
    setPingError('')
    setPingGate('')
    setLocalPing(null)
    setLocalError('')
  }, [selectedId, visibleGames])

  const choose = (game: CloudGame): void => {
    setSelectedId(game.id)
    setPing(null)
    setPingError('')
    setPingGate('')
  }

  const toggleFavorite = (gameId: string): void => {
    setFavorites((current) => {
      const next = toggleFavoriteId(current, gameId)
      const store = favoritesStore()
      if (store) writeFavorites(store, next)
      return next
    })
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

  /** Бесплатный замер с этого компьютера: сервер и Pro не участвуют. */
  const measureLocal = async (): Promise<void> => {
    if (!selected || localBusy) return
    const probe = selected.probe ?? gameProbeFallback(selected.id)
    if (!probe) {
      setLocalError(t('games.probeMissing'))
      setLocalPing(null)
      return
    }
    setLocalBusy(true)
    setLocalError('')
    try {
      setLocalPing(await gamesPingLocal(probe.host, probe.port))
    } catch (error) {
      setLocalError(error instanceof Error ? error.message : String(error))
      setLocalPing(null)
    } finally {
      setLocalBusy(false)
    }
  }
  // Сравнение избранных: до пяти запросов за прогон. Сервер сам проверяет Pro,
  // поэтому при PRO_REQUIRED прогон останавливается, а не подделывает результат.
  const runBenchmark = async (): Promise<void> => {
    if (benchmarkBusy || !catalog) return
    const targets = catalog.games.filter((game) => favorites.includes(game.id)).slice(0, MAX_BENCHMARK)
    if (!targets.length) return
    setBenchmarkBusy(true)
    setBenchmarkGate('')
    setBenchmark([])
    const entries: BenchmarkEntry[] = []
    for (const game of targets) {
      const entry: BenchmarkEntry = { game }
      const probe = game.probe ?? gameProbeFallback(game.id)
      if (probe) {
        try {
          entry.local = await gamesPingLocal(probe.host, probe.port)
        } catch {
          // Локальный замер не обязателен: без него строка всё равно покажет узел.
        }
      }
      try {
        entry.result = await gamesPing(game.id)
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        if (message === 'PRO_REQUIRED' || message === 'AUTH_REQUIRED') {
          // Узел закрыт, но бесплатный замер уже сделан — его и оставляем.
          entries.push(entry)
          setBenchmarkGate(message === 'PRO_REQUIRED' ? 'pro' : 'login')
          break
        }
        entry.error = message
      }
      entries.push(entry)
      setBenchmark([...entries])
    }
    setBenchmark(entries)
    setBenchmarkBusy(false)
  }

  const resetFilters = (): void => {
    setQuery('')
    setGenre('all')
  }

  const routeCompare = compareRouteLatency(
    localPing?.reachable ? localPing.latencyMs : null,
    ping?.reachable ? ping.latencyMs : null
  )
  const gateText = pingGate === 'pro' ? t('games.proRequired') : pingGate === 'login' ? t('games.loginRequired') : ''
  const benchmarkGateText =
    benchmarkGate === 'pro' ? t('games.proRequired') : benchmarkGate === 'login' ? t('games.loginRequired') : ''
  const emptyText =
    genre === 'favorites' && favorites.length === 0 ? t('games.noFavorites') : t('games.noMatches')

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
          <button type="button" className="btn-ghost game-retry" onClick={load}>
            {t('games.reload')}
          </button>
        </div>
      )}

      {loading && !catalog && (
        <div className="game-loading">
          <Loader2 size={16} className="animate-spin" />
          <span>{t('games.loading')}</span>
        </div>
      )}

      {catalog && catalog.games.length === 0 && !loading && (
        <p className="game-empty">{t('games.catalogEmpty')}</p>
      )}

      {catalog && catalog.games.length > 0 && (
        <>
          <div className="game-toolbar">
            <label className="game-search">
              <Search size={14} />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={t('games.search')}
                aria-label={t('games.search')}
                spellCheck={false}
              />
              {query && (
                <button
                  type="button"
                  className="game-search-clear"
                  onClick={() => setQuery('')}
                  aria-label={t('games.clearSearch')}
                  title={t('games.clearSearch')}
                >
                  <X size={13} />
                </button>
              )}
            </label>
            <div className="game-filter-row" role="group" aria-label={t('games.filters')}>
              <button
                type="button"
                className={'game-filter' + (genre === 'all' ? ' is-active' : '')}
                onClick={() => setGenre('all')}
                aria-pressed={genre === 'all'}
              >
                {t('games.filterAll')}
              </button>
              <button
                type="button"
                className={'game-filter' + (genre === 'favorites' ? ' is-active' : '')}
                onClick={() => setGenre('favorites')}
                aria-pressed={genre === 'favorites'}
                title={t('games.favoritesLocal')}
              >
                <Star size={11} />
                {t('games.filterFavorites')}
                <em>{favorites.length}</em>
              </button>
              {genres.map((item) => (
                <button
                  key={item}
                  type="button"
                  className={'game-filter' + (genre === item ? ' is-active' : '')}
                  onClick={() => setGenre(item)}
                  aria-pressed={genre === item}
                >
                  {item}
                </button>
              ))}
            </div>
            <span className="game-count">{t('games.found', { n: visibleGames.length })}</span>
          </div>

          {favorites.length > 0 && (
            <div className="game-benchmark-bar">
              <button
                type="button"
                className="btn-primary game-benchmark-btn"
                onClick={() => void runBenchmark()}
                disabled={benchmarkBusy}
              >
                {benchmarkBusy ? <Loader2 size={14} className="animate-spin" /> : <Gauge size={14} />}
                {benchmarkBusy ? t('games.benchmarking') : t('games.benchmark')}
                <span className="pro-inline">PRO</span>
              </button>
              <span className="game-benchmark-hint">
                {favorites.length > MAX_BENCHMARK
                  ? t('games.benchmarkLimit', { n: MAX_BENCHMARK })
                  : t('games.benchmarkHint', { n: MAX_BENCHMARK })}
              </span>
            </div>
          )}

          {(benchmark.length > 0 || benchmarkGate) && (
            <div className="game-benchmark">
              <div className="game-benchmark-head">
                <Gauge size={14} />
                <b>{t('games.benchmarkTitle')}</b>
                <span>{t('games.benchmarkHint', { n: MAX_BENCHMARK })}</span>
              </div>
              <div className="game-benchmark-list">
                {benchmark.map((entry) => (
                  <div
                    key={entry.game.id}
                    className={'game-benchmark-row' + (entry.error ? ' is-down' : '')}
                    style={{ ['--game-accent']: entry.game.accent } as React.CSSProperties}
                  >
                    <span className="game-benchmark-name">
                      <i />
                      <b>{entry.game.name}</b>
                    </span>
                    {entry.local || entry.result ? (
                      <>
                        <span className="game-benchmark-stat">
                          <small>{t('games.localLatency')}</small>
                          <b>
                            {entry.local?.reachable && entry.local.latencyMs != null
                              ? entry.local.latencyMs + ' ms'
                              : '—'}
                          </b>
                        </span>
                        <span className="game-benchmark-stat">
                          <small>{t('games.viaNode')}</small>
                          <b>
                            {entry.result?.reachable && entry.result.latencyMs != null
                              ? entry.result.latencyMs + ' ms'
                              : '—'}
                          </b>
                        </span>
                        <span className="game-benchmark-target font-mono" title={entry.result?.target}>
                          {entry.result?.target ?? (entry.local ? entry.local.host + ':' + entry.local.port : '')}
                        </span>
                      </>
                    ) : (
                      <span className="game-benchmark-error">{entry.error}</span>
                    )}
                  </div>
                ))}
              </div>
              {benchmarkGateText && (
                <div className="game-gate">
                  <Lock size={15} />
                  <span>{benchmarkGateText}</span>
                  <button
                    type="button"
                    className="btn-ghost game-gate-btn"
                    onClick={benchmarkGate === 'login' ? onOpenAccount : onOpenSubscriptions}
                  >
                    {benchmarkGate === 'login' ? t('games.loginAction') : t('games.proBadge')}
                  </button>
                </div>
              )}
            </div>
          )}

          <div className="game-layout">
            <div className="game-grid" role="list">
              {visibleGames.map((game) => {
                const favorite = favorites.includes(game.id)
                return (
                  <div key={game.id} className="game-card-wrap">
                    <button
                      type="button"
                      role="listitem"
                      className={'game-card' + (selected?.id === game.id ? ' is-selected' : '')}
                      onClick={() => choose(game)}
                      aria-pressed={selected?.id === game.id}
                      style={{ ['--game-accent']: game.accent } as React.CSSProperties}
                    >
                      <span className="game-card-icon">
                        <Radar size={16} />
                      </span>
                      <span className="game-card-copy">
                        <b>{game.name}</b>
                        <small>{game.genre}</small>
                      </span>
                    </button>
                    <button
                      type="button"
                      className={'game-fav' + (favorite ? ' is-active' : '')}
                      onClick={() => toggleFavorite(game.id)}
                      aria-label={t(favorite ? 'games.unfavorite' : 'games.favorite', { name: game.name })}
                      aria-pressed={favorite}
                      title={t(favorite ? 'games.unfavorite' : 'games.favorite', { name: game.name })}
                    >
                      <Star size={14} fill={favorite ? 'currentColor' : 'none'} />
                    </button>
                  </div>
                )
              })}
              {visibleGames.length === 0 && (
                <div className="game-empty game-filter-empty">
                  <span>{emptyText}</span>
                  <button type="button" className="btn-ghost" onClick={resetFilters}>
                    {t('games.resetFilters')}
                  </button>
                </div>
              )}
            </div>

            <div className="game-detail">
              {selected ? (
                <>
                  <div className="game-detail-head">
                    <span
                      className="game-detail-icon"
                      style={{ color: selected.accent, background: selected.accent + '1a' }}
                    >
                      <Radar size={18} />
                    </span>
                    <div>
                      <strong>{selected.name}</strong>
                      <small>{t('games.selectHint')}</small>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn-primary game-measure"
                    onClick={() => void measure()}
                    disabled={pingBusy}
                  >
                    {pingBusy ? <Loader2 size={15} className="animate-spin" /> : <Gauge size={15} />}
                    {pingBusy ? t('games.pinging') : t('games.ping')}
                  </button>
                  <p className="game-measure-hint">{t('games.pingFreeHint')}</p>
                  <div className="game-measure-row">
                    <button
                      type="button"
                      className="btn-ghost game-measure-local"
                      onClick={() => void measureLocal()}
                      disabled={localBusy}
                    >
                      {localBusy ? <Loader2 size={15} className="animate-spin" /> : <Radar size={15} />}
                      {localBusy ? t('games.pingLocalBusy') : t('games.pingLocal')}
                    </button>
                    <p className="game-measure-hint">{t('games.pingLocalHint')}</p>
                  </div>

                  {localError && <p className="game-error-line">{localError}</p>}

                  {(localPing || ping) && (localPing?.reachable || ping?.reachable) && (
                    <div className="game-compare">
                      <div className="game-compare-cell">
                        <small>{t('games.localLatency')}</small>
                        <b>{localPing?.reachable && localPing.latencyMs != null ? localPing.latencyMs + ' ms' : '—'}</b>
                      </div>
                      <div className="game-compare-cell">
                        <small>{t('games.viaNode')}</small>
                        <b>{ping?.reachable && ping.latencyMs != null ? ping.latencyMs + ' ms' : '—'}</b>
                      </div>
                      <p className="game-compare-note">
                        {routeCompare.winner === 'node'
                          ? t('games.compareNode', { ms: routeCompare.deltaMs ?? 0 })
                          : routeCompare.winner === 'local'
                            ? t('games.compareLocal', { ms: routeCompare.deltaMs ?? 0 })
                            : routeCompare.winner === 'equal'
                              ? t('games.compareEqual')
                              : ''}
                      </p>
                    </div>
                  )}

                  {localPing && !localPing.reachable && !localError && (
                    <p className="game-error-line">{t('games.localUnreachable')}</p>
                  )}

                  {gateText && (
                    <div className="game-gate">
                      <Lock size={15} />
                      <span>{gateText}</span>
                      <button
                        type="button"
                        className="btn-ghost game-gate-btn"
                        onClick={pingGate === 'login' ? onOpenAccount : onOpenSubscriptions}
                      >
                        {pingGate === 'login' ? t('games.loginAction') : t('games.proBadge')}
                      </button>
                    </div>
                  )}

                  {pingError && <p className="game-error-line">{t('games.error', { error: pingError })}</p>}

                  {ping && (
                    <div className={ping.reachable ? 'game-ping' : 'game-ping is-down'}>
                      <div className="game-ping-main">
                        <span className="game-ping-icon">
                          {ping.reachable ? <Timer size={18} /> : <Globe2 size={18} />}
                        </span>
                        <div>
                          <small>{ping.reachable ? t('games.latency') : t('games.unreachable')}</small>
                          <b>{ping.reachable && ping.latencyMs != null ? ping.latencyMs + ' ms' : '—'}</b>
                        </div>
                      </div>
                      <div className="game-ping-facts">
                        <span>{t('games.jitter')}</span>
                        <b>{ping.jitterMs != null ? ping.jitterMs + ' ms' : '—'}</b>
                        <span>{t('games.target')}</span>
                        <b className="font-mono">{ping.target}</b>
                        <span>{t('games.samples')}</span>
                        <b className="font-mono">
                          {ping.samples.map((value) => (value == null ? '—' : value + ' ms')).join(' · ')}
                        </b>
                        <span>RTT</span>
                        <b>{new Date(ping.measuredAt).toLocaleTimeString()}</b>
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <div className="game-detail-empty">
                  <Search size={18} />
                  <span>{emptyText}</span>
                  <button type="button" className="btn-ghost" onClick={resetFilters}>
                    {t('games.resetFilters')}
                  </button>
                </div>
              )}

              {catalog.routes.length > 0 && (
                <div className="game-routes-list">
                  <div className="game-routes-title">
                    <Route size={13} />
                    <b>{t('games.routes')}</b>
                    <span>{t('games.routesHint')}</span>
                  </div>
                  <div className="game-route-pills">
                    {catalog.routes.map((route) => (
                      <span
                        key={route.id}
                        className={'game-route-pill ' + (route.status === 'planned' ? 'is-planned' : 'is-active')}
                        title={route.note || undefined}
                      >
                        {route.label}
                        <em>{route.status === 'planned' ? t('games.routesPlanned') : route.status}</em>
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <p className="game-footnote">
                <Lock size={12} />
                {t('games.note')}
              </p>
            </div>
          </div>
        </>
      )}
    </section>
  )
}
