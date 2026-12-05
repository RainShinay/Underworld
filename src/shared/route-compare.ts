/**
 * Сравнение маршрутов: замер с этого ПК и замер через узел Underworld.
 * Отдельный модуль без Node API — им пользуются и main, и интерфейс.
 */
export interface RouteComparison {
  winner: 'local' | 'node' | 'equal' | 'unknown'
  deltaMs: number | null
}

export function compareRouteLatency(local: number | null, viaNode: number | null): RouteComparison {
  if (typeof local !== 'number' || typeof viaNode !== 'number') return { winner: 'unknown', deltaMs: null }
  if (!Number.isFinite(local) || !Number.isFinite(viaNode)) return { winner: 'unknown', deltaMs: null }
  const delta = Math.round(viaNode - local)
  if (Math.abs(delta) < 3) return { winner: 'equal', deltaMs: delta }
  return { winner: delta < 0 ? 'node' : 'local', deltaMs: Math.abs(delta) }
}
