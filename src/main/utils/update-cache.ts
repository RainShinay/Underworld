import { existsSync, readFileSync, unlinkSync, writeFileSync } from 'fs'
import path from 'path'
import { dataDir } from './dirs'

export interface PersistedUpdateCache<T> {
  at: number
  data: T
}

function cachePath(name: string): string {
  return path.join(dataDir(), `update-cache-${name}.json`)
}

export function loadUpdateCache<T>(name: string): PersistedUpdateCache<T> | null {
  try {
    const p = cachePath(name)
    if (!existsSync(p)) return null
    const raw = readFileSync(p, 'utf8')
    const parsed = JSON.parse(raw) as PersistedUpdateCache<T>
    if (typeof parsed?.at !== 'number' || !parsed?.data) return null
    return parsed
  } catch {
    return null
  }
}

/** Сбрасывает кэш проверки обновлений: после установки он гарантированно устарел. */
export function clearUpdateCache(name: string): void {
  try {
    const p = cachePath(name)
    if (existsSync(p)) unlinkSync(p)
  } catch (e) {
    console.warn(`[update-cache:${name}] clear failed:`, e)
  }
}

export function saveUpdateCache<T>(name: string, data: T): void {
  try {
    const payload: PersistedUpdateCache<T> = { at: Date.now(), data }
    writeFileSync(cachePath(name), JSON.stringify(payload), 'utf8')
  } catch (e) {
    console.warn(`[update-cache:${name}] write failed:`, e)
  }
}