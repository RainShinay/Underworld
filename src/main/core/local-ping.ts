/**
 * Локальный замер RTT до сервиса игры.
 *
 * Это TCP-рукопожатие с этого компьютера, а не пинг игрового матча: сервер не
 * участвует, ключ Pro не нужен, адрес уходит только в собственный сокет.
 * Один замер — одно подключение; разброс между замерами и есть джиттер.
 */
import { connect } from 'node:net'


export interface LocalPingSample {
  latencyMs: number | null
  error?: string
}

export interface LocalPingResult {
  host: string
  port: number
  reachable: boolean
  latencyMs: number | null
  jitterMs: number | null
  samples: Array<number | null>
  measuredAt: string
}

const DEFAULT_SAMPLES = 3
const DEFAULT_TIMEOUT_MS = 2000

export function normalizePingTarget(host: unknown, port: unknown): { host: string; port: number } {
  const value = String(host ?? '').trim().toLowerCase()
  if (!/^[a-z0-9.-]{1,253}$/.test(value) || value.startsWith('.') || value.endsWith('.') || value.includes('..')) {
    throw new Error('PING_BAD_HOST')
  }
  const number = Number(port)
  if (!Number.isInteger(number) || number < 1 || number > 65535) throw new Error('PING_BAD_PORT')
  return { host: value, port: number }
}

export function measureTcpOnce(host: string, port: number, timeoutMs = DEFAULT_TIMEOUT_MS): Promise<LocalPingSample> {
  return new Promise((resolve) => {
    const started = process.hrtime.bigint()
    const socket = connect({ host, port })
    let settled = false
    const finish = (sample: LocalPingSample): void => {
      if (settled) return
      settled = true
      socket.removeAllListeners()
      socket.destroy()
      resolve(sample)
    }
    const timer = setTimeout(() => finish({ latencyMs: null, error: 'TIMEOUT' }), timeoutMs)
    socket.once('connect', () => {
      const elapsed = Number(process.hrtime.bigint() - started) / 1e6
      clearTimeout(timer)
      finish({ latencyMs: Math.max(1, Math.round(elapsed)) })
    })
    socket.once('error', (error: Error & { code?: string }) => {
      clearTimeout(timer)
      finish({ latencyMs: null, error: error.code || error.message })
    })
  })
}

export async function pingHostLocal(
  host: string,
  port: number,
  options: { samples?: number; timeoutMs?: number } = {}
): Promise<LocalPingResult> {
  const total = Math.min(10, Math.max(1, Math.trunc(options.samples ?? DEFAULT_SAMPLES)))
  const timeoutMs = Math.min(10000, Math.max(250, Math.trunc(options.timeoutMs ?? DEFAULT_TIMEOUT_MS)))
  const target = normalizePingTarget(host, port)
  const samples: Array<number | null> = []
  for (let index = 0; index < total; index += 1) {
    const sample = await measureTcpOnce(target.host, target.port, timeoutMs)
    samples.push(sample.latencyMs)
  }
  const valid = samples.filter((value): value is number => typeof value === 'number' && value > 0)
  if (!valid.length) {
    return {
      host: target.host,
      port: target.port,
      reachable: false,
      latencyMs: null,
      jitterMs: null,
      samples,
      measuredAt: new Date().toISOString()
    }
  }
  const latencyMs = Math.round(valid.reduce((sum, value) => sum + value, 0) / valid.length)
  const jitterMs = valid.length > 1 ? Math.round(Math.max(...valid) - Math.min(...valid)) : 0
  return {
    host: target.host,
    port: target.port,
    reachable: true,
    latencyMs,
    jitterMs,
    samples,
    measuredAt: new Date().toISOString()
  }
}
