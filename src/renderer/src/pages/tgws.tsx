import React, { useEffect, useState } from 'react'
import { useTgwsStore } from '@renderer/store/tgws-store'
import {
  tgwsStart,
  tgwsStop,
  tgwsRestart,
  tgwsGetLink,
  tgwsProbePort,
  tgwsCheckUpdate,
  tgwsInstallUpdate,
  openExternal,
  type TgwsUpdateInfo
} from '@renderer/utils/ipc'
import { toast } from 'sonner'
import { AlertTriangle, Copy, DownloadCloud, ExternalLink, Link2, Loader2, MessageCircle, Play, RefreshCw, Square } from 'lucide-react'
import CollapsibleSection from '@renderer/components/collapsible-section'
import PageHeader from '@renderer/components/page-header'
import ServiceOverview from '@renderer/components/service-overview'
import { useT, type TKey } from '@renderer/i18n'
import { serviceErrorHint, shortenServiceError } from '@renderer/utils/service-errors'

const STATE_KEYS: Record<string, TKey> = {
  running: 'home.state.running',
  starting: 'home.state.starting',
  stopping: 'home.state.stopping',
  error: 'home.state.error',
  stopped: 'home.state.stopped'
}

type TFn = (key: TKey, vars?: Record<string, string | number>) => string

function formatUptime(from: number | undefined, t: TFn): string {
  if (!from) return '—'
  const sec = Math.max(0, Math.floor((Date.now() - from) / 1000))
  const h = Math.floor(sec / 3600)
  const m = Math.floor((sec % 3600) / 60)
  const s = sec % 60
  if (h > 0) return t('time.hm', { h, m })
  if (m > 0) return t('time.ms', { m, s })
  return t('time.s', { s })
}

function Row({ label, value, mono }: { label: string; value: React.ReactNode; mono?: boolean }): React.ReactElement {
  return (
    <div className="flex items-center justify-between gap-4 text-xs">
      <span className="text-[var(--text-3)]">{label}</span>
      <span className={`text-[var(--text-1)] ${mono ? 'font-mono tabular-nums' : ''}`}>{value}</span>
    </div>
  )
}

const TgwsPage: React.FC = () => {
  const t = useT()
  const status = useTgwsStore((s) => s.status)
  const running = status.state === 'running'
  const busy = status.state === 'starting' || status.state === 'stopping'
  const [link, setLink] = useState<string | null>(null)
  const [update, setUpdate] = useState<TgwsUpdateInfo | null>(null)
  const [checking, setChecking] = useState(false)
  const [installing, setInstalling] = useState(false)
  const [portState, setPortState] = useState<'unknown' | 'ok' | 'closed'>('unknown')
  const [probing, setProbing] = useState(false)
  const [, setTick] = useState(0)

  const handleCheck = async (force: boolean): Promise<void> => {
    setChecking(true)
    try {
      setUpdate(await tgwsCheckUpdate(force))
    } catch (e) {
      if (force) toast.error(t('tgws.checkError', { error: String(e) }))
    } finally {
      setChecking(false)
    }
  }

  // Версию и наличие обновления подтягиваем один раз при открытии страницы.
  useEffect(() => {
    void handleCheck(false)
  }, [])

  // Ссылка живёт только пока прокси запущен — иначе главный процесс её не отдаст.
  useEffect(() => {
    if (!running) {
      setLink(null)
      return
    }
    tgwsGetLink()
      .then(setLink)
      .catch(() => setLink(null))
  }, [running])

  // При старте сервиса сразу проверяем порт — иначе пользователь узнает о проблеме от Telegram.
  useEffect(() => {
    if (!running) {
      setPortState('unknown')
      return
    }
    void handleProbe()
  }, [running])

  // Счётчик аптайма: без него «работает 3 с» замирало бы навсегда.
  useEffect(() => {
    if (!running) return
    const id = window.setInterval(() => setTick((t) => t + 1), 1000)
    return () => window.clearInterval(id)
  }, [running])

  const handleStart = async (): Promise<void> => {
    try {
      await tgwsStart()
    } catch (e) {
      toast.error(`${e}`)
    }
  }
  const handleStop = async (): Promise<void> => {
    try {
      await tgwsStop()
    } catch (e) {
      toast.error(`${e}`)
    }
  }
  const handleRestart = async (): Promise<void> => {
    try {
      await tgwsRestart()
    } catch (e) {
      toast.error(`${e}`)
    }
  }

  const handleCopy = async (): Promise<void> => {
    if (!link) return
    try {
      await navigator.clipboard.writeText(link)
      toast.success(t('home.copyLinkOk'))
    } catch (e) {
      toast.error(t('tgws.copyError', { error: String(e) }))
    }
  }

  // Прокси может «работать», а сокет — нет: проверяем порт снаружи процесса.
  const handleProbe = async (): Promise<void> => {
    setProbing(true)
    try {
      const result = await tgwsProbePort()
      setPortState(result.ok ? 'ok' : 'closed')
      if (result.ok) toast.success(t('tgws.portOk', { host: result.host, port: result.port }))
      else toast.error(t('tgws.portClosed', { port: result.port || 0 }))
    } catch (e) {
      setPortState('closed')
      toast.error(String(e))
    } finally {
      setProbing(false)
    }
  }

  const handleOpenTelegram = (): void => {
    void openExternal('tg://proxy')
  }

  const handleInstall = async (): Promise<void> => {
    if (!update?.assetUrl) return
    setInstalling(true)
    try {
      await tgwsInstallUpdate(update.assetUrl, update.latest)
      toast.success(t('tgws.installOk'))
      await handleCheck(true)
    } catch (e) {
      toast.error(t('tgws.installError', { error: String(e) }))
    } finally {
      setInstalling(false)
    }
  }

  const errorHint = serviceErrorHint(status.lastError)
  const missingBinary = errorHint === 'service.binaryMissing'
  const latest = update?.latest?.replace(/^v/i, '')
  const pillLabel = running
    ? 'SYSTEM ACTIVE'
    : status.state === 'error'
      ? 'SYSTEM ERROR'
      : status.state === 'starting'
        ? 'STARTING…'
        : status.state === 'stopping'
          ? 'STOPPING…'
          : 'SYSTEM IDLE'

  const stateLabel = t(STATE_KEYS[status.state] ?? 'home.state.stopped')

  return (
    <main className="page-shell">
      <PageHeader
        icon={<MessageCircle size={26} />}
        accent="white"
        eyebrow={t('nav.workspace')}
        back="/home"
        title="TG WS Proxy"
        subtitle={t('tgws.subtitle')}
        state={status.state}
        pillLabel={pillLabel}
      />

      <ServiceOverview
        icon={<MessageCircle size={20} />}
        label={t('common.state')}
        title={stateLabel}
        note={status.state === 'error' && errorHint ? t(errorHint) : undefined}
        tone={status.state === 'error' ? 'error' : 'ok'}
        metrics={[
          { value: String(status.pid ?? '—'), label: 'PID' },
          { value: formatUptime(status.startedAt, t), label: t('common.working') },
          { value: '1443', label: t('common.port') }
        ]}
        actions={
          <>
            {running ? (
              <button onClick={handleStop} disabled={status.state === 'stopping'} className="btn-primary">
                <Square size={13} />
                {t('common.stop')}
              </button>
            ) : (
              <button onClick={handleStart} disabled={busy} className="btn-primary">
                <Play size={13} />
                {t('common.start')}
              </button>
            )}
            <button onClick={handleRestart} disabled={!running} className="btn-ghost">
              <RefreshCw size={13} />
              {t('common.restartShort')}
            </button>
          </>
        }
      />

      {status.state === 'error' && status.lastError && (
        <div className="uw-panel is-danger page-panel-pad">
          <div className="flex gap-2.5">
            <AlertTriangle size={15} className="shrink-0 mt-0.5" style={{ color: 'var(--danger)' }} />
            <div className="text-xs leading-relaxed min-w-0">
              {errorHint && <div className="text-[var(--text-1)]">{t(errorHint)}</div>}
              <div className={`break-words ${errorHint ? 'font-mono text-[var(--text-3)] mt-1' : 'text-[var(--text-1)]'}`}>
                {shortenServiceError(status.lastError)}
              </div>
              <a
                href="#/diagnostics"
                className="inline-block mt-1.5 text-[var(--text-2)] underline underline-offset-2 hover:text-[var(--accent)]"
              >
                {t('service.diagnostics')}
              </a>
            </div>
          </div>
        </div>
      )}

      <div className="page-stack">
          <CollapsibleSection title={t('tgws.connect')} icon={<Copy size={14} />} defaultOpen>
            {link ? (
              <div className="flex flex-col gap-2">
                <div className="rounded-lg border border-[var(--line)] bg-[var(--wash)] px-3 py-2 text-xs font-mono break-all text-[var(--text-1)]">
                  {link}
                </div>
                <div className="flex flex-wrap gap-2">
                  <button onClick={handleCopy} className="btn-primary self-start" disabled={portState === 'closed'}>
                    <Copy size={13} />
                    {t('tgws.copyAndOpen')}
                  </button>
                  <button onClick={handleOpenTelegram} className="btn-ghost">
                    <ExternalLink size={13} />
                    {t('tgws.openTelegram')}
                  </button>
                  <button onClick={handleProbe} className="btn-ghost" disabled={probing}>
                    {probing ? <Loader2 size={13} className="animate-spin" /> : <Link2 size={13} />}
                    {t('tgws.checkPort')}
                  </button>
                </div>
                <p className="text-xs text-[var(--text-3)]">
                  {portState === 'closed' ? t('tgws.portClosedHint') : t('tgws.linkHint')}
                </p>
              </div>
            ) : (
              <p className="text-xs text-[var(--text-3)]">
                {t('tgws.linkEmpty')}
              </p>
            )}
          </CollapsibleSection>

          <CollapsibleSection title={t('tgws.binary')} icon={<DownloadCloud size={14} />} defaultOpen>
            <div className="flex flex-col gap-3">
              <div className="rounded-lg border border-[var(--line-soft)] bg-[var(--wash)] px-3 py-2.5">
                <Row label={t('tgws.installed')} value={update?.installed ?? t('tgws.notInstalled')} mono />
                <Row label={t('tgws.available')} value={latest ?? t('tgws.noData')} mono />
                <Row
                  label={t('common.state')}
                  value={
                    update?.error
                      ? t('tgws.checkFailed')
                      : !update
                        ? checking
                          ? t('tgws.checking')
                          : '—'
                        : !update.installed
                        ? update.latest
                          ? t('tgws.notInstalled')
                          : t('tgws.checkFailed')
                        : update.hasUpdate
                          ? t('tgws.updateAvailable', { version: latest ?? '—' })
                          : t('tgws.upToDate')
                  }
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button onClick={() => void handleCheck(true)} disabled={checking} className="btn-ghost">
                  {checking ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} />}
                  {t('tgws.checkUpdates')}
                </button>
                {update?.hasUpdate && update.assetUrl && (
                  <button onClick={() => void handleInstall()} disabled={installing} className="btn-primary">
                    {installing ? <Loader2 size={13} className="animate-spin" /> : <DownloadCloud size={13} />}
                    {t('tgws.installVersion', { version: latest ?? '' })}
                  </button>
                )}
              </div>

              {missingBinary && !update?.hasUpdate && (
                <p className="text-xs text-[var(--text-3)]">
                  {t('tgws.hintPrefix')} <span className="font-mono">tgws.binaryPath</span>.
                </p>
              )}
              {update?.hasUpdate && !update.assetUrl && (
                <p className="text-xs text-[var(--warning)]">
                  {t('tgws.noAsset')}
                </p>
              )}
            </div>
          </CollapsibleSection>
      </div>
    </main>
  )
}

export default TgwsPage
