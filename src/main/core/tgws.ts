import { ChildProcess, spawn } from 'child_process'
import { createServer, createConnection } from 'net'
import { existsSync } from 'fs'
import { BrowserWindow } from 'electron'
import { tgwsBinaryPath } from '../utils/dirs'
import { getAppConfig, getAppConfigSync } from '../config'
import { updateTrayMenu } from './tray'

let child: ChildProcess | null = null
let status: CoreStatus = { state: 'stopped' }
let stopRequested = false

const DEFAULT_DC_IPS = ['2:149.154.167.220', '4:149.154.167.220'] as const

function broadcast(channel: string, ...args: unknown[]): void {
  for (const w of BrowserWindow.getAllWindows()) {
    if (!w.isDestroyed()) w.webContents.send(channel, ...args)
  }
}

function log(type: ControllerLog['type'], payload: string): void {
  broadcast('log', { time: Date.now(), type, source: 'tgws', payload } satisfies ControllerLog)
}

function setStatus(next: Partial<CoreStatus>): void {
  status = { ...status, ...next }
  broadcast('tgws:status', status)
  updateTrayMenu()
}

export function getTgwsStatus(): CoreStatus {
  return status
}

function tryListen(host: string, port: number): Promise<{ free?: boolean; code?: string }> {
  return new Promise((resolve) => {
    const srv = createServer()
    srv.once('error', (err: NodeJS.ErrnoException) => resolve({ code: err.code }))
    srv.once('listening', () => { srv.close(); resolve({ free: true }) })
    srv.listen(port, host)
  })
}

function probeTcp(host: string, port: number, timeoutMs = 900): Promise<boolean> {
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

async function waitForTcp(host: string, port: number, timeoutMs = 6000): Promise<boolean> {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (await probeTcp(host, port)) return true
    await new Promise((r) => setTimeout(r, 150))
  }
  return false
}

function loopbackHost(host: string): string {
  return !host || host === '0.0.0.0' || host === '::' ? '127.0.0.1' : host
}

/** Порты проверяются снаружи процесса: status.state может врать, сокет — нет. */
export async function probeTgwsPort(): Promise<{ ok: boolean; host: string; port: number }> {
  const cfg = getAppConfigSync()
  const t = cfg.tgws
  if (!t) return { ok: false, host: '127.0.0.1', port: 0 }
  const host = loopbackHost(t.host)
  return { ok: await probeTcp(host, t.port), host, port: t.port }
}


async function killStaleTgws(): Promise<void> {
  await new Promise<void>((resolve) => {
    const p = spawn('taskkill.exe', ['/F', '/IM', 'TgWsProxy_windows_7_64bit.exe', '/T'], { windowsHide: true })
    p.on('exit', () => resolve())
    p.on('error', () => resolve())
  })
  // Also try legacy name
  await new Promise<void>((resolve) => {
    const p = spawn('taskkill.exe', ['/F', '/IM', 'TgWsProxy_windows.exe', '/T'], { windowsHide: true })
    p.on('exit', () => resolve())
    p.on('error', () => resolve())
  })
}

async function ensurePortFree(host: string, port: number): Promise<void> {
  let probe = await tryListen(host, port)
  if (probe.free === true) return
  if (probe.code !== 'EADDRINUSE') return
  await killStaleTgws()
  probe = await tryListen(host, port)
  if (probe.free === true) return
  throw new Error(`port ${port} is occupied and could not be freed`)
}

let opLock: Promise<void> = Promise.resolve()
function withLock<T>(fn: () => Promise<T>): Promise<T> {
  const next = opLock.then(fn, fn)
  opLock = next.then(() => undefined, () => undefined)
  return next
}

export function startTgws(): Promise<void> {
  return withLock(() => startTgwsImpl())
}
export function stopTgws(): Promise<void> {
  return withLock(() => stopTgwsImpl())
}
export function restartTgws(): Promise<void> {
  return withLock(async () => { await stopTgwsImpl(); await startTgwsImpl() })
}

export function getTgwsLink(): string {
  const cfg = getAppConfigSync()
  const t = cfg.tgws
  if (!t) return ''
  const secret = t.secret || ''
  const dcParam = (t.dcIp ?? []).map((d) => `dc=${encodeURIComponent(d)}`).join('&')
  const host = t.host === '127.0.0.1' || t.host === '0.0.0.0' ? '127.0.0.1' : t.host
  return `tg://proxy?server=${host}&port=${t.port}&secret=${secret}${dcParam ? `&${dcParam}` : ''}`
}

async function startTgwsImpl(): Promise<void> {
  if (child) {
    log('warn', 'startTgws ignored: already running')
    return
  }

  const cfg = await getAppConfig()
  if (!cfg.tgws) throw new Error('tgws config missing')

  const bin = cfg.tgws.binaryPath || tgwsBinaryPath()
  if (!existsSync(bin)) {
    setStatus({ state: 'error', lastError: `TgWsProxy binary not found: ${bin}` })
    throw new Error(`TgWsProxy binary not found: ${bin}`)
  }

  const t = cfg.tgws
  setStatus({ state: 'starting', lastError: undefined })

  try {
    await ensurePortFree(t.host, t.port)

    const args: string[] = [
      '--host', t.host,
      '--port', String(t.port),
      '--secret', t.secret,
      '--buf-kb', String(t.bufKb ?? 256),
      '--pool-size', String(t.poolSize ?? 4)
    ]

    for (const dc of t.dcIp ?? DEFAULT_DC_IPS as unknown as string[]) {
      args.push('--dc', dc)
    }

    if (t.verbose) args.push('--verbose')
    if (t.cfproxy) args.push('--cfproxy')
    if (t.cfproxyPriority) args.push('--cfproxy-priority')
    if (t.cfproxyUserDomain) args.push('--cfproxy-domain', t.cfproxyUserDomain)
    if (t.fakeTlsDomain) args.push('--fake-tls-domain', t.fakeTlsDomain)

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

    await new Promise((r) => setTimeout(r, 120))
    if (!child || child.exitCode != null) {
      // Не теряем исходную причину (EACCES/EHOSTUNREACH/...): она нужна UI,
      // чтобы показать «нужны права администратора», а не «умер сразу».
      throw new Error(spawnError ?? 'process died immediately after spawn')
    }

    const listening = await waitForTcp(loopbackHost(t.host), t.port)
    if (!listening) {
      throw new Error(`TG WS Proxy запустился, но порт ${t.port} не открылся — проверьте антивирус и права администратора`)
    }

    setStatus({ state: 'running', pid: child.pid, startedAt: Date.now() })
    log('info', `✓ running (pid=${child.pid})`)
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

async function stopTgwsImpl(): Promise<void> {
  if (!child) {
    setStatus({ state: 'stopped', pid: undefined, lastError: undefined })
    return
  }
  stopRequested = true
  setStatus({ state: 'stopping', lastError: undefined })
  log('info', 'stopping TG WS Proxy…')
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
  log('info', 'TG WS Proxy stopped')
}