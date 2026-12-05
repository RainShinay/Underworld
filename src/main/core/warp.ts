import { ChildProcess, spawn } from 'child_process'
import { existsSync } from 'fs'
import { createConnection } from 'net'
import { BrowserWindow } from 'electron'
import { warpBinaryPath } from '../utils/dirs'
import { getAppConfig, patchAppConfig } from '../config'
import { updateTrayMenu } from './tray'
import { requirePro } from './license'

let child: ChildProcess | null = null
let status: CoreStatus = { state: 'stopped' }
let stopRequested = false

function broadcast(channel: string, ...args: unknown[]): void {
  for (const w of BrowserWindow.getAllWindows()) {
    if (!w.isDestroyed()) w.webContents.send(channel, ...args)
  }
}

function log(type: ControllerLog['type'], payload: string): void {
  broadcast('log', { time: Date.now(), type, source: 'warp', payload } satisfies ControllerLog)
}

function setStatus(next: Partial<CoreStatus>): void {
  status = { ...status, ...next }
  broadcast('warp:status', status)
  updateTrayMenu()
}

export function getWarpStatus(): CoreStatus {
  return status
}

/**
 * Проверяет, что локальный SOCKS-порт действительно слушает.
 * Без этого curl падает с «connection refused», и пользователь видит сырой
 * текст вместо «WARP не запущен».
 */
function portOpen(bind: string, timeoutMs = 1200): Promise<boolean> {
  const idx = bind.lastIndexOf(':')
  if (idx <= 0) return Promise.resolve(false)
  const host = bind.slice(0, idx).replace(/^\[|\]$/g, '') || '127.0.0.1'
  const port = Number(bind.slice(idx + 1))
  if (!Number.isInteger(port) || port <= 0 || port > 65535) return Promise.resolve(false)
  return new Promise((resolve) => {
    const socket = createConnection({ host, port })
    const done = (ok: boolean): void => {
      socket.removeAllListeners()
      socket.destroy()
      resolve(ok)
    }
    socket.setTimeout(timeoutMs)
    socket.once('connect', () => done(true))
    socket.once('timeout', () => done(false))
    socket.once('error', () => done(false))
  })
}

async function waitForPort(bind: string, timeoutMs: number): Promise<boolean> {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (await portOpen(bind, 800)) return true
    await new Promise((r) => setTimeout(r, 250))
  }
  return false
}

let opLock: Promise<void> = Promise.resolve()
function withLock<T>(fn: () => Promise<T>): Promise<T> {
  const next = opLock.then(fn, fn)
  opLock = next.then(() => undefined, () => undefined)
  return next
}

export function startWarp(): Promise<void> {
  return withLock(() => startWarpImpl())
}
export function stopWarp(): Promise<void> {
  return withLock(() => stopWarpImpl())
}
export function restartWarp(): Promise<void> {
  return withLock(async () => { await stopWarpImpl(); await startWarpImpl() })
}

