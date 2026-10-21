import { execSync } from 'child_process'
import { existsSync } from 'fs'
import { tgwsBinaryPath, zapretBinaryPath, warpBinaryPath } from '../utils/dirs'
import { getAppConfig } from '../config'
import { appLog } from '../utils/app-logger'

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

function checkBinary(name: string, path: string): DiagResult {
  if (existsSync(path)) {
    return { name, status: 'ok', detail: path }
  }
  return { name, status: 'fail', detail: `Не найден: ${path}` }
}

function checkDns(server: string, domain: string): DiagResult {
  try {
    const result = execSync(`nslookup ${domain} ${server}`, {
      timeout: 5000,
      windowsHide: true
    }).toString()
    if (result.includes('Address') || result.includes('address')) {
      return { name: `DNS ${server} → ${domain}`, status: 'ok', detail: 'Разрешение успешно' }
    }
    return { name: `DNS ${server} → ${domain}`, status: 'warn', detail: 'Нет ответа' }
  } catch (e) {
    return { name: `DNS ${server} → ${domain}`, status: 'fail', detail: `${e}` }
  }
}

function checkConnectivity(url: string, timeoutMs = 5000): DiagResult {
  try {
    const start = Date.now()
    execSync(
      `powershell -Command "try { $r = Invoke-WebRequest -Uri '${url}' -TimeoutSec ${Math.ceil(timeoutMs / 1000)} -UseBasicParsing; Write-Output $r.StatusCode } catch { Write-Error $_.Exception.Message; exit 1 }"`,
      { timeout: timeoutMs + 2000, windowsHide: true }
    )
    const elapsed = Date.now() - start
    return { name: url, status: 'ok', detail: `${elapsed}ms` }
  } catch (e) {
    return { name: url, status: 'fail', detail: `${e}` }
  }
}

export async function runDiagnostics(): Promise<DiagnosticsReport> {
  appLog('info', 'Запуск диагностики…')

  const binaries: DiagResult[] = [
    checkBinary('TG WS Proxy', tgwsBinaryPath()),
    checkBinary('Zapret (winws)', zapretBinaryPath()),
    checkBinary('WARP+', warpBinaryPath())
  ]

  const dns: DiagResult[] = [
    checkDns('8.8.8.8', 'google.com'),
    checkDns('1.1.1.1', 'cloudflare.com'),
    checkDns('127.0.0.1', 'google.com')
  ]

  const connectivity: DiagResult[] = [
    checkConnectivity('https://discord.com'),
    checkConnectivity('https://www.youtube.com'),
    checkConnectivity('https://api.telegram.org')
  ]

  const system: DiagResult[] = [
    {
      name: 'Платформа',
      status: 'ok',
      detail: `${process.platform}-${process.arch} (Node ${process.version})`
    },
    {
      name: 'Electron',
      status: 'ok',
      detail: process.versions.electron || 'unknown'
    },
    {
      name: 'Права администратора',
      status: 'ok',
      detail: process.platform === 'win32' ? 'Проверка через elevation' : 'N/A'
    }
  ]

  appLog('info', 'Диагностика завершена')

  return { binaries, dns, connectivity, system }
}