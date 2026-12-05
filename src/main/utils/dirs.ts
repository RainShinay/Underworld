import { is } from '@electron-toolkit/utils'
import { existsSync } from 'fs'
import { app } from 'electron'
import path from 'path'

export const homeDir = app.getPath('home')

export function isPortable(): boolean {
  return existsSync(path.join(exeDir(), 'PORTABLE'))
}

export function dataDir(): string {
  if (isPortable()) {
    return path.join(exeDir(), 'data')
  }
  return app.getPath('userData')
}

export function exeDir(): string {
  return path.dirname(exePath())
}

export function exePath(): string {
  return app.getPath('exe')
}

export function resourcesDir(): string {
  if (is.dev) {
    const root = path.join(__dirname, '../..')
    return path.join(root, 'resources')
  }
  if (app.getAppPath().endsWith('asar')) {
    return process.resourcesPath
  }
  return path.join(app.getAppPath(), 'resources')
}

export function themesDir(): string {
  return path.join(dataDir(), 'themes')
}

export function appConfigPath(): string {
  return path.join(dataDir(), 'config.yaml')
}

export function configSnapshotsPath(): string {
  return path.join(dataDir(), 'config-snapshots.json')
}

export function diagnosticsHistoryPath(): string {
  return path.join(dataDir(), 'diagnostics-history.json')
}

export function logDir(): string {
  return path.join(dataDir(), 'logs')
}

export function logPath(): string {
  const date = new Date()
  const name = `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`
  return path.join(logDir(), `${name}.log`)
}

export function runtimeDir(): string {
  return path.join(dataDir(), 'runtime')
}

// ---- TG WS Proxy ----

export function tgwsRuntimeDir(): string {
  return path.join(runtimeDir(), 'tgws')
}

export function tgwsBinaryPath(): string {
  const rtDir = tgwsRuntimeDir()
  const candidates = ['TgWsProxy_windows_7_64bit.exe', 'TgWsProxy_windows.exe']
  for (const name of candidates) {
    const p = path.join(rtDir, name)
    if (existsSync(p)) return p
  }
  for (const name of candidates) {
    const p = path.join(resourcesDir(), 'tgws', name)
    if (existsSync(p)) return p
  }
  // Return default path even if missing (caller will show error)
  return path.join(rtDir, 'TgWsProxy_windows_7_64bit.exe')
}

// ---- Zapret ----

export function zapretRuntimeDir(): string {
  return path.join(runtimeDir(), 'zapret')
}

export function zapretBundleDir(): string {
  const rt = zapretRuntimeDir()
  if (existsSync(path.join(rt, 'general.bat'))) return rt
  return path.join(resourcesDir(), 'zapret')
}

export function zapretBinaryPath(): string {
  const dir = path.join(zapretBundleDir(), 'bin')
  for (const name of ['winws.exe', 'winws2.exe']) {
    const candidate = path.join(dir, name)
    if (existsSync(candidate)) return candidate
  }
  return path.join(dir, 'winws.exe')
}

// ---- WARP ----

export function warpRuntimeDir(): string {
  return path.join(runtimeDir(), 'warp')
}

export function warpBinaryPath(): string {
  const rt = path.join(warpRuntimeDir(), 'warp-plus.exe')
  if (existsSync(rt)) return rt
  return path.join(resourcesDir(), 'warp', 'warp-plus.exe')
}

// ---- Hosts ----

export function hostsBackupPath(): string {
  return path.join(dataDir(), 'hosts.backup')
}

export function systemHostsPath(): string {
  return path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'drivers', 'etc', 'hosts')
}