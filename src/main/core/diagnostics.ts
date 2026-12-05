import { execFile } from 'child_process'
import { existsSync } from 'fs'
import { writeFile } from 'fs/promises'
import { app, BrowserWindow, dialog } from 'electron'
import { tgwsBinaryPath, zapretBinaryPath, warpBinaryPath } from '../utils/dirs'
import { appLog } from '../utils/app-logger'
import { mt } from '../utils/i18n'
import { requirePro } from './license'
import { addDiagnosticsHistory } from './diagnostics-history'

export interface DiagResult {
  name: string
  status: 'ok' | 'warn' | 'fail'
  detail: string
}

export interface DiagnosticsReport {
  binaries: DiagResult[]
  dns: DiagResult[]
  connectivity: DiagResult[]
  system: DiagResult[]
}

function run(cmd: string, args: string[], timeoutMs: number): Promise<{ code: number; stdout: string; stderr: string }> {
  return new Promise((resolve) => {
    execFile(cmd, args, { timeout: timeoutMs, windowsHide: true }, (error, stdout, stderr) => {
      const code = error && typeof (error as { code?: number }).code === 'number' ? Number((error as { code?: number }).code) : error ? 1 : 0
      resolve({ code, stdout: String(stdout ?? ''), stderr: String(stderr ?? '') })
    })
  })
}

export interface BinaryStatus {
  name: string
  path: string
  installed: boolean
}

/** Наличие трёх бинарников без сетевых проверок — для главного экрана. */
export function getBinaryStatus(): BinaryStatus[] {
  return [
    { name: 'TG WS Proxy', path: tgwsBinaryPath() },
    { name: 'Zapret (winws/winws2)', path: zapretBinaryPath() },
    { name: 'WARP+', path: warpBinaryPath() }
  ].map((b) => ({ ...b, installed: existsSync(b.path) }))
}

function checkBinary(name: string, path: string): DiagResult {
  if (existsSync(path)) {
    return { name, status: 'ok', detail: path }
  }
  return { name, status: 'fail', detail: mt('diag.notFound', { path }) }
}

async function checkDns(server: string, domain: string): Promise<DiagResult> {
  const label = `DNS ${server} → ${domain}`
  const started = Date.now()
  const { code, stdout, stderr } = await run('nslookup', [domain, server], 5000)
  const elapsed = Date.now() - started
  const output = `${stdout}\n${stderr}`
  if (code !== 0) {
    return { name: label, status: 'fail', detail: stderr.trim().split('\n').slice(-1)[0] || mt('diag.noResponse') }
  }
  // Ответ nslookup всегда содержит строку Address с IP; если её нет — сервер не разрешил имя.
  if (!/\b\d{1,3}(\.\d{1,3}){3}\b/.test(output) || /can't find|не удалось/i.test(output)) {
    return { name: label, status: 'warn', detail: mt('diag.noAnswer') }
  }
  return { name: label, status: 'ok', detail: `${elapsed}ms` }
}

async function checkConnectivity(url: string, timeoutMs = 6000): Promise<DiagResult> {
  const started = Date.now()
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(timeoutMs), redirect: 'follow' })
    const elapsed = Date.now() - started
    // 403/404 — это тоже признак живого соединения: DNS и TCP работают.
    if (res.status >= 500) {
      return { name: url, status: 'warn', detail: `HTTP ${res.status}, ${elapsed}ms` }
    }
    return { name: url, status: 'ok', detail: `HTTP ${res.status}, ${elapsed}ms` }
  } catch (e) {
    const reason = e instanceof Error && e.name === 'TimeoutError' ? mt('diag.timeout') : String(e)
    return { name: url, status: 'fail', detail: reason }
  }
}

/**
 * Реальная проверка прав: «net session» доступен только elevated-процессу.
 * Раньше здесь стояло безусловное ok с текстом «Проверка через elevation»,
 * то есть страница диагностики всегда утверждала, что права есть.
 */
async function checkAdmin(): Promise<DiagResult> {
  if (process.platform !== 'win32') {
    return { name: mt('diag.admin'), status: 'warn', detail: mt('diag.adminWindows') }
  }
  const { code } = await run('net', ['session'], 4000)
  if (code === 0) {
    return { name: mt('diag.admin'), status: 'ok', detail: mt('diag.adminElevated') }
  }
  return {
    name: mt('diag.admin'),
    status: 'warn',
    detail: mt('diag.adminNormal')
  }
}

