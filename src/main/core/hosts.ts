import { readFileSync, writeFileSync, copyFileSync, existsSync } from 'fs'
import { promises as dns } from 'dns'
import { createConnection } from 'net'
import { BrowserWindow } from 'electron'
import { systemHostsPath, hostsBackupPath } from '../utils/dirs'

const MARKER_BEGIN = '# Underworld BEGIN'
const MARKER_END = '# Underworld END'

function broadcast(channel: string, ...args: unknown[]): void {
  for (const w of BrowserWindow.getAllWindows()) {
    if (!w.isDestroyed()) w.webContents.send(channel, ...args)
  }
}

function log(type: ControllerLog['type'], payload: string): void {
  broadcast('log', {
    time: Date.now(),
    type,
    source: 'hosts',
    payload
  } satisfies ControllerLog)
}

export interface HostsStatus {
  active: boolean
  entries: string[]
  backupExists: boolean
}

export function getHostsStatus(): HostsStatus {
  try {
    const content = readFileSync(systemHostsPath(), 'utf-8')
    const beginIdx = content.indexOf(MARKER_BEGIN)
    const endIdx = content.indexOf(MARKER_END)
    if (beginIdx === -1 || endIdx === -1) {
      return { active: false, entries: [], backupExists: existsSync(hostsBackupPath()) }
    }
    const block = content.slice(beginIdx + MARKER_BEGIN.length, endIdx).trim()
    const entries = block.split('\n').filter((l) => l.trim() && !l.startsWith('#'))
    return { active: entries.length > 0, entries, backupExists: existsSync(hostsBackupPath()) }
  } catch {
    return { active: false, entries: [], backupExists: false }
  }
}

export async function applyHostsEntries(entries: string[]): Promise<void> {
  const hostsPath = systemHostsPath()
  const content = readFileSync(hostsPath, 'utf-8')

  // Backup original hosts file
  if (!existsSync(hostsBackupPath())) {
    copyFileSync(hostsPath, hostsBackupPath())
    log('info', 'hosts file backed up')
  }

  // Remove existing Underworld block
  let cleaned = content
  const beginIdx = cleaned.indexOf(MARKER_BEGIN)
  const endIdx = cleaned.indexOf(MARKER_END)
  if (beginIdx !== -1 && endIdx !== -1) {
    cleaned = cleaned.slice(0, beginIdx) + cleaned.slice(endIdx + MARKER_END.length)
  }

  // Build new block
  const block = [MARKER_BEGIN, ...entries, MARKER_END].join('\n')

  // Append new block
  const newContent = cleaned.trimEnd() + '\n\n' + block + '\n'
  writeFileSync(hostsPath, newContent, 'utf-8')
  log('info', `hosts updated: ${entries.length} entries applied`)
}

export async function removeHostsEntries(): Promise<void> {
  const hostsPath = systemHostsPath()
  const content = readFileSync(hostsPath, 'utf-8')

  const beginIdx = content.indexOf(MARKER_BEGIN)
  const endIdx = content.indexOf(MARKER_END)
  if (beginIdx === -1 || endIdx === -1) {
    log('info', 'no Underworld block found in hosts')
    return
  }

  const cleaned = content.slice(0, beginIdx) + content.slice(endIdx + MARKER_END.length)
  writeFileSync(hostsPath, cleaned, 'utf-8')
  log('info', 'Underworld block removed from hosts')
}

export async function restoreHostsBackup(): Promise<void> {
  const backup = hostsBackupPath()
  if (!existsSync(backup)) {
    throw new Error('No hosts backup found')
  }
  copyFileSync(backup, systemHostsPath())
  log('info', 'hosts restored from backup')
}

/**
 * Разрешает домены в реальные IP и проверяет, что по 443 кто-то отвечает.
 *
 * Раньше сюда подставлялся 127.0.0.1 — это блокировало сайт, а не помогало
 * обходу. Теперь: DoH (Cloudflare/Google) → системный DNS → TCP-проверка.
 * Если ни один адрес не отвечает, домен пропускается, а не блокируется.
 */
const DOMAIN_RE = /^(?=.{1,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i
const IPV4_RE = /^\d{1,3}(?:\.\d{1,3}){3}$/

function normalizeDomain(value: string): string {
  return String(value || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '').replace(/\.$/, '')
}

async function dohLookup(domain: string): Promise<string[]> {
  const endpoints = [
    'https://cloudflare-dns.com/dns-query?name=' + encodeURIComponent(domain) + '&type=A',
    'https://dns.google/resolve?name=' + encodeURIComponent(domain) + '&type=A'
  ]
  for (const url of endpoints) {
    try {
      const res = await fetch(url, {
        headers: { accept: 'application/dns-json' },
        signal: AbortSignal.timeout(4000)
      })
      if (!res.ok) continue
      const data = (await res.json()) as { Answer?: { type?: number; data?: string }[] }
      const ips = (data.Answer || [])
        .filter((a) => a.type === 1 && typeof a.data === 'string' && IPV4_RE.test(a.data))
        .map((a) => String(a.data))
      if (ips.length) return ips
    } catch {
      /* следующий резолвер */
    }
  }
  return []
}

async function systemLookup(domain: string): Promise<string[]> {
  try {
    const ips = await dns.resolve4(domain)
    return ips.filter((ip) => IPV4_RE.test(ip))
  } catch {
    return []
  }
}

function portReachable(ip: string, port = 443, timeoutMs = 1800): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = createConnection({ host: ip, port })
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

async function resolveWorkingIp(domain: string): Promise<string | null> {
  const candidates = [...(await dohLookup(domain)), ...(await systemLookup(domain))]
  const unique = [...new Set(candidates)]
  for (const ip of unique.slice(0, 6)) {
    if (await portReachable(ip)) return ip
  }
  return null
}

/**
 * Резолвит домены параллельно, порциями: 60 доменов по одному — это минуты,
 * а пользователь в это время смотрит на кнопку «Применить».
 */
async function mapLimited<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length)
  let next = 0
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const index = next++
      out[index] = await fn(items[index])
    }
  })
  await Promise.all(workers)
  return out
}

export async function generateHostsEntries(domains: string[], targetIp?: string): Promise<string[]> {
  const manual = String(targetIp || '').trim()
  if (manual && !IPV4_RE.test(manual)) {
    throw new Error('Некорректный IP для hosts: ' + manual)
  }

  const names = new Set<string>()
  for (const raw of domains.slice(0, 60)) {
    const domain = normalizeDomain(raw)
    if (!DOMAIN_RE.test(domain)) continue
    names.add(domain)
    if (!domain.startsWith('www.')) names.add('www.' + domain)
  }

  const list = [...names]
  const resolved = await mapLimited(list, 8, (domain) => (manual ? Promise.resolve(manual) : resolveWorkingIp(domain)))
  const entries: string[] = []
  resolved.forEach((ip, index) => {
    if (!ip) {
      log('warn', 'hosts: ' + list[index] + ' не разрешился в рабочий IP — пропущен')
      return
    }
    entries.push(ip + ' ' + list[index])
  })
  return entries
}
