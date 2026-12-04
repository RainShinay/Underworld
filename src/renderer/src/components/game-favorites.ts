/**
 * Избранные игры: чистая логика без DOM, чтобы ограничения и сохранение
 * проверялись тестами. Данные остаются только на устройстве и не уходят на
 * сервер; список ограничен, а идентификаторы валидируются по формату каталога.
 */
export const GAME_FAVORITES_KEY = 'underworld.games.favorites.v1'
export const MAX_GAME_FAVORITES = 100

const GAME_ID = /^[A-Za-z0-9_-]{1,64}$/

export interface FavoritesStore {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

/** Разбирает сохранённый JSON, не доверяя его форме и размеру. */
export function parseFavorites(raw: string | null): string[] {
  if (!raw) return []
  try {
    return normalizeFavorites(JSON.parse(raw))
  } catch {
    return []
  }
}

/** Оставляет только валидные id без повторов, в исходном порядке, не больше лимита. */
export function normalizeFavorites(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  const seen = new Set<string>()
  const result: string[] = []
  for (const item of value) {
    if (typeof item !== 'string' || !GAME_ID.test(item) || seen.has(item)) continue
    seen.add(item)
    result.push(item)
    if (result.length >= MAX_GAME_FAVORITES) break
  }
  return result
}

/** Чтение из localStorage: исключение хранилища не ломает каталог. */
export function readFavorites(store: FavoritesStore): string[] {
  try {
    return parseFavorites(store.getItem(GAME_FAVORITES_KEY))
  } catch {
    return []
  }
}

/** Запись нормализованного списка; false — хранилище недоступно, состояние в памяти живо. */
export function writeFavorites(store: FavoritesStore, ids: string[]): boolean {
  try {
    store.setItem(GAME_FAVORITES_KEY, JSON.stringify(normalizeFavorites(ids)))
    return true
  } catch {
    return false
  }
}

/** Добавляет игру в начало или убирает её; новые элементы ограничены лимитом. */
export function toggleFavoriteId(ids: string[], gameId: string): string[] {
  const current = normalizeFavorites(ids)
  if (!GAME_ID.test(gameId)) return current
  if (current.includes(gameId)) return current.filter((id) => id !== gameId)
  return [gameId, ...current].slice(0, MAX_GAME_FAVORITES)
}
