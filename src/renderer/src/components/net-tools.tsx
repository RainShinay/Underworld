import React, { useEffect, useState } from 'react'
import { Activity, Check, Copy, Gauge, Globe, Loader2, MapPin, Network, Radar, Route, Server } from 'lucide-react'
import { toast } from 'sonner'
import { useT } from '@renderer/i18n'
import {
  netCheckPort,
  netDns,
  netExitInfo,
  netInterfaces,
  netSpeedTest,
  netTrace,
  type DnsLookupResult,
  type DnsRecordType,
  type ExitInfo,
  type NetInterfaceInfo,
  type PortCheckResult,
  type SpeedResult,
  type TraceResult
} from '@renderer/utils/ipc'

const DNS_TYPES: DnsRecordType[] = ['A', 'AAAA', 'CNAME', 'MX', 'TXT', 'NS']
const DNS_SERVERS = [
  { id: '', label: 'system' },
  { id: '1.1.1.1', label: 'Cloudflare 1.1.1.1' },
  { id: '8.8.8.8', label: 'Google 8.8.8.8' },
  { id: '9.9.9.9', label: 'Quad9 9.9.9.9' },
  { id: '94.140.14.14', label: 'AdGuard 94.140.14.14' }
]

function StatusPill({ ok, children }: { ok: boolean; children: React.ReactNode }): React.ReactElement {
  return <span className={'net-pill ' + (ok ? 'is-ok' : 'is-fail')}>{children}</span>
}

export function NetTools(): React.ReactElement {
  const t = useT()
  const [exit, setExit] = useState<ExitInfo | null>(null)
  const [exitBusy, setExitBusy] = useState(false)
  const [portHost, setPortHost] = useState('1.1.1.1')
  const [port, setPort] = useState('443')
  const [portResult, setPortResult] = useState<PortCheckResult | null>(null)
  const [portBusy, setPortBusy] = useState(false)
  const [dnsName, setDnsName] = useState('example.com')
  const [dnsType, setDnsType] = useState<DnsRecordType>('A')
  const [dnsServer, setDnsServer] = useState('')
  const [dnsResult, setDnsResult] = useState<DnsLookupResult | null>(null)
  const [dnsBusy, setDnsBusy] = useState(false)
  const [traceHost, setTraceHost] = useState('1.1.1.1')
  const [traceResult, setTraceResult] = useState<TraceResult | null>(null)
  const [traceBusy, setTraceBusy] = useState(false)
  const [ifaces, setIfaces] = useState<NetInterfaceInfo[] | null>(null)
  const [ifaceBusy, setIfaceBusy] = useState(false)
  const [speed, setSpeed] = useState<SpeedResult | null>(null)
  const [speedBusy, setSpeedBusy] = useState(false)
  const [ifaceCopied, setIfaceCopied] = useState(false)

  const readError = (error?: string): string => {
    if (!error) return '—'
    if (error === 'TIMEOUT') return t('net.timeout')
    if (error === 'INVALID_HOST') return t('net.invalidHost')
    if (error === 'INVALID_PORT') return t('net.invalidPort')
    if (error === 'INVALID_NAME') return t('net.invalidName')
    if (error === 'INVALID_SERVER') return t('net.invalidServer')
    if (error === 'NO_RECORDS') return t('net.noRecords')
    return error
  }

  const checkExit = async (): Promise<void> => {
    setExitBusy(true)
    try {
      setExit(await netExitInfo())
    } catch (e) {
      setExit({ ok: false, error: String(e) })
    } finally {
      setExitBusy(false)
    }
  }

  const checkPort = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault()
    setPortBusy(true)
    try {
      setPortResult(await netCheckPort(portHost.trim(), Number(port)))
    } catch (err) {
      setPortResult({ ok: false, host: portHost, port: Number(port), error: String(err) })
    } finally {
      setPortBusy(false)
    }
  }

  const lookupDns = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault()
    setDnsBusy(true)
    try {
      setDnsResult(await netDns(dnsName.trim(), dnsType, dnsServer))
    } catch (err) {
      setDnsResult({ ok: false, name: dnsName, type: dnsType, server: dnsServer || 'system', latencyMs: 0, records: [], error: String(err) })
    } finally {
      setDnsBusy(false)
    }
  }

  const trace = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault()
    setTraceBusy(true)
    setTraceResult(null)
    try {
      setTraceResult(await netTrace(traceHost.trim()))
    } catch (err) {
      setTraceResult({ ok: false, host: traceHost, hops: [], error: String(err) })
    } finally {
      setTraceBusy(false)
    }
  }

  const loadInterfaces = async (): Promise<void> => {
    setIfaceBusy(true)
    try {
      setIfaces(await netInterfaces())
    } catch (e) {
      setIfaces([])
      toast.error(String(e))
    } finally {
      setIfaceBusy(false)
    }
  }

  const runSpeed = async (): Promise<void> => {
    setSpeedBusy(true)
    setSpeed(null)
    try {
      setSpeed(await netSpeedTest())
    } catch (e) {
      setSpeed({ ok: false, error: String(e) })
    } finally {
      setSpeedBusy(false)
    }
  }

  const copyInterfaces = async (): Promise<void> => {
    if (!ifaces?.length) return
    const text = ifaces
      .map((item) => `${item.name} (${item.family}): ${item.address}${item.mac && item.mac !== '00:00:00:00:00:00' ? ` · ${item.mac}` : ''}`)
      .join('\n')
    try {
      await navigator.clipboard.writeText(text)
      setIfaceCopied(true)
      window.setTimeout(() => setIfaceCopied(false), 1600)
    } catch (e) {
      toast.error(String(e))
    }
  }

  const copyRecords = async (): Promise<void> => {
    if (!dnsResult?.records.length) return
    try {
      await navigator.clipboard.writeText(dnsResult.records.join('\n'))
      toast.success(t('net.copied'))
    } catch (e) {
      toast.error(String(e))
    }
  }

  useEffect(() => {
    void loadInterfaces()
  }, [])

  const maxHop = Math.max(1, ...(traceResult?.hops.map((h) => h.latencyMs ?? 0) ?? [0]))

  return (
    <section className="uw-panel p-5 net-tools">
      <div className="uw-panel-title">
        <Radar size={14} />
        <strong>{t('net.title')}</strong>
        <span className="net-free">{t('net.free')}</span>
        <span className="net-tools-sub">{t('net.subtitle')}</span>
      </div>

      <div className="net-tools-grid">
        <article className="net-tool">
          <header><MapPin size={13} /><b>{t('net.exit')}</b></header>
          <p>{t('net.exitHint')}</p>
          <button type="button" onClick={() => void checkExit()} disabled={exitBusy} className="btn-ghost net-action">
            {exitBusy ? <Loader2 size={13} className="animate-spin" /> : <Globe size={13} />}
            {t('net.exitCheck')}
          </button>
          {exit && !exit.ok && <p className="net-fail-line">{t('net.error', { error: readError(exit.error) })}</p>}
          {exit?.ok && (
            <div className="net-facts">
              <span>IP</span><b className="font-mono">{exit.ip ?? '—'}</b>
              <span>LOC</span><b className="font-mono">{exit.loc ?? '—'}</b>
              <span>COLO</span><b className="font-mono">{exit.colo ?? '—'}</b>
              <span>WARP</span><b className="font-mono">{exit.warp ?? '—'}</b>
              <span>RTT</span><b className="font-mono">{exit.latencyMs != null ? t('net.latency', { ms: exit.latencyMs }) : '—'}</b>
            </div>
          )}
        </article>

        <article className="net-tool">
          <header><Server size={13} /><b>{t('net.port')}</b></header>
          <p>{t('net.portHint')}</p>
          <form className="net-form" onSubmit={(e) => void checkPort(e)}>
            <label>
              <span>{t('net.portHost')}</span>
              <input value={portHost} onChange={(e) => setPortHost(e.target.value)} placeholder="1.1.1.1" className="glass-input font-mono" />
            </label>
            <label className="net-port-field">
              <span>{t('net.portPort')}</span>
              <input value={port} onChange={(e) => setPort(e.target.value.replace(/[^0-9]/g, ''))} inputMode="numeric" placeholder="443" className="glass-input font-mono" />
            </label>
            <button type="submit" disabled={portBusy} className="btn-primary net-submit">
              {portBusy ? <Loader2 size={13} className="animate-spin" /> : <Activity size={13} />}
              {t('net.check')}
            </button>
          </form>
          {portResult && (
            <div className="net-result-line">
              <StatusPill ok={portResult.ok}>{portResult.ok ? t('net.open') : t('net.closed')}</StatusPill>
              <span className="font-mono">{portResult.host}:{portResult.port}</span>
              <span className="ml-auto font-mono text-[var(--text-3)]">
                {portResult.ok && portResult.latencyMs != null ? t('net.latency', { ms: portResult.latencyMs }) : readError(portResult.error)}
              </span>
            </div>
          )}
        </article>

        <article className="net-tool">
          <header><Globe size={13} /><b>{t('net.dns')}</b></header>
          <p>{t('net.dnsHint')}</p>
          <form className="net-form" onSubmit={(e) => void lookupDns(e)}>
            <label className="net-grow">
              <span>{t('net.dnsName')}</span>
              <input value={dnsName} onChange={(e) => setDnsName(e.target.value)} placeholder="example.com" className="glass-input font-mono" />
            </label>
            <label>
              <span>{t('net.dnsType')}</span>
              <select value={dnsType} onChange={(e) => setDnsType(e.target.value as DnsRecordType)} className="glass-input net-select">
                {DNS_TYPES.map((type) => <option key={type} value={type}>{type}</option>)}
              </select>
            </label>
            <label className="net-grow">
              <span>{t('net.dnsServer')}</span>
              <select value={dnsServer} onChange={(e) => setDnsServer(e.target.value)} className="glass-input net-select">
                {DNS_SERVERS.map((s) => <option key={s.id} value={s.id}>{s.id === '' ? t('net.serverSystem') : s.label}</option>)}
              </select>
            </label>
            <button type="submit" disabled={dnsBusy} className="btn-ghost net-submit">
              {dnsBusy ? <Loader2 size={13} className="animate-spin" /> : <Globe size={13} />}
              {t('net.dnsCheck')}
            </button>
          </form>
          {dnsResult && (
            <div className="net-dns-result">
              <div className="net-result-line">
                <StatusPill ok={dnsResult.ok}>{dnsResult.ok ? t('net.records', { n: dnsResult.records.length }) : t('net.fail')}</StatusPill>
                <span className="font-mono text-[var(--text-3)]">{dnsResult.type} · {dnsResult.server} · {t('net.latency', { ms: dnsResult.latencyMs })}</span>
                {dnsResult.records.length > 0 && (
                  <button type="button" onClick={() => void copyRecords()} className="btn-ghost ml-auto !px-2 !py-1 !text-[10px]" title={t('common.copy')} aria-label={t('common.copy')}>
                    <Copy size={11} />
                  </button>
                )}
              </div>
              {dnsResult.ok ? (
                <div className="net-records">
                  {dnsResult.records.map((record, i) => <code key={record + i}>{record}</code>)}
                </div>
              ) : (
                <p className="net-fail-line">{readError(dnsResult.error)}</p>
              )}
            </div>
          )}
        </article>

        <article className="net-tool">
          <header><Route size={13} /><b>{t('net.trace')}</b></header>
          <p>{t('net.traceHint')}</p>
          <form className="net-form" onSubmit={(e) => void trace(e)}>
            <label className="net-grow">
              <span>{t('net.traceHost')}</span>
              <input value={traceHost} onChange={(e) => setTraceHost(e.target.value)} placeholder="1.1.1.1" className="glass-input font-mono" />
            </label>
            <button type="submit" disabled={traceBusy} className="btn-ghost net-submit">
              {traceBusy ? <Loader2 size={13} className="animate-spin" /> : <Route size={13} />}
              {t('net.traceCheck')}
            </button>
          </form>
          {traceBusy && <p className="net-note">{t('net.traceRunning')}</p>}
          {traceResult && !traceResult.ok && <p className="net-fail-line">{t('net.error', { error: readError(traceResult.error) })}</p>}
          {traceResult?.ok && (
            <div className="net-hops">
              {traceResult.hops.map((hop) => (
                <div key={hop.n} className="net-hop">
                  <span className="net-hop-n">{hop.n}</span>
                  <span className="net-hop-ip font-mono">{hop.ip ?? '*'}</span>
                  <span className="net-hop-bar"><i style={{ width: Math.max(4, Math.min(100, ((hop.latencyMs ?? 0) / maxHop) * 100)) + '%' }} /></span>
                  <span className="net-hop-ms font-mono">{hop.latencyMs != null ? hop.latencyMs + ' ms' : '—'}</span>
                </div>
              ))}
              <p className="net-note">{t('net.traceNote')}</p>
            </div>
          )}
        </article>

        <article className="net-tool net-tool-compact">
          <header><Gauge size={13} /><b>{t('net.speed')}</b></header>
          <p>{t('net.speedHint')}</p>
          <button type="button" onClick={() => void runSpeed()} disabled={speedBusy} className="btn-ghost net-action">
            {speedBusy ? <Loader2 size={13} className="animate-spin" /> : <Gauge size={13} />}
            {speedBusy ? t('net.speedRunning') : t('net.speedRun')}
          </button>
          {speed?.ok && (
            <div className="net-speed">
              <b>{speed.mbps?.toFixed(1)}<small> {t('net.speedUnit')}</small></b>
              <span>{t('net.speedResult', { mb: ((speed.bytes ?? 0) / 1048576).toFixed(1), s: ((speed.latencyMs ?? 0) / 1000).toFixed(1) })}</span>
            </div>
          )}
          {speed && !speed.ok && <p className="net-fail-line">{t('net.error', { error: readError(speed.error) })}</p>}
        </article>

        <article className="net-tool">
          <header><Network size={13} /><b>{t('net.ifaces')}</b></header>
          <p>{t('net.ifacesHint')}</p>
          <div className="net-ifaces-actions">
            <button type="button" onClick={() => void loadInterfaces()} disabled={ifaceBusy} className="btn-ghost net-action">
              {ifaceBusy ? <Loader2 size={13} className="animate-spin" /> : <Network size={13} />}
              {t('net.ifacesRefresh')}
            </button>
            {ifaces && ifaces.length > 0 && (
              <button type="button" onClick={() => void copyInterfaces()} className="btn-ghost net-action" title={t('net.ifacesCopy')}>
                {ifaceCopied ? <Check size={13} /> : <Copy size={13} />}
                {ifaceCopied ? t('net.ifacesCopied') : t('net.ifacesCopy')}
              </button>
            )}
          </div>
          {ifaces && ifaces.length > 0 && (
            <div className="net-ifaces">
              {ifaces.map((item) => (
                <div key={item.name + item.address} className="net-iface">
                  <span className="net-iface-name">{item.name}</span>
                  <code>{item.address}</code>
                  <span className={'net-family ' + (item.family === 'IPv4' ? 'is-v4' : '')}>{item.family}</span>
                  {item.mac && item.mac !== '00:00:00:00:00:00' && <span className="net-iface-mac">{item.mac}</span>}
                </div>
              ))}
            </div>
          )}
          {ifaces && ifaces.length === 0 && <p className="net-note">{t('net.ifacesEmpty')}</p>}
        </article>
      </div>
    </section>
  )
}
