/**
 * Прогон избранных игр.
 *
 * Сначала бесплатный замер с этого компьютера, потом замер через узел. Если
 * узел закрыт (нет Pro или нет сессии), прогон не обрывается: узел просто
 * выключается, а остальные игры всё равно меряются локально. Поэтому цикл
 * нельзя прерывать на первой же ошибке доступа — это и было ошибкой 1.3.3.
 */
export interface FavoritesBenchmarkRow<G, L, R> {
  game: G
  local?: L
  result?: R
  error?: string
}

export type FavoritesBenchmarkGate = '' | 'pro' | 'login'

export interface FavoritesBenchmarkOptions<G, L, R> {
  measureLocal: (game: G) => Promise<L>
  measureNode: (game: G) => Promise<R>
  /** 'pro' или 'login', если узел закрыт; пустая строка — обычная ошибка. */
  gateCode: (error: unknown) => FavoritesBenchmarkGate
  /** Промежуточный результат после каждой игры, чтобы список наполнялся. */
  onRow?: (rows: FavoritesBenchmarkRow<G, L, R>[]) => void
}

export interface FavoritesBenchmarkResult<G, L, R> {
  rows: FavoritesBenchmarkRow<G, L, R>[]
  gate: FavoritesBenchmarkGate
}

export async function runFavoritesBenchmark<G, L, R>(
  games: G[],
  options: FavoritesBenchmarkOptions<G, L, R>
): Promise<FavoritesBenchmarkResult<G, L, R>> {
  const rows: FavoritesBenchmarkRow<G, L, R>[] = []
  let gate: FavoritesBenchmarkGate = ''
  let nodeBlocked = false

  for (const game of games) {
    const row: FavoritesBenchmarkRow<G, L, R> = { game }
    try {
      row.local = await options.measureLocal(game)
    } catch {
      // Локальный замер не обязателен: строку может закрыть узел.
    }
    if (!nodeBlocked) {
      try {
        row.result = await options.measureNode(game)
      } catch (error) {
        const code = options.gateCode(error)
        if (code) {
          gate = code
          nodeBlocked = true
        } else {
          row.error = error instanceof Error ? error.message : String(error)
        }
      }
    }
    rows.push(row)
    options.onRow?.([...rows])
  }

  return { rows, gate }
}
