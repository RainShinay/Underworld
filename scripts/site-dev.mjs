import { createServer } from 'node:http'
import { createReadStream, existsSync, statSync } from 'node:fs'
import { extname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(fileURLToPath(new URL('../site', import.meta.url)))
const port = Number(process.env.PORT || 4173)
const host = process.env.HOST || '127.0.0.1'
const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.xml': 'application/xml',
  '.txt': 'text/plain; charset=utf-8'
}

function resolveFile(url) {
  let pathname = decodeURIComponent(String(url || '/').split('?')[0])
  if (pathname.endsWith('/')) pathname += 'index.html'
  const absolute = resolve(root, '.' + pathname)
  if (!absolute.startsWith(root)) return null
  if (existsSync(absolute) && statSync(absolute).isFile()) return absolute
  // Vercel cleanUrls: /privacy -> privacy.html, /guides -> guides/index.html
  if (existsSync(absolute + '.html')) return absolute + '.html'
  if (existsSync(join(absolute, 'index.html'))) return join(absolute, 'index.html')
  return null
}

const server = createServer((req, res) => {
  const file = resolveFile(req.url)
  if (!file) {
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' })
    res.end('Not found')
    return
  }
  res.writeHead(200, {
    'content-type': types[extname(file)] || 'application/octet-stream',
    'cache-control': 'no-store'
  })
  createReadStream(file).pipe(res)
})

server.listen(port, host, () => {
  console.log(`Underworld site: http://${host}:${port}`)
})