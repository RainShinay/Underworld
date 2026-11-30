import { spawn, ChildProcess } from 'child_process'
import { existsSync, readFileSync, writeFileSync } from 'fs'
import path from 'path'
import { BrowserWindow } from 'electron'
import { zapretBundleDir } from '../utils/dirs'
import { mt } from '../utils/i18n'
import { listStrategies } from './zapret'

const HTTP_TARGETS: string[] = [
  'https://discord.com',
  'https://gateway.discord.gg',
  'https://cdn.discordapp.com',
  'https://www.youtube.com',
  'https://youtu.be',
  'https://www.google.com',
  'https://www.gstatic.com',
  'https://www.cloudflare.com'
]

const PROBE_TIMEOUT_MS = 5000
const STRATEGY_WARMUP_MS = 4000
const PASS_THRESHOLD = 0.5
const RESULTS_FILENAME = 'zapret-test-results.json'

let runningPromise: Promise<StrategyTestReport> | null = null
let lastReport: StrategyTestReport | null = null

function broadcast(channel: string, ...args: unknown[]): void {
  for (const w of BrowserWindow.getAllWindows()) {
    if (!w.isDestroyed()) w.webContents.send(channel, ...args)
  }
}

function resultsPath(): string {
  return path.join(zapretBundleDir(), RESULTS_FILENAME)
}

export function getStrategyTestResults(): StrategyTestReport | null {
  if (lastReport) return lastReport
  try {
    const p = resultsPath()
    if (existsSync(p)) {
      lastReport = JSON.parse(readFileSync(p, 'utf-8')) as StrategyTestReport
      return lastReport
    }
  } catch { /* ignore */ }
  return null
}

async function probeHost(url: string): Promise<boolean> {
  return new Promise((resolve) => {
    const controller = new AbortController()
    const timer = setTimeout(() => { controller.abort(); resolve(false) }, PROBE_TIMEOUT_MS)
    fetch(url, { signal: controller.signal, method: 'HEAD', redirect: 'follow' })
      .then((r) => { clearTimeout(timer); resolve(r.status > 0) })
      .catch(() => { clearTimeout(timer); resolve(false) })
  })
}

async function testStrategy(
  strategyFile: string,
  bundle: string
): Promise<StrategyTestResult> {
  const winwsPath = path.join(bundle, 'bin', 'winws.exe')
  if (!existsSync(winwsPath)) {
    return { passed: false, okCount: 0, totalCount: HTTP_TARGETS.length, score: 0, tested: true }
  }

  // Read strategy args from the .bat file
  let args: string[] = []
  try {
    const batContent = readFileSync(path.join(bundle, strategyFile), 'utf-8')
    const match = batContent.match(/winws\.exe\s+(.+)/i)
    if (match) {
      args = match[1].trim().split(/\s+/).filter(Boolean)
    }
  } catch { /* skip */ }

  const proc: ChildProcess = spawn(winwsPath, args, {
    windowsHide: true,
    cwd: bundle
  })

  // Wait for warmup
  await new Promise((r) => setTimeout(r, STRATEGY_WARMUP_MS))

  let okCount = 0
  for (const target of HTTP_TARGETS) {
    const ok = await probeHost(target)
    if (ok) okCount++
  }

  // Kill the process
  try {
    if (proc.pid) {
      const kill = spawn('taskkill.exe', ['/F', '/T', '/PID', String(proc.pid)], { windowsHide: true })
      await new Promise((r) => { kill.on('exit', r); kill.on('error', r) })
    }
  } catch { /* noop */ }

  const score = okCount / HTTP_TARGETS.length
  return {
    passed: score >= PASS_THRESHOLD,
    okCount,
    totalCount: HTTP_TARGETS.length,
    score,
    tested: true
  }
}

export function isStrategyTestRunning(): boolean {
  return runningPromise !== null
}

export async function runStrategyTests(): Promise<StrategyTestReport> {
  if (runningPromise) return runningPromise

  const startedAt = Date.now()
  runningPromise = (async () => {
    const bundle = zapretBundleDir()
    if (!existsSync(bundle)) throw new Error(mt('zapret.errNoBundle'))

    const strategies = listStrategies()
    if (strategies.length === 0) throw new Error(mt('zapret.errNoStrategies'))

    const report: StrategyTestReport = {
      ranAt: startedAt,
      durationMs: 0,
      results: {}
    }

    broadcast('zapret:testProgress', { phase: 'starting', current: 0, total: strategies.length })

    for (let i = 0; i < strategies.length; i++) {
      const s = strategies[i]
      broadcast('zapret:testProgress', {
        phase: 'testing',
        current: i + 1,
        total: strategies.length,
        strategy: s.file
      })

      try {
        report.results[s.file] = await testStrategy(s.file, bundle)
      } catch {
        report.results[s.file] = { passed: false, okCount: 0, totalCount: HTTP_TARGETS.length, score: 0, tested: true }
      }
    }

    report.durationMs = Date.now() - startedAt

    // Find best strategy
    let best: string | undefined
    let bestScore = 0
    for (const [file, res] of Object.entries(report.results)) {
      if (res.score > bestScore) {
        bestScore = res.score
        best = file
      }
    }
    report.bestStrategy = best

    // Persist results
    try {
      writeFileSync(resultsPath(), JSON.stringify(report, null, 2), 'utf-8')
    } catch { /* ignore */ }

    lastReport = report
    broadcast('zapret:testProgress', { phase: 'completed', report })
    return report
  })()

  runningPromise.finally(() => { runningPromise = null })
  return runningPromise
}