async function startWarpImpl(): Promise<void> {
  if (child) {
    log('warn', 'startWarp ignored: already running')
    return
  }

  const cfg = await getAppConfig()
  if (!cfg.warp) throw new Error('warp config missing')

  const bin = warpBinaryPath()
  if (!existsSync(bin)) {
    setStatus({ state: 'error', lastError: `warp-plus binary not found: ${bin}` })
    throw new Error(`warp-plus binary not found: ${bin}`)
  }

  const w = cfg.warp
  setStatus({ state: 'starting', lastError: undefined })

  try {
    const args: string[] = ['--bind', w.bind]

    if (w.endpoint) args.push('--endpoint', w.endpoint)
    if (w.key) args.push('--key', w.key)

    switch (w.mode) {
      case 'gool':
        args.push('--gool')
        break
      case 'cfon':
        args.push('--cfon')
        if (w.country) args.push('--country', w.country)
        break
      default:
        break
    }

    if (w.scanRtt) args.push('--scan', '--rtt', w.scanRtt)
    if (w.dns) args.push('--dns', w.dns)

    log('info', `spawning: ${bin} ${args.join(' ')}`)
    let spawnError: string | null = null
    child = spawn(bin, args, { windowsHide: true })

    child.stdout?.on('data', (buf) => log('info', buf.toString().trimEnd()))
    child.stderr?.on('data', (buf) => log('warn', buf.toString().trimEnd()))
    child.on('error', (err) => {
      spawnError = err.message
      log('error', `child error: ${err.message}`)
      setStatus({ state: 'error', lastError: err.message, pid: undefined })
      child = null
    })
    child.on('exit', (code, signal) => {
      log('info', `exited code=${code} signal=${signal ?? 'none'}`)
      const wasGraceful = stopRequested || code === 0 || signal === 'SIGTERM'
      child = null
      setStatus({
        state: wasGraceful ? 'stopped' : 'error',
        pid: undefined,
        startedAt: undefined,
        lastError: wasGraceful ? undefined : (code != null ? `exited with code ${code}` : undefined)
      })
    })

    await new Promise((r) => setTimeout(r, 200))
    if (!child || child.exitCode != null) {
      // Не теряем исходную причину (EACCES/EHOSTUNREACH/...): она нужна UI,
      // чтобы показать «нужны права администратора», а не «умер сразу».
      throw new Error(spawnError ?? 'warp-plus died immediately after spawn')
    }

    // Порт открывается не мгновенно: ждём его, иначе первый же тест
    // соединения покажет «proxy refused» при живом процессе.
    const ready = await waitForPort(w.bind, 8000)
    if (!ready) {
      throw new Error('WARP_PORT_NOT_OPEN: ' + w.bind)
    }

    setStatus({ state: 'running', pid: child.pid, startedAt: Date.now() })
    log('info', `✓ running (pid=${child.pid}), socks ${w.bind}`)
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    log('error', `startup failed: ${msg}`)
    setStatus({ state: 'error', lastError: msg, pid: undefined, startedAt: undefined })
    if (child) {
      try { child.kill('SIGKILL') } catch { /* noop */ }
      child = null
    }
    throw e
  }
}

async function stopWarpImpl(): Promise<void> {
  if (!child) {
    setStatus({ state: 'stopped', pid: undefined, lastError: undefined })
    return
  }
  stopRequested = true
  setStatus({ state: 'stopping', lastError: undefined })
  log('info', 'stopping WARP…')
  const proc = child
  const pid = proc.pid

  try {
    if (process.platform === 'win32' && pid) {
      await new Promise<void>((resolve) => {
        const p = spawn('taskkill.exe', ['/F', '/T', '/PID', String(pid)], { windowsHide: true })
        p.on('exit', () => resolve())
        p.on('error', () => resolve())
      })
    } else {
      proc.kill('SIGTERM')
    }
  } catch (e) {
    log('warn', `kill failed: ${e}`)
  }

  await Promise.race([
    new Promise<void>((resolve) => proc.once('exit', () => resolve())),
    new Promise<void>((resolve) => setTimeout(resolve, 500))
  ])

  child = null
  stopRequested = false
  setStatus({ state: 'stopped', pid: undefined, startedAt: undefined })
  log('info', 'WARP stopped')
}

