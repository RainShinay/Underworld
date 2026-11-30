import { existsSync, mkdirSync, writeFileSync, unlinkSync, renameSync } from 'fs'
import path from 'path'
import { tgwsRuntimeDir } from '../utils/dirs'
import { getAppConfig, patchAppConfig } from '../config'
import { clearUpdateCache, loadUpdateCache, saveUpdateCache } from '../utils/update-cache'
import { stopTgws, getTgwsStatus } from './tgws'

const REPO = 'Flowseal/tg-ws-proxy'
const RELEASES_LATEST_URL = `https://api.github.com/repos/${REPO}/releases/latest`
const REQUEST_HEADERS: Record<string, string> = {
  'User-Agent': 'Underworld-Updater',
  Accept: 'application/vnd.github+json'
}

export interface TgwsUpdateInfo {
  installed?: string
  latest?: string
  hasUpdate: boolean
  assetName?: string
  assetUrl?: string
  assetSize?: number
  releaseUrl?: string
  publishedAt?: string
  dismissed?: boolean
  /** Ошибка проверки (сеть, лимит GitHub API) — UI не должен выдавать её за «актуальную версию». */
  error?: string
}

function compareVersion(a: string, b: string): number {
  const norm = (v: string): (number | string)[] =>
    v
      .replace(/^v/i, '')
      .split(/[.\-+]/)
      .map((p) => (/^\d+$/.test(p) ? parseInt(p, 10) : p))
  const aa = norm(a)
  const bb = norm(b)
  const len = Math.max(aa.length, bb.length)
  for (let i = 0; i < len; i++) {
    const av = aa[i] ?? 0
    const bv = bb[i] ?? 0
    if (typeof av === 'number' && typeof bv === 'number') {
      if (av > bv) return 1
      if (av < bv) return -1
    } else {
      const as = String(av)
      const bs = String(bv)
      if (as > bs) return 1
      if (as < bs) return -1
    }
  }
  return 0
}

interface GhAsset {
  name: string
  browser_download_url: string
  size: number
}
interface GhRelease {
  tag_name?: string
  html_url?: string
  published_at?: string
  assets?: GhAsset[]
}

let cache: { at: number; data: TgwsUpdateInfo } | null = null
let cacheHydrated = false
const CACHE_TTL_MS = 12 * 60 * 60 * 1000
const CACHE_NAME = 'tgws'

function hydrateCacheFromDisk(): void {
  if (cacheHydrated) return
  cacheHydrated = true
  const persisted = loadUpdateCache<TgwsUpdateInfo>(CACHE_NAME)
  if (persisted) cache = persisted
}

export async function checkTgwsUpdate(force = false): Promise<TgwsUpdateInfo> {
  hydrateCacheFromDisk()
  if (!force && cache && Date.now() - cache.at < CACHE_TTL_MS) {
    return cache.data
  }

  try {
    const res = await fetch(RELEASES_LATEST_URL, { headers: REQUEST_HEADERS })
    if (!res.ok) throw new Error(`GitHub API ${res.status}`)
    const release = (await res.json()) as GhRelease

    const tag = release.tag_name || ''
    const cfg = await getAppConfig()
    const installed = cfg.tgws?.installedVersion

    // Match the x64 Windows executable (e.g. TgWsProxy_windows_7_64bit.exe)
    const asset = release.assets?.find(
      (a) =>
        a.name.includes('TgWsProxy_windows') &&
        a.name.endsWith('.exe') &&
        !a.name.includes('arm64')
    )

    const hasUpdate = !installed || compareVersion(tag, installed) > 0

    const info: TgwsUpdateInfo = {
      installed,
      latest: tag,
      hasUpdate,
      assetName: asset?.name,
      assetUrl: asset?.browser_download_url,
      assetSize: asset?.size,
      releaseUrl: release.html_url,
      publishedAt: release.published_at,
      dismissed: cfg.tgws?.dismissedUpdateTag === tag
    }

    cache = { at: Date.now(), data: info }
    saveUpdateCache(CACHE_NAME, info)
    return info
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    console.warn('[tgws-updater] check failed:', e)
    // Ошибка сети/лимита не должна превращать установленный компонент в
    // «не установлено»: версию берём из конфига, если кэша ещё нет.
    const cfg = await getAppConfig().catch(() => null)
    const installed = cache?.data?.installed ?? cfg?.tgws?.installedVersion
    return { ...(cache?.data ?? { hasUpdate: false }), installed, error: message }
  }
}

export async function installTgwsUpdate(
  url: string,
  expectedVersion?: string
): Promise<{ installedVersion?: string; sizeBytes: number }> {
  const cfg = await getAppConfig()
  const wasRunning = getTgwsStatus().state === 'running'

  if (wasRunning) await stopTgws()

  const res = await fetch(url)
  if (!res.ok) throw new Error(`Download failed: ${res.status}`)
  const buf = Buffer.from(await res.arrayBuffer())

  const destDir = tgwsRuntimeDir()
  if (!existsSync(destDir)) mkdirSync(destDir, { recursive: true })

  const destPath = path.join(destDir, 'TgWsProxy_windows_7_64bit.exe')
  const oldPath = `${destPath}.old`

  if (existsSync(destPath)) {
    if (existsSync(oldPath)) try { unlinkSync(oldPath) } catch { /* noop */ }
    renameSync(destPath, oldPath)
  }

  writeFileSync(destPath, buf)

  if (existsSync(oldPath)) try { unlinkSync(oldPath) } catch { /* noop */ }

  const version = expectedVersion?.replace(/^v/, '')
  await patchAppConfig({ tgws: { ...(cfg.tgws!), installedVersion: version } })
  // Кэш проверки хранит installed из прошлого прогона — без сброса UI предлагает
  // «Обновить» на только что установленной версии.
  cache = null
  clearUpdateCache(CACHE_NAME)

  if (wasRunning) {
    const { startTgws } = await import('./tgws')
    startTgws().catch(() => void 0)
  }

  return { installedVersion: version, sizeBytes: buf.length }
}

export async function dismissTgwsUpdate(tag: string): Promise<void> {
  const cfg = await getAppConfig()
  await patchAppConfig({ tgws: { ...(cfg.tgws!), dismissedUpdateTag: tag } })
  if (cache) {
    cache.data.dismissed = true
    saveUpdateCache(CACHE_NAME, cache.data)
  }
}
