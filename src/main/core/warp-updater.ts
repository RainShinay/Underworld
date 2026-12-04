import { existsSync, mkdirSync, writeFileSync, unlinkSync, renameSync } from 'fs'
import path from 'path'
import AdmZip from 'adm-zip'
import { warpRuntimeDir } from '../utils/dirs'
import { getAppConfig, patchAppConfig } from '../config'
import { mt } from '../utils/i18n'
import { clearUpdateCache, loadUpdateCache, saveUpdateCache } from '../utils/update-cache'
import { downloadTrustedAsset } from '../utils/trusted-download'
import { stopWarp, getWarpStatus } from './warp'

const REPO = 'bepass-org/warp-plus'
const RELEASES_LATEST_URL = `https://api.github.com/repos/${REPO}/releases/latest`
const REQUEST_HEADERS: Record<string, string> = {
  'User-Agent': 'Underworld-Updater',
  Accept: 'application/vnd.github+json'
}

export interface WarpUpdateInfo {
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
  name?: string
  html_url?: string
  published_at?: string
  assets?: GhAsset[]
}

let cache: { at: number; data: WarpUpdateInfo } | null = null
let cacheHydrated = false
const CACHE_TTL_MS = 12 * 60 * 60 * 1000
const CACHE_NAME = 'warp'

function hydrateCacheFromDisk(): void {
  if (cacheHydrated) return
  cacheHydrated = true
  const persisted = loadUpdateCache<WarpUpdateInfo>(CACHE_NAME)
  if (persisted) cache = persisted
}

let refreshInflight = false

export async function checkWarpUpdate(force = false): Promise<WarpUpdateInfo> {
  hydrateCacheFromDisk()

  if (!force && cache && Date.now() - cache.at < CACHE_TTL_MS) {
    return cache.data
  }

  if (refreshInflight && !force) {
    return cache?.data ?? { hasUpdate: false }
  }
  refreshInflight = true

  try {
    const res = await fetch(RELEASES_LATEST_URL, { headers: REQUEST_HEADERS })
    if (!res.ok) throw new Error(`GitHub API ${res.status}`)
    const release = (await res.json()) as GhRelease

    const tag = release.tag_name || ''
    const cfg = await getAppConfig()
    const installed = cfg.warp?.installedVersion

    // Find windows-amd64 asset
    const asset = release.assets?.find(
      (a) => a.name.includes('windows') && a.name.includes('amd64') && a.name.endsWith('.zip') && !a.name.endsWith('.dgst')
    )

    const hasUpdate = !installed || compareVersion(tag, installed) > 0

    const info: WarpUpdateInfo = {
      installed,
      latest: tag,
      hasUpdate,
      assetName: asset?.name,
      assetUrl: asset?.browser_download_url,
      assetSize: asset?.size,
      releaseUrl: release.html_url,
      publishedAt: release.published_at,
      dismissed: cfg.warp?.dismissedUpdateTag === tag
    }

    cache = { at: Date.now(), data: info }
    saveUpdateCache(CACHE_NAME, info)
    return info
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    console.warn('[warp-updater] check failed:', e)
    // Ошибка сети/лимита не должна превращать установленный компонент в
    // «не установлено»: версию берём из конфига, если кэша ещё нет.
    const cfg = await getAppConfig().catch(() => null)
    const installed = cache?.data?.installed ?? cfg?.warp?.installedVersion
    return { ...(cache?.data ?? { hasUpdate: false }), installed, error: message }
  } finally {
    refreshInflight = false
  }
}

export async function installWarpUpdate(
  url: string,
  expectedVersion?: string
): Promise<{ installedVersion?: string; sizeBytes: number }> {
  const cfg = await getAppConfig()
  const wasRunning = getWarpStatus().state === 'running'

  if (wasRunning) {
    await stopWarp()
  }

 const buf = await downloadTrustedAsset(url, 96 * 1024 * 1024)

  const zip = new AdmZip(buf)
  const entries = zip.getEntries()
  const exeEntry = entries.find(
    (e) => !e.isDirectory && e.entryName.toLowerCase().includes('warp-plus.exe')
  )
  if (!exeEntry) throw new Error('warp-plus.exe not found in archive')
 if (Number(exeEntry.header.size) > 128 * 1024 * 1024) throw new Error(mt('app.downloadTooLarge'))

  const destDir = warpRuntimeDir()
  if (!existsSync(destDir)) mkdirSync(destDir, { recursive: true })

  const destPath = path.join(destDir, 'warp-plus.exe')
  const oldPath = `${destPath}.old`

  // Point-update: rename old -> write new -> delete old
  if (existsSync(destPath)) {
    if (existsSync(oldPath)) {
      try { unlinkSync(oldPath) } catch { /* noop */ }
    }
    renameSync(destPath, oldPath)
  }

  writeFileSync(destPath, exeEntry.getData())

  if (existsSync(oldPath)) {
    try { unlinkSync(oldPath) } catch { /* noop */ }
  }

  const version = expectedVersion?.replace(/^v/, '')

  await patchAppConfig({
    warp: { ...(cfg.warp!), installedVersion: version }
  })
  cache = null
  clearUpdateCache(CACHE_NAME)

  if (wasRunning) {
    const { startWarp } = await import('./warp')
    startWarp().catch(() => void 0)
  }

  return { installedVersion: version, sizeBytes: buf.length }
}

export async function dismissWarpUpdate(tag: string): Promise<void> {
  const cfg = await getAppConfig()
  await patchAppConfig({
    warp: { ...(cfg.warp!), dismissedUpdateTag: tag }
  })
  if (cache) {
    cache.data.dismissed = true
    saveUpdateCache(CACHE_NAME, cache.data)
  }
}