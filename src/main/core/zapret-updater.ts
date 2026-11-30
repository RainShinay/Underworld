import { installZapretBundle } from './zapret'
import { getAppConfig, patchAppConfig } from '../config'
import { clearUpdateCache, loadUpdateCache, saveUpdateCache } from '../utils/update-cache'

const REPO = 'Flowseal/zapret-discord-youtube'
const RELEASES_LATEST_URL = `https://api.github.com/repos/${REPO}/releases/latest`
const REQUEST_HEADERS: Record<string, string> = {
  'User-Agent': 'Underworld-Updater',
  Accept: 'application/vnd.github+json'
}

export interface ZapretUpdateInfo {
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

let cache: { at: number; data: ZapretUpdateInfo } | null = null
let cacheHydrated = false
const CACHE_TTL_MS = 12 * 60 * 60 * 1000
const CACHE_NAME = 'zapret'

function hydrateCacheFromDisk(): void {
  if (cacheHydrated) return
  cacheHydrated = true
  const persisted = loadUpdateCache<ZapretUpdateInfo>(CACHE_NAME)
  if (persisted) cache = persisted
}

export async function checkZapretUpdate(force = false): Promise<ZapretUpdateInfo> {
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
    const installed = cfg.zapret?.installedVersion

    const asset = release.assets?.find((a) => a.name.endsWith('.zip'))

    const hasUpdate = !installed || compareVersion(tag, installed) > 0

    const info: ZapretUpdateInfo = {
      installed,
      latest: tag,
      hasUpdate,
      assetName: asset?.name,
      assetUrl: asset?.browser_download_url,
      assetSize: asset?.size,
      releaseUrl: release.html_url,
      publishedAt: release.published_at,
      dismissed: cfg.zapret?.dismissedUpdateTag === tag
    }

    cache = { at: Date.now(), data: info }
    saveUpdateCache(CACHE_NAME, info)
    return info
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    console.warn('[zapret-updater] check failed:', e)
    // Ошибка сети/лимита не должна превращать установленный компонент в
    // «не установлено»: версию берём из конфига, если кэша ещё нет.
    const cfg = await getAppConfig().catch(() => null)
    const installed = cache?.data?.installed ?? cfg?.zapret?.installedVersion
    return { ...(cache?.data ?? { hasUpdate: false }), installed, error: message }
  }
}

export async function installZapretUpdate(
  url: string,
  expectedVersion?: string
): Promise<{ strategies: number; installedVersion?: string }> {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`Download failed: ${res.status}`)
  const buf = Buffer.from(await res.arrayBuffer())

  const result = await installZapretBundle(new Uint8Array(buf))
  const version = expectedVersion?.replace(/^v/, '') || result.installedVersion

  const cfg = await getAppConfig()
  await patchAppConfig({
    zapret: { ...(cfg.zapret!), installedVersion: version }
  })
  cache = null
  clearUpdateCache(CACHE_NAME)

  return { strategies: result.strategies, installedVersion: version }
}

export async function dismissZapretUpdate(tag: string): Promise<void> {
  const cfg = await getAppConfig()
  await patchAppConfig({ zapret: { ...(cfg.zapret!), dismissedUpdateTag: tag } })
  if (cache) {
    cache.data.dismissed = true
    saveUpdateCache(CACHE_NAME, cache.data)
  }
}