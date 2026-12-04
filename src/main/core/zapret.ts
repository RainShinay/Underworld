import { spawn, ChildProcess } from 'child_process'
import { existsSync, readdirSync, readFileSync, mkdirSync, rmSync, writeFileSync } from 'fs'
import path from 'path'
import AdmZip from 'adm-zip'
import { BrowserWindow } from 'electron'
import { zapretBundleDir, zapretRuntimeDir } from '../utils/dirs'
import { getAppConfig } from '../config'
import { applyHostsEntries, removeHostsEntries, generateHostsEntries } from './hosts'
import { updateTrayMenu } from './tray'
import { mt } from '../utils/i18n'

export interface StrategyDescriptor {
  file: string
  title: string
  description: string
}

let child: ChildProcess | null = null
let status: CoreStatus = { state: 'stopped' }
let stopRequested = false

function broadcast(channel: string, ...args: unknown[]): void {
  for (const w of BrowserWindow.getAllWindows()) {
    if (!w.isDestroyed()) w.webContents.send(channel, ...args)
  }
}

function log(type: ControllerLog['type'], payload: string): void {
  broadcast('log', { time: Date.now(), type, source: 'zapret', payload } satisfies ControllerLog)
}

function setStatus(next: Partial<CoreStatus>): void {
  status = { ...status, ...next }
  broadcast('zapret:status', status)
  updateTrayMenu()
}

export function getZapretStatus(): CoreStatus {
  return status
}

export function listStrategies(): StrategyDescriptor[] {
  const dir = zapretBundleDir()
  if (!existsSync(dir)) return []
  const files = readdirSync(dir).filter((f) => /^general.*\.bat$/i.test(f))
  return files.map((file) => ({
    file,
    title: file.replace(/\.bat$/i, ''),
    description: ''
  }))
}

export function installZapretBundle(bytes: Uint8Array): { strategies: number; installedVersion?: string } {
  const zip = new AdmZip(Buffer.from(bytes))
  const entries = zip.getEntries()
  const normalize = (n: string): string => n.replace(/\\/g, '/')

  const generalEntry = entries.find(
    (e) => !e.isDirectory && /(^|\/)general\.bat$/i.test(normalize(e.entryName))
  )
  if (!generalEntry) {
    throw new Error(mt('zapret.errNoGeneral'))
  }

  const generalPath = normalize(generalEntry.entryName)
  const rootPrefix = generalPath.includes('/')
    ? generalPath.slice(0, generalPath.lastIndexOf('/') + 1)
    : ''

  const expectedBin = `${rootPrefix}bin/winws.exe`
  const hasBin = entries.some(
    (e) => !e.isDirectory && normalize(e.entryName).toLowerCase() === expectedBin.toLowerCase()
  )
  if (!hasBin) {
    throw new Error(mt('zapret.errIncomplete'))
  }

  const dest = zapretRuntimeDir()
  if (existsSync(dest)) {
    rmSync(dest, { recursive: true, force: true })
  }
  mkdirSync(dest, { recursive: true })

  const MAX_EXTRACTED_BYTES = 512 * 1024 * 1024
  let unpacked = 0
  for (const e of entries) {
    if (e.isDirectory) continue
    const entryName = normalize(e.entryName)
    if (rootPrefix && !entryName.startsWith(rootPrefix)) continue
    unpacked += Number(e.header.size) || 0
    if (unpacked > MAX_EXTRACTED_BYTES) throw new Error(mt('app.downloadTooLarge'))
  }

  let written = 0
  for (const e of entries) {
    if (e.isDirectory) continue
    const name = normalize(e.entryName)
    if (rootPrefix && !name.startsWith(rootPrefix)) continue
    const rel = name.slice(rootPrefix.length)
    if (!rel) continue
    if (rel.includes('..')) continue
    const out = path.resolve(dest, rel)
    const inside = path.relative(dest, out)
    if (!inside || inside.startsWith('..') || path.isAbsolute(inside)) continue
    mkdirSync(path.dirname(out), { recursive: true })
    writeFileSync(out, e.getData())
    written++
  }

  let installedVersion: string | undefined
  if (rootPrefix) {
    const m = rootPrefix.match(/zapret-discord-youtube-(.+?)\/?$/i)
    if (m) installedVersion = m[1]
  }

  const list = listStrategies()
  log('info', `Zapret bundle installed: ${written} files, ${list.length} strategies`)
  return { strategies: list.length, installedVersion }
}

let opLock: Promise<void> = Promise.resolve()
function withLock<T>(fn: () => Promise<T>): Promise<T> {
  const next = opLock.then(fn, fn)
  opLock = next.then(() => undefined, () => undefined)
  return next
}

export function startZapret(): Promise<void> {
  return withLock(() => startZapretImpl())
}
export function stopZapret(): Promise<void> {
  return withLock(() => stopZapretImpl())
}
export function restartZapret(): Promise<void> {
  return withLock(async () => { await stopZapretImpl(); await startZapretImpl() })
}

export function killWinws(): Promise<void> {
  return new Promise((resolve) => {
    const p = spawn('taskkill.exe', ['/F', '/IM', 'winws.exe'], { windowsHide: true })
    p.on('exit', () => resolve())
    p.on('error', () => resolve())
  })
}

function parseStrategyArgs(batPath: string, bundle: string, gameFilter: boolean): string[] {
  try {
    let raw = readFileSync(batPath, 'utf-8')
    // Склеиваем переносы строк Windows batch (`^`)
    raw = raw.replace(/\^\r?\n/g, ' ')
    const binDir = path.join(bundle, 'bin') + path.sep
    const listsDir = path.join(bundle, 'lists') + path.sep
    const gamePorts = gameFilter ? '1024-65535' : '0'
    raw = raw
      .replace(/%~dp0/gi, bundle + path.sep)
      .replace(/%BIN%/gi, binDir)
      .replace(/%LISTS%/gi, listsDir)
      .replace(/%GameFilter%/gi, gamePorts)

    // Находим строку запуска winws.exe
    const lines = raw.split(/\r?\n/)
    for (const line of lines) {
      const m = line.match(/winws\.exe["']?\s+(.+)$/i)
      if (!m) continue
      const tokens: string[] = []
      const re = /"([^"]*)"|(\S+)/g
      let hit: RegExpExecArray | null
      while ((hit = re.exec(m[1])) !== null) {
        const val = hit[1] ?? hit[2]
        if (val) tokens.push(val)
      }
      return tokens
    }
  } catch {
    /* ignore */
  }
  return []
}

async function startZapretImpl(): Promise<void> {
  if (child) {
    log('warn', 'startZapret ignored: already running')
    return
  }

  const cfg = await getAppConfig()
  if (!cfg.zapret) throw new Error('zapret config missing')

  const bundle = zapretBundleDir()
  if (!existsSync(bundle)) {
    setStatus({ state: 'error', lastError: `Zapret bundle not found: ${bundle}` })
    throw new Error(`Zapret bundle not found: ${bundle}`)
  }

  const strategy = cfg.zapret.activeStrategy || 'general.bat'
  const batPath = path.join(bundle, strategy)
  if (!existsSync(batPath)) {
    setStatus({ state: 'error', lastError: `Strategy not found: ${strategy}` })
    throw new Error(`Strategy not found: ${strategy}`)
  }

  setStatus({ state: 'starting', lastError: undefined })

  try {
    // Apply hosts entries if configured
    if (cfg.zapret.applyHosts && cfg.zapret.hostsDomains && cfg.zapret.hostsDomains.length > 0) {
      try {
        const entries = generateHostsEntries(cfg.zapret.hostsDomains)
        await applyHostsEntries(entries)
        log('info', `hosts entries applied for zapret (${entries.length} entries)`)
      } catch (e) {
        log('warn', `failed to apply hosts entries: ${e}`)
      }
    }

    await killWinws()

    const winwsPath = path.join(bundle, 'bin', 'winws.exe')
    if (!existsSync(winwsPath)) {
      throw new Error(`winws.exe not found: ${winwsPath}`)
    }

    const args = parseStrategyArgs(batPath, bundle, Boolean(cfg.zapret.gameFilter))

    if (args.length === 0) {
      if (cfg.zapret.gameFilter) {
        args.push('--wf-tcp', '80,443,1024-65535', '--wf-udp', '1024-65535')
      }
      if (cfg.zapret.ipsetMode && cfg.zapret.ipsetMode !== 'none') {
        const ipsetPath = path.join(bundle, 'ipset-all.txt')
        if (existsSync(ipsetPath)) {
          args.push('--ipset', ipsetPath)
          if (cfg.zapret.ipsetMode === 'any') args.push('--ipset-exclude')
        }
      }
    }

    log('info', `strategy: ${strategy}`)
    log('info', `spawning: ${winwsPath} ${args.join(' ')}`)
    let spawnError: string | null = null
    child = spawn(winwsPath, args, { windowsHide: true, cwd: bundle })

    child.stdout?.on('data', (buf) => log('info', buf.toString().trimEnd()))
    child.stderr?.on('data', (buf) => log('warn', buf.toString().trimEnd()))
    child.on('error', (err) => {
      spawnError = err.message
      log('error', `child error: ${err.message}`)
      setStatus({ state: 'error', lastError: err.message, pid: undefined, startedAt: undefined })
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

    await new Promise((r) => setTimeout(r, 300))
    if (!child || child.exitCode != null) {
      // Не теряем исходную причину (EACCES/EHOSTUNREACH/...): она нужна UI,
      // чтобы показать «нужны права администратора», а не «умер сразу».
      throw new Error(spawnError ?? 'winws.exe died immediately after spawn')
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

async function stopZapretImpl(): Promise<void> {
  if (!child) {
    setStatus({ state: 'stopped', pid: undefined, lastError: undefined })
    return
  }
  stopRequested = true
  setStatus({ state: 'stopping', lastError: undefined })
  log('info', 'stopping Zapret…')
  const proc = child

  // Remove hosts entries if they were applied by zapret
  try {
    const cfg = await getAppConfig()
    if (cfg.zapret?.applyHosts && cfg.zapret.hostsDomains && cfg.zapret.hostsDomains.length > 0) {
      await removeHostsEntries()
      log('info', 'hosts entries removed after zapret stop')
    }
  } catch (e) {
    log('warn', `failed to remove hosts entries: ${e}`)
  }

  try {
    if (process.platform === 'win32' && proc.pid) {
      await new Promise<void>((resolve) => {
        const p = spawn('taskkill.exe', ['/F', '/T', '/PID', String(proc.pid)], { windowsHide: true })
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
    new Promise<void>((resolve) => setTimeout(resolve, 1000))
  ])

  child = null
  stopRequested = false
  setStatus({ state: 'stopped', pid: undefined, startedAt: undefined })
  log('info', 'Zapret stopped')
}