import { ChildProcess, spawn } from 'child_process'
import { existsSync } from 'fs'
import { BrowserWindow } from 'electron'
import { warpBinaryPath } from '../utils/dirs'
import { getAppConfig } from '../config'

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
}

export function getWarpStatus(): CoreStatus {
  return status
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
    child = spawn(bin, args, { windowsHide: true })

    child.stdout?.on('data', (buf) => log('info', buf.toString().trimEnd()))
    child.stderr?.on('data', (buf) => log('warn', buf.toString().trimEnd()))
    child.on('error', (err) => {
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
        lastError: wasGraceful ? undefined : (code != null ? `exited with code ${code}` : undefined)
      })
    })

    await new Promise((r) => setTimeout(r, 200))
    if (!child || child.exitCode != null) {
      throw new Error('warp-plus died immediately after spawn')
    }

    setStatus({ state: 'running', pid: child.pid })
    log('info', `✓ running (pid=${child.pid})`)
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    log('error', `startup failed: ${msg}`)
    setStatus({ state: 'error', lastError: msg, pid: undefined })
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
  setStatus({ state: 'stopped', pid: undefined })
  log('info', 'WARP stopped')
}

export function scanWarpEndpoints(): Promise<string[]> {
  return new Promise((resolve) => {
    const bin = warpBinaryPath()
    if (!existsSync(bin)) { resolve([]); return }
    const p = spawn(bin, ['--scan', '--rtt', '1s'], { windowsHide: true })
    let out = ''
    p.stdout?.on('data', (b) => { out += b.toString() })
    p.on('exit', () => {
      const endpoints = out.split('\n')
        .map((l) => l.trim())
        .filter((l) => /^\d+\.\d+\.\d+\.\d+:\d+$/.test(l))
      resolve(endpoints)
    })
    p.on('error', () => resolve([]))
  })
}