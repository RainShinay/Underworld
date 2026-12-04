import { mt } from './i18n'

/** Обновления компонентов качаем только с GitHub: renderer не должен уметь
 * заставить main-процесс запросить произвольный localhost- или file-URL. */
const ASSET_HOSTS = new Set([
 'github.com',
 'objects.githubusercontent.com',
 'release-assets.githubusercontent.com',
 'github-releases.githubusercontent.com'
])

function assertAssetUrl(raw: string): URL {
 let url: URL
 try {
 url = new URL(raw)
 } catch {
 throw new Error(mt('app.downloadBlocked'))
 }
 if (url.protocol !== 'https:' || !ASSET_HOSTS.has(url.hostname) || url.username || url.password) {
 throw new Error(mt('app.downloadBlocked'))
 }
 return url
}

export async function downloadTrustedAsset(raw: string, maxBytes: number): Promise<Buffer> {
 const url = assertAssetUrl(raw)
 const response = await fetch(url, {
 headers: { 'User-Agent': 'Underworld-Updater' },
 redirect: 'follow',
 signal: AbortSignal.timeout(45000)
 })
 if (!response.ok) {
 await response.body?.cancel()
 throw new Error(`Download failed: ${response.status}`)
 }
 if (!response.url) {
 await response.body?.cancel()
 throw new Error(mt('app.downloadBlocked'))
 }
 assertAssetUrl(response.url)
 const declared = Number(response.headers.get('content-length') ?? 0)
 if (Number.isFinite(declared) && declared > maxBytes) {
 await response.body?.cancel()
 throw new Error(mt('app.downloadTooLarge'))
 }
 if (!response.body) throw new Error('Download failed: empty response')
 const reader = response.body.getReader()
 const chunks: Uint8Array[] = []
 let total = 0
 for (;;) {
 const { done, value } = await reader.read()
 if (done) break
 if (!value) continue
 total += value.byteLength
 if (total > maxBytes) {
 await reader.cancel()
 throw new Error(mt('app.downloadTooLarge'))
 }
 chunks.push(value)
 }
 return Buffer.concat(chunks, total)
}