async function checkLocalPort(port: number, name: string): Promise<DiagResult> {
  const started = Date.now()
  try {
    const res = await fetch(`http://127.0.0.1:${port}/`, { signal: AbortSignal.timeout(1500) })
    return { name, status: 'ok', detail: mt('diag.portOpen', { port, status: res.status, ms: Date.now() - started }) }
  } catch (e) {
    const refused = e instanceof TypeError || (e instanceof Error && /fetch failed|ECONNREFUSED/i.test(e.message))
    return {
      name,
      status: 'warn',
      detail: refused ? mt('diag.portClosed', { port }) : String(e)
    }
  }
}

/** Pro: сохраняет уже полученный отчёт в JSON. Ключи и конфиг не экспортируются. */
export async function exportDiagnosticsReport(report: DiagnosticsReport): Promise<string | null> {
  await requirePro('diagnostics-export')

  const clean = (items: DiagResult[]): DiagResult[] =>
    (Array.isArray(items) ? items : []).slice(0, 100).map((item) => ({
      name: String(item?.name ?? '').slice(0, 300),
      status: item?.status === 'ok' || item?.status === 'warn' || item?.status === 'fail' ? item.status : 'warn',
      detail: String(item?.detail ?? '').slice(0, 1000)
    }))

  const safeReport: DiagnosticsReport = {
    binaries: clean(report?.binaries),
    dns: clean(report?.dns),
    connectivity: clean(report?.connectivity),
    system: clean(report?.system)
  }

  const win = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0]
  const options = {
    title: mt('diag.exportDialogTitle'),
    defaultPath: `underworld-diagnostics-${new Date().toISOString().slice(0, 10)}.json`,
    filters: [{ name: 'JSON', extensions: ['json'] }]
  }
  const result = win ? await dialog.showSaveDialog(win, options) : await dialog.showSaveDialog(options)
  if (result.canceled || !result.filePath) return null

  const payload = {
    app: 'Underworld',
    version: app.getVersion(),
    exportedAt: new Date().toISOString(),
    platform: `${process.platform}-${process.arch}`,
    report: safeReport
  }
  await writeFile(result.filePath, JSON.stringify(payload, null, 2), 'utf8')
  appLog('info', `Диагностика экспортирована: ${result.filePath}`)
  return result.filePath
}

export async function runDiagnostics(): Promise<DiagnosticsReport> {
  const started = Date.now()
  appLog('info', 'Запуск диагностики…')

  const binaries = [
    checkBinary('TG WS Proxy', tgwsBinaryPath()),
    checkBinary('Zapret (winws)', zapretBinaryPath()),
    checkBinary('WARP+', warpBinaryPath())
  ]

  // Проверки идут параллельно: последовательные nslookup и запросы к сайтам
  // растягивали один прогон до полуминуты.
  const [dns, connectivity, admin, localPort] = await Promise.all([
    Promise.all([
      checkDns('8.8.8.8', 'google.com'),
      checkDns('1.1.1.1', 'cloudflare.com'),
      checkDns('127.0.0.1', 'google.com')
    ]),
    Promise.all([
      checkConnectivity('https://discord.com'),
      checkConnectivity('https://www.youtube.com'),
      checkConnectivity('https://api.telegram.org')
    ]),
    checkAdmin(),
    checkLocalPort(1443, mt('diag.portName', { port: 1443 }))
  ])

  const system: DiagResult[] = [
    { name: mt('diag.platform'), status: 'ok', detail: `${process.platform}-${process.arch} (Node ${process.version})` },
    { name: 'Electron', status: 'ok', detail: process.versions.electron || 'unknown' },
    admin,
    localPort
  ]

  const result: DiagnosticsReport = { binaries, dns, connectivity, system }
  try {
    await addDiagnosticsHistory(result, Date.now() - started)
  } catch (error) {
    // История — вспомогательная функция: сбой записи не должен скрывать отчёт.
    appLog('warn', `Не удалось сохранить историю диагностики: ${String(error)}`)
  }
  appLog('info', 'Диагностика завершена')

  return result
}