export function scanWarpEndpoints(): Promise<string[]> {
  return new Promise((resolve) => {
    const bin = warpBinaryPath()
    if (!existsSync(bin)) { resolve([]); return }
    const cfg = getAppConfig().catch(() => null)
    void cfg.then((c) => {
      const rtt = c?.warp?.scanRtt || '1s'
      log('info', `scanning endpoints (rtt=${rtt})…`)
      const p = spawn(bin, ['--scan', '--rtt', rtt], { windowsHide: true })
      let out = ''
      p.stdout?.on('data', (b) => { out += b.toString() })
      p.stderr?.on('data', (b) => { out += b.toString() })
      const timer = setTimeout(() => {
        try { p.kill('SIGKILL') } catch { /* noop */ }
      }, 20000)
      p.on('exit', () => {
        clearTimeout(timer)
        const endpoints = Array.from(
          new Set(
            out
              .split(/\r?\n/)
              .map((l) => l.trim())
              .flatMap((l) => l.match(/\b\d+\.\d+\.\d+\.\d+:\d+\b/g) ?? [])
          )
        )
        log('info', `scan finished: ${endpoints.length} endpoints found`)
        resolve(endpoints)
      })
      p.on('error', () => {
        clearTimeout(timer)
        resolve([])
      })
    })
  })
}

/** Pro: находит самый быстрый рабочий endpoint и сохраняет его в конфиг. */
export async function autoSelectWarpEndpoint(): Promise<string> {
  await requirePro('warp-auto')
  const endpoints = await scanWarpEndpoints()
  if (endpoints.length === 0) throw new Error('WARP_NO_ENDPOINTS')
  const cfg = await getAppConfig()
  const warp = cfg.warp
  if (!warp) throw new Error('warp config missing')
  const endpoint = endpoints[0]
  await patchAppConfig({ warp: { ...warp, endpoint } })
  log('info', `auto endpoint selected: ${endpoint}`)
  return endpoint
}

export async function testWarpConnection(): Promise<WarpTestResult> {
  const cfg = await getAppConfig()
  const bind = cfg.warp?.bind || '127.0.0.1:1080'
  const started = Date.now()
  if (!(await portOpen(bind))) {
    return {
      ok: false,
      latencyMs: 0,
      error: `Прокси ${bind} не слушает. Запустите WARP (или смените порт в настройках).`
    }
  }
  return new Promise((resolve) => {
    const p = spawn(
      'curl.exe',
      [
        '-sS',
        '--max-time',
        '10',
        '--socks5-hostname',
        bind,
        'https://cloudflare.com/cdn-cgi/trace'
      ],
      { windowsHide: true }
    )
    let out = ''
    let err = ''
    p.stdout?.on('data', (b) => { out += b.toString() })
    p.stderr?.on('data', (b) => { err += b.toString() })
    p.on('exit', (code) => {
      const latencyMs = Date.now() - started
      if (code !== 0 || !out.includes('ip=')) {
        const message = err.trim() || `curl exited with code ${code}`
        log('warn', `connection check failed: ${message}`)
        resolve({ ok: false, latencyMs, error: message })
        return
      }
      const map: Record<string, string> = {}
      for (const line of out.split(/\r?\n/)) {
        const idx = line.indexOf('=')
        if (idx > 0) map[line.slice(0, idx)] = line.slice(idx + 1).trim()
      }
      log('info', `check OK: ip=${map.ip ?? '?'} loc=${map.loc ?? '?'} warp=${map.warp ?? '?'} colo=${map.colo ?? '?'} (${latencyMs}ms)`)
      // warp=off значит трафик идёт напрямую, а не через Cloudflare — это не успех.
      if (map.warp && map.warp !== 'on' && map.warp !== 'plus') {
        log('warn', `check: WARP не включён (warp=${map.warp}) — туннель пропускает напрямую`)
        resolve({
          ok: false,
          ip: map.ip,
          warp: map.warp,
          colo: map.colo,
          loc: map.loc,
          latencyMs,
          error: `WARP не включён (warp=${map.warp}). Трафик идёт напрямую через ${map.colo || 'провайдера'} — Cloudflare туннель не использует.`
        })
        return
      }
      resolve({
        ok: true,
        ip: map.ip,
        warp: map.warp,
        colo: map.colo,
        loc: map.loc,
        latencyMs
      })
    })
    p.on('error', (e) => {
      resolve({ ok: false, error: e.message })
    })
  })
}