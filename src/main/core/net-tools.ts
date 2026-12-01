import { execFile } from 'child_process'
import { Resolver } from 'dns/promises'
import { connect } from 'net'
import { networkInterfaces } from 'os'
import { appLog } from '../utils/app-logger'

export interface PortCheckResult {
  ok: boolean
  host: string
  port: number
  ip?: string
  latencyMs?: number
  error?: string
}

export interface TraceHop {
  n: number
  ip?: string
  latencyMs?: number
  raw: string
}

export interface TraceResult {
  ok: boolean
  host: string
  hops: TraceHop[]
  error?: string
}

export type DnsRecordType = 'A' | 'AAAA' | 'CNAME' | 'MX' | 'TXT' | 'NS'

export interface DnsLookupResult {
  ok: boolean
  name: string
  type: DnsRecordType
  server: string
  latencyMs: number
  records: string[]
  error?: string
}

export interface ExitInfo {
  ok: boolean
  ip?: string
  loc?: string
  colo?: string
  warp?: string
  tls?: string
  latencyMs?: number
  error?: string
}

const DNS_TYPES: DnsRecordType[] = ['A', 'AAAA', 'CNAME', 'MX', 'TXT', 'NS']

/** Имена и IP — только безопасный набор символов; execFile не идёт через shell, но лишнее не пропускаем. */
function cleanHost(value: string): string {
  const host = String(value ?? '').trim()
  if (!/^[a-zA-Z0-9._:\-]{1,253}$/.test(host)) throw new Error('INVALID_HOST')
  return host
}

function cleanPort(value: number): number {
  const port = Math.trunc(Number(value))
  if (!Number.isFinite(port) || port < 1 || port > 65535) throw new Error('INVALID_PORT')
  return port
}

function cleanDnsName(value: string): string {
  const name = String(value ?? '').trim().replace(/\.$/, '')
  if (!/^[a-zA-Z0-9._\-]{1,253}$/.test(name) || name.includes('..')) throw new Error('INVALID_NAME')
  return name
}

function parseTrace(text: string): Record<string, string> {
  const map: Record<string, string> = {}
  for (const line of text.split(/\r?\n/)) {
    const idx = line.indexOf('=')
    if (idx > 0) map[line.slice(0, idx)] = line.slice(idx + 1).trim()
  }
  return map
}

/** TCP-проверка порта: не ICMP, а реальное соединение с таймаутом. */
export function checkPort(host: string, port: number): Promise<PortCheckResult> {
  return new Promise((resolve) => {
    let targetHost: string
    let targetPort: number
    try {
      targetHost = cleanHost(host)
      targetPort = cleanPort(port)
    } catch (e) {
      resolve({ ok: false, host: String(host), port: Number(port), error: e instanceof Error ? e.message : String(e) })
      return
    }
    const started = Date.now()
    const socket = connect({ host: targetHost, port: targetPort })
    let settled = false
    const finish = (result: PortCheckResult): void => {
      if (settled) return
      settled = true
      socket.destroy()
      resolve(result)
    }
    socket.setTimeout(6000)
    socket.once('connect', () => {
      finish({ ok: true, host: targetHost, port: targetPort, ip: socket.remoteAddress, latencyMs: Date.now() - started })
    })
    socket.once('timeout', () => finish({ ok: false, host: targetHost, port: targetPort, error: 'TIMEOUT' }))
    socket.once('error', (e: NodeJS.ErrnoException) => {
      finish({ ok: false, host: targetHost, port: targetPort, error: e.code || e.message })
    })
  })
}

function run(cmd: string, args: string[], timeoutMs: number): Promise<{ code: number; stdout: string; stderr: string }> {
  return new Promise((resolve) => {
    execFile(cmd, args, { timeout: timeoutMs, windowsHide: true }, (error, stdout, stderr) => {
      const code = error && typeof (error as { code?: number }).code === 'number' ? Number((error as { code?: number }).code) : error ? 1 : 0
      resolve({ code, stdout: String(stdout ?? ''), stderr: String(stderr ?? '') })
    })
  })
}

/** Парсер вывода tracert/traceroute: звёздочки и `<1 ms` не роняют разбор. */
export function parseTraceroute(text: string): TraceHop[] {
  const hops: TraceHop[] = []
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^\s*(\d{1,2})\s+(.*)$/)
    if (!m) continue
    const raw = m[2].trim()
    const times = Array.from(raw.matchAll(/(?:<\s*)?(\d+)\s*(?:ms|мс)/gi)).map((x) => Number(x[1]))
    const ip = raw.match(/\b(?:\d{1,3}\.){3}\d{1,3}\b|\b[0-9a-f]{1,4}(?::[0-9a-f]{0,4}){2,7}\b/i)?.[0]
    hops.push({
      n: Number(m[1]),
      ip,
      latencyMs: times.length > 0 ? Math.round(times.reduce((a, b) => a + b, 0) / times.length) : undefined,
      raw: raw.slice(0, 160)
    })
  }
  return hops.filter((hop) => hop.ip || /\*/.test(hop.raw)).slice(0, 16)
}

export async function traceRoute(host: string): Promise<TraceResult> {
  const target = cleanHost(host)
  appLog('info', `Трассировка: ${target}`)
  const args = process.platform === 'win32'
    ? ['-d', '-h', '15', '-w', '700', target]
    : ['-n', '-m', '15', '-w', '1', target]
  const { code, stdout, stderr } = await run(process.platform === 'win32' ? 'tracert' : 'traceroute', args, 30000)
  const hops = parseTraceroute(`${stdout}\n${stderr}`)
  if (hops.length === 0) {
    return { ok: false, host: target, hops, error: code === 0 ? 'EMPTY' : stderr.trim().split('\n').slice(-1)[0] || `EXIT_${code}` }
  }
  return { ok: true, host: target, hops }
}

export async function dnsLookup(name: string, type: DnsRecordType, server = ''): Promise<DnsLookupResult> {
  const started = Date.now()
  let target: string
  let recordType: DnsRecordType
  try {
    target = cleanDnsName(name)
    recordType = DNS_TYPES.includes(type) ? type : 'A'
  } catch (e) {
    return { ok: false, name: String(name), type: 'A', server, latencyMs: 0, records: [], error: e instanceof Error ? e.message : String(e) }
  }
  const resolver = new Resolver({ timeout: 4500, tries: 1 })
  if (server) {
    if (!/^(?:\d{1,3}\.){3}\d{1,3}$|^[0-9a-f:]{3,45}$/i.test(server)) {
      return { ok: false, name: target, type: recordType, server, latencyMs: 0, records: [], error: 'INVALID_SERVER' }
    }
    resolver.setServers([server])
  }
  try {
    let records: string[] = []
    switch (recordType) {
      case 'A': records = await resolver.resolve4(target); break
      case 'AAAA': records = await resolver.resolve6(target); break
      case 'CNAME': records = await resolver.resolveCname(target); break
      case 'NS': records = await resolver.resolveNs(target); break
      case 'MX': records = (await resolver.resolveMx(target)).map((x) => `${x.priority} ${x.exchange}`); break
      case 'TXT': records = (await resolver.resolveTxt(target)).map((chunks) => chunks.join('')); break
    }
    const latencyMs = Date.now() - started
    appLog('info', `DNS ${recordType} ${target} → ${records.length} записей (${latencyMs}ms)`)
    return { ok: records.length > 0, name: target, type: recordType, server: server || 'system', latencyMs, records: records.slice(0, 20), error: records.length ? undefined : 'NO_RECORDS' }
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code || (e instanceof Error ? e.message : String(e))
    return { ok: false, name: target, type: recordType, server: server || 'system', latencyMs: Date.now() - started, records: [], error: code }
  }
}

/** Публичный выход без прокси: IP, страна loc и colo — та же метрика, что и в туннеле. */
export async function getExitInfo(): Promise<ExitInfo> {
  const started = Date.now()
  try {
    const res = await fetch('https://cloudflare.com/cdn-cgi/trace', { signal: AbortSignal.timeout(8000) })
    if (!res.ok) return { ok: false, error: `HTTP ${res.status}` }
    const map = parseTrace(await res.text())
    if (!map.ip) return { ok: false, error: 'NO_IP' }
    return {
      ok: true,
      ip: map.ip,
      loc: map.loc,
      colo: map.colo,
      warp: map.warp,
      tls: map.tls,
      latencyMs: Date.now() - started
    }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) }
  }
}

export interface NetInterfaceInfo {
  name: string
  address: string
  family: 'IPv4' | 'IPv6'
  mac: string
  cidr?: string
}

/** Локальные адреса машины — без внешних запросов и без прав администратора. */
export function listInterfaces(): NetInterfaceInfo[] {
  const out: NetInterfaceInfo[] = []
  for (const [name, addresses] of Object.entries(networkInterfaces())) {
    for (const address of addresses ?? []) {
      if (address.internal) continue
      if (address.address.startsWith('fe80:')) continue
      if (/pseudo-interface|teredo|isatap/i.test(name)) continue
      out.push({
        name,
        address: address.address,
        family: address.family === 'IPv4' ? 'IPv4' : 'IPv6',
        mac: address.mac,
        cidr: address.cidr ?? undefined
      })
    }
  }
  return out.sort((a, b) => {
    if (a.family !== b.family) return a.family === 'IPv4' ? -1 : 1
    return a.name.localeCompare(b.name)
  })
}

export interface SpeedResult {
  ok: boolean
  mbps?: number
  bytes?: number
  latencyMs?: number
  error?: string
}

/**
 * Скорость загрузки с speed.cloudflare.com: 5 МБ, один поток.
 * Это не синтетический рейтинг, а честная выборка с ближайшего узла.
 */
export async function speedTest(): Promise<SpeedResult> {
  const bytes = 5_000_000
  const started = Date.now()
  try {
    const res = await fetch(`https://speed.cloudflare.com/__down?bytes=${bytes}`, {
      signal: AbortSignal.timeout(30_000)
    })
    if (!res.ok) return { ok: false, error: `HTTP ${res.status}` }
    const body = await res.arrayBuffer()
    const latencyMs = Math.max(1, Date.now() - started)
    const mbps = Math.round(((body.byteLength * 8) / 1_000_000 / (latencyMs / 1000)) * 10) / 10
    appLog('info', `speed: ${mbps} Mbps (${body.byteLength} B, ${latencyMs}ms)`)
    return { ok: true, mbps, bytes: body.byteLength, latencyMs }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) }
  }
}
