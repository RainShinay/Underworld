import { protocol } from 'electron'
import { extname, resolve } from 'node:path'
import { createReadStream, existsSync, statSync } from 'node:fs'
import { Readable } from 'node:stream'

/**
 * Свой фон: картинки, GIF и видео с диска.
 *
 * Страница не может открыть произвольный `file://` (в dev она живёт на
 * http://localhost), поэтому файл отдаётся через схему `uw-media:`. Схема
 * отдаёт ТОЛЬКО те файлы, которые пользователь выбрал в проводнике и которые
 * лежат в конфиге (`background.mediaPath` / `background.mediaHistory`):
 * подставить чужой путь в URL и прочитать файл нельзя.
 */

const IMAGE_EXT = ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp', '.avif', '.svg', '.ico']
const VIDEO_EXT = ['.mp4', '.m4v', '.webm', '.ogv', '.mov']

export const IMAGE_EXTENSIONS = IMAGE_EXT.map((e) => e.slice(1))
export const VIDEO_EXTENSIONS = VIDEO_EXT.map((e) => e.slice(1))
export const BACKGROUND_EXTENSIONS = [...IMAGE_EXTENSIONS, ...VIDEO_EXTENSIONS]

const imageSet = new Set(IMAGE_EXT)
const videoSet = new Set(VIDEO_EXT)

const MIME: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.bmp': 'image/bmp',
  '.avif': 'image/avif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.mp4': 'video/mp4',
  '.m4v': 'video/x-m4v',
  '.webm': 'video/webm',
  '.ogv': 'video/ogg',
  '.mov': 'video/quicktime'
}

/** Тип файла по расширению или null, если Chromium его не покажет. */
export function mediaKindForPath(file: string): 'image' | 'video' | null {
  const ext = extname(file).toLowerCase()
  if (videoSet.has(ext)) return 'video'
  if (imageSet.has(ext)) return 'image'
  return null
}

/** Абсолютный путь без учёта регистра — ключ белого списка. */
const normalize = (file: string): string => resolve(file).toLowerCase()

const allowed = new Set<string>()

/** Разрешает один файл сразу после выбора в проводнике, не дожидаясь записи конфига. */
export function allowMediaPath(file: string): void {
  if (file) allowed.add(normalize(file))
}

/** Пересобирает белый список из конфига фона. */
export function refreshMediaAllowlist(background?: BackgroundConfig | null): void {
  allowed.clear()
  if (!background) return
  if (background.mediaPath) allowMediaPath(background.mediaPath)
  for (const entry of background.mediaHistory ?? []) {
    if (entry?.path) allowMediaPath(entry.path)
  }
  // Старые конфиги хранили локальный путь в imageUrl — не ломаем их.
  const legacy = background.imageUrl
  if (legacy && !/^(data:|https?:|uw-media:|file:)/i.test(legacy)) allowMediaPath(legacy)
}

/**
 * Регистрирует привилегированную схему. Вызывать до app.whenReady():
 * `bypassCSP` нужен, потому что CSP страницы разрешает картинки, но не
 * собственную схему для `<video>`; `stream` — чтобы видео не читалось целиком.
 */
export function registerMediaScheme(): void {
  protocol.registerSchemesAsPrivileged([
    {
      scheme: 'uw-media',
      privileges: {
        standard: true,
        secure: true,
        supportFetchAPI: true,
        stream: true,
        bypassCSP: true
      }
    }
  ])
}

type RangeResult = { kind: 'full' } | { kind: 'partial'; start: number; end: number } | { kind: 'invalid' }

/** Разбирает заголовок Range. Без него отдаём файл целиком. */
function parseRange(header: string | null, size: number): RangeResult {
  if (!header) return { kind: 'full' }
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim())
  if (!match) return { kind: 'invalid' }
  const [, from, to] = match
  if (from === '' && to === '') return { kind: 'invalid' }
  if (from === '') {
    const suffix = Number(to)
    if (!Number.isFinite(suffix) || suffix <= 0) return { kind: 'invalid' }
    return { kind: 'partial', start: Math.max(0, size - suffix), end: size - 1 }
  }
  const start = Number(from)
  if (!Number.isFinite(start) || start >= size) return { kind: 'invalid' }
  const end = to === '' ? size - 1 : Math.min(Number(to), size - 1)
  if (!Number.isFinite(end) || end < start) return { kind: 'invalid' }
  return { kind: 'partial', start, end }
}

/** Поток файла: видео Chromium читает кусками и без Range не открывает. */
function fileStream(file: string, start: number, end: number): ReadableStream {
  return Readable.toWeb(createReadStream(file, { start, end })) as unknown as ReadableStream
}

/** Подключает обработчик схемы. Вызывать после app.whenReady(). */
export function registerMediaProtocol(): void {
  protocol.handle('uw-media', async (request) => {
    const raw = new URL(request.url).searchParams.get('path')
    if (!raw) return new Response('Bad request', { status: 400 })
    const file = resolve(raw)
    if (!allowed.has(normalize(file))) return new Response('Forbidden', { status: 403 })
    if (!mediaKindForPath(file)) return new Response('Unsupported media', { status: 415 })
    if (!existsSync(file) || !statSync(file).isFile()) return new Response('Not found', { status: 404 })

    const size = statSync(file).size
    const type = MIME[extname(file).toLowerCase()] ?? 'application/octet-stream'
    const range = parseRange(request.headers.get('range'), size)

    if (range.kind === 'invalid') {
      return new Response(null, {
        status: 416,
        headers: { 'Content-Range': `bytes */${size}`, 'Accept-Ranges': 'bytes' }
      })
    }

    const headers = new Headers({
      'Content-Type': type,
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'no-store'
    })

    if (size === 0) {
      headers.set('Content-Length', '0')
      return new Response(null, { status: 200, headers })
    }

    if (range.kind === 'partial') {
      headers.set('Content-Range', `bytes ${range.start}-${range.end}/${size}`)
      headers.set('Content-Length', String(range.end - range.start + 1))
      return new Response(fileStream(file, range.start, range.end), { status: 206, headers })
    }

    headers.set('Content-Length', String(size))
    return new Response(fileStream(file, 0, size - 1), { status: 200, headers })
  })
}
