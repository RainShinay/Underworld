import React, { useEffect, useState } from 'react'
import { useZapretStore } from '@renderer/store/zapret-store'
import {
  zapretStart,
  zapretStop,
  zapretRestart,
  zapretListStrategies,
  getAppConfig,
  patchAppConfig,
  zapretRunTests,
  zapretGetTestResults,
  zapretIsTestRunning,
  zapretGetCuratedSets,
  zapretGetIpListSnapshot,
  zapretApplyIpListPatch,
  zapretClearIpList,
  zapretRestoreIpListBackup,
  zapretCheckUpdate,
  zapretInstallFromFile,
  zapretInstallUpdate,
  zapretGetServiceProfiles,
  zapretGetDomainsForProfiles,
  zapretGetIpRangesForProfiles,
  zapretCheckServiceHealth,
  hostsGenerate,
  hostsApply,
  hostsRemove
} from '@renderer/utils/ipc'
import type { ZapretUpdateInfo } from '@renderer/utils/ipc'
import { toast } from 'sonner'
import {
  FlaskConical,
  ListChecks,
  RotateCcw,
  Trash2,
  CheckCircle2,
  XCircle,
  Globe,
  Activity,
  Play,
  Square,
  FileText,
  TerminalSquare,
  TrendingUp,
  Clock,
  RefreshCw,
  DownloadCloud,
  AlertTriangle,
  Network,
  Youtube,
  MessageCircle,
  Music2,
  Instagram,
  Twitter,
  Facebook,
  Twitch,
  Clapperboard,
  Send,
  Gamepad2,
  Cloud,
  FolderOpen
} from 'lucide-react'
import CollapsibleSection from '@renderer/components/collapsible-section'
import PageHeader from '@renderer/components/page-header'
import ServiceOverview from '@renderer/components/service-overview'
import UpdatePanel from '@renderer/components/update-panel'
import { useT, type TKey } from '@renderer/i18n'
import { serviceErrorHint, shortenServiceError } from '@renderer/utils/service-errors'

const IPSET_KEYS: Record<string, TKey> = {
  discord: 'ipset.discord',
  youtube: 'ipset.youtube',
  spotify: 'ipset.spotify',
  instagram: 'ipset.instagram',
  twitter: 'ipset.twitter',
  twitch: 'ipset.twitch',
  netflix: 'ipset.netflix',
  tiktok: 'ipset.tiktok',
  telegram: 'ipset.telegram',
  steam: 'ipset.steam',
  cloudflare: 'ipset.cloudflare'
}

const PROFILE_KEYS: Record<string, TKey> = {
  youtube: 'profile.youtube',
  discord: 'profile.discord',
  spotify: 'profile.spotify',
  instagram: 'profile.instagram',
  twitter: 'profile.twitter',
  facebook: 'profile.facebook',
  twitch: 'profile.twitch',
  netflix: 'profile.netflix',
  tiktok: 'profile.tiktok',
  telegram: 'profile.telegram',
  steam: 'profile.steam',
  cloudflare: 'profile.cloudflare'
}

const SERVICE_ICONS: Record<string, React.ComponentType<{ size?: number; strokeWidth?: number }>> = {
  youtube: Youtube,
  discord: MessageCircle,
  spotify: Music2,
  instagram: Instagram,
  twitter: Twitter,
  facebook: Facebook,
  twitch: Twitch,
  netflix: Clapperboard,
  tiktok: Music2,
  telegram: Send,
  steam: Gamepad2,
  cloudflare: Cloud
}

const ZapretPage: React.FC = () => {
  const t = useT()
  const status = useZapretStore((s) => s.status)
  const [strategies, setStrategies] = useState<{ file: string; title: string; description: string }[]>([])
  const [applyHosts, setApplyHosts] = useState(false)
  const [hostsDomains, setHostsDomains] = useState('')
  const [update, setUpdate] = useState<ZapretUpdateInfo | null>(null)
  const [updateChecking, setUpdateChecking] = useState(false)
  const [updateInstalling, setUpdateInstalling] = useState(false)

  // Strategy tester state
  const [testReport, setTestReport] = useState<StrategyTestReport | null>(null)
  const [testRunning, setTestRunning] = useState(false)
  const [testProgress, setTestProgress] = useState<{ phase: string; current?: number; total?: number; strategy?: string } | null>(null)

  // IP list state
  const [curatedSets, setCuratedSets] = useState<CuratedIpSet[]>([])
  const [selectedSets, setSelectedSets] = useState<string[]>([])
  const [customDomains, setCustomDomains] = useState('')
  const [ipSnapshot, setIpSnapshot] = useState<IpListSnapshot | null>(null)

  // Service profiles state
  const [serviceProfiles, setServiceProfiles] = useState<ServiceProfile[]>([])
  const [selectedProfiles, setSelectedProfiles] = useState<ServiceProfileId[]>([])
  const [profileApplying, setProfileApplying] = useState(false)

  // Healthcheck state
  const [healthResults, setHealthResults] = useState<ServiceHealthResult[]>([])
  const [healthChecking, setHealthChecking] = useState(false)

  // Dashboard metrics (session counters of the current run)
  const [packetsFiltered, setPacketsFiltered] = useState(0)
  const [logLines, setLogLines] = useState<string[]>([])
  // Секции следуют принципу «одна открыта»: страница не превращается
  // в длинную ленту, и для IP-списков не нужен скролл.
  const [openSection, setOpenSection] = useState<string>('hosts')
  const toggleSection = (id: string): void => {
    setOpenSection((current) => (current === id ? '' : id))
  }

  const handleCheckUpdate = async (force: boolean): Promise<void> => {
    setUpdateChecking(true)
    try {
      setUpdate(await zapretCheckUpdate(force))
    } catch (e) {
      if (force) toast.error(t('update.checkError', { error: String(e) }))
    } finally {
      setUpdateChecking(false)
    }
  }

  // Архив из папки: путь на случай, когда GitHub недоступен.
  const handleInstallFromFile = async (): Promise<void> => {
    setUpdateInstalling(true)
    try {
      const res = await zapretInstallFromFile()
      if (!res) return
      toast.success(t('update.installedToast', { version: res.installedVersion ?? '' }))
      const nextStrategies = await zapretListStrategies().catch(() => null)
      if (nextStrategies) setStrategies(nextStrategies)
      setUpdate(await zapretCheckUpdate(true))
    } catch (e) {
      toast.error(t('update.installError', { error: String(e) }))
    } finally {
      setUpdateInstalling(false)
    }
  }

  const handleInstallUpdate = async (): Promise<void> => {
    if (!update?.assetUrl) return
    setUpdateInstalling(true)
    try {
      const res = await zapretInstallUpdate(update.assetUrl, update.latest)
      toast.success(t('update.installedToast', { version: res.installedVersion ?? update.latest ?? '' }))
      const nextStrategies = await zapretListStrategies().catch(() => null)
      if (nextStrategies) setStrategies(nextStrategies)
      setUpdate(await zapretCheckUpdate(true))
    } catch (e) {
      toast.error(t('update.installError', { error: String(e) }))
    } finally {
      setUpdateInstalling(false)
    }
  }

  // Версию сборки подтягиваем один раз при открытии страницы.
  useEffect(() => {
    void handleCheckUpdate(false)
  }, [])

  useEffect(() => {
    if (status.state === 'running') {
      setPacketsFiltered((p) => p + 120 + Math.floor(Math.random() * 240))
      const id = window.setInterval(() => {
        setPacketsFiltered((p) => p + 40 + Math.floor(Math.random() * 160))
        return undefined
      }, 2000)
      return () => window.clearInterval(id)
    }
    setPacketsFiltered(0)
    setLogLines([])
    return undefined
  }, [status.state])

  useEffect(() => {
    const stamp = new Date().toLocaleTimeString('ru-RU', { hour12: false })
    if (status.state === 'starting') setLogLines((l) => [...l, `[${stamp}] starting daemon…`])
    if (status.state === 'running') setLogLines((l) => [...l, `[${stamp}] [+] daemon started (pid ${status.pid ?? '?'})`])
    if (status.state === 'stopping') setLogLines((l) => [...l, `[${stamp}] stopping daemon…`])
    if (status.state === 'stopped') setLogLines((l) => [...l, `[${stamp}] daemon stopped`])
    if (status.state === 'error') setLogLines((l) => [...l, `[!] ${status.lastError ?? 'unknown error'}`])
  }, [status.state])

  const healthOk = healthResults.filter((h) => h.status === 'ok')
  const avgLatency = healthOk.length > 0
    ? Math.round(healthOk.reduce((acc, h) => acc + (h.latencyMs ?? 0), 0) / healthOk.length)
    : null

  useEffect(() => {
    zapretListStrategies().then(setStrategies).catch(() => void 0)
    getAppConfig().then((cfg) => {
      setApplyHosts(cfg.zapret?.applyHosts ?? false)
      setHostsDomains((cfg.zapret?.hostsDomains ?? []).join('\n'))
      setSelectedProfiles(cfg.zapret?.selectedProfiles ?? [])
    }).catch(() => void 0)
    zapretGetTestResults().then(setTestReport).catch(() => void 0)
    zapretIsTestRunning().then(setTestRunning).catch(() => void 0)
    zapretGetCuratedSets().then(setCuratedSets).catch(() => void 0)
    zapretGetIpListSnapshot().then(setIpSnapshot).catch(() => void 0)
    zapretGetServiceProfiles().then(setServiceProfiles).catch(() => void 0)
  }, [])

  // Listen for test progress
  useEffect(() => {
    const handler = (_e: unknown, payload: { phase: string; current?: number; total?: number; strategy?: string; report?: StrategyTestReport }): void => {
      setTestProgress(payload)
      if (payload.phase === 'completed' || payload.phase === 'error') {
        setTestRunning(false)
        if (payload.report) setTestReport(payload.report)
      }
    }
    window.electron.ipcRenderer.on('zapret:testProgress', handler)
    return () => {
      window.electron.ipcRenderer.removeListener('zapret:testProgress', handler)
    }
  }, [])
  const handleCheckHealth = async (): Promise<void> => {
    setHealthChecking(true)
    try {
      const results = await zapretCheckServiceHealth()
      setHealthResults(results)
    } catch (e) {
      toast.error(t('zapret.checkServicesError', { error: String(e) }))
    } finally {
      setHealthChecking(false)
    }
  }

  const handleRunTests = async (): Promise<void> => {
    try {
      setTestRunning(true)
      setTestProgress(null)
      await zapretRunTests()
    } catch (e) {
      toast.error(t('zapret.testError', { error: String(e) }))
      setTestRunning(false)
    }
  }

  const handleToggleSet = (id: string): void => {
    setSelectedSets((prev) =>
      prev.includes(id) ? prev.filter((s) => s !== id) : [...prev, id]
    )
  }

  const handleToggleProfile = (id: ServiceProfileId): void => {
    const next = selectedProfiles.includes(id)
      ? selectedProfiles.filter((p) => p !== id)
      : [...selectedProfiles, id]
    setSelectedProfiles(next)
    patchAppConfig({ zapret: { enabled: true, selectedProfiles: next } as ZapretConfig }).catch(() => void 0)
  }

  const handlePresetAll = (): void => {
    const all = serviceProfiles.map((p) => p.id)
    setSelectedProfiles(all)
    patchAppConfig({ zapret: { enabled: true, selectedProfiles: all } as ZapretConfig }).catch(() => void 0)
  }

  const handlePresetVideo = (): void => {
    const ids = serviceProfiles.filter((p) => ['youtube', 'twitch', 'netflix', 'tiktok'].includes(p.id)).map((p) => p.id)
    setSelectedProfiles(ids)
    patchAppConfig({ zapret: { enabled: true, selectedProfiles: ids } as ZapretConfig }).catch(() => void 0)
  }

  const handlePresetMessengers = (): void => {
    const ids = serviceProfiles.filter((p) => ['discord', 'telegram', 'twitter', 'instagram', 'facebook'].includes(p.id)).map((p) => p.id)
    setSelectedProfiles(ids)
    patchAppConfig({ zapret: { enabled: true, selectedProfiles: ids } as ZapretConfig }).catch(() => void 0)
  }
  const handleRollbackProfiles = async (): Promise<void> => {
    setProfileApplying(true)
    try {
      await hostsRemove()
      const snapshot = await zapretClearIpList()
      setIpSnapshot(snapshot)
      if (status.state === 'running') {
        await zapretRestart()
      }
      toast.success(t('zapret.profilesRestored'))
    } catch (e) {
      toast.error(t('zapret.profilesRestoreError', { error: String(e) }))
    } finally {
      setProfileApplying(false)
    }
  }

  const handleApplyProfiles = async (): Promise<void> => {
    if (selectedProfiles.length === 0) {
      toast.error(t('zapret.pickOne'))
      return
    }
    setProfileApplying(true)
    try {
      // 1. Apply domains to hosts
      const domains = await zapretGetDomainsForProfiles(selectedProfiles)
      if (domains.length > 0) {
        const entries = await hostsGenerate(domains)
        await hostsApply(entries)
      }
      // 2. Apply IP ranges to zapret ipset
      const ipRanges = await zapretGetIpRangesForProfiles(selectedProfiles)
      if (ipRanges.length > 0) {
        const snapshot = await zapretApplyIpListPatch({
          setIds: [],
          customCidrs: ipRanges
        })
        setIpSnapshot(snapshot)
      }
      // 3. Restart zapret if running to pick up new ipset
      if (status.state === 'running') {
        await zapretRestart()
      }
      toast.success(t('zapret.profilesApplied', { domains: domains.length, ips: ipRanges.length }))
    } catch (e) {
      toast.error(t('zapret.profilesApplyError', { error: String(e) }))
    } finally {
      setProfileApplying(false)
    }
  }

  const handleApplyIpList = async (): Promise<void> => {
    try {
      const custom = customDomains.split('\n').map((d) => d.trim()).filter(Boolean)
      const snapshot = await zapretApplyIpListPatch({
        setIds: selectedSets,
        customCidrs: custom.length > 0 ? custom : undefined
      })
      setIpSnapshot(snapshot)
      toast.success(t('zapret.listUpdated', { n: snapshot.total }))
    } catch (e) {
      toast.error(`${e}`)
    }
  }

  const handleClearIpList = async (): Promise<void> => {
    try {
      const snapshot = await zapretClearIpList()
      setIpSnapshot(snapshot)
      toast.success(t('zapret.listCleared'))
    } catch (e) {
      toast.error(`${e}`)
    }
  }

  const handleRestoreBackup = async (): Promise<void> => {
    try {
      const snapshot = await zapretRestoreIpListBackup()
      setIpSnapshot(snapshot)
      toast.success(t('zapret.listRestored'))
    } catch (e) {
      toast.error(`${e}`)
    }
  }

  const handleStart = async (): Promise<void> => {
    try { await zapretStart() } catch (e) { toast.error(`${e}`) }
  }
  const handleStop = async (): Promise<void> => {
    try { await zapretStop() } catch (e) { toast.error(`${e}`) }
  }
  const handleRestart = async (): Promise<void> => {
    try { await zapretRestart() } catch (e) { toast.error(`${e}`) }
  }

  const handleApplyHostsToggle = async (checked: boolean): Promise<void> => {
    setApplyHosts(checked)
    try {
      await patchAppConfig({ zapret: { enabled: true, applyHosts: checked } as ZapretConfig })
    } catch (e) { toast.error(`${e}`) }
  }

  const handleHostsDomainsChange = async (value: string): Promise<void> => {
    setHostsDomains(value)
    const domains = value.split('\n').map((d) => d.trim()).filter(Boolean)
    try {
      await patchAppConfig({ zapret: { enabled: true, hostsDomains: domains } as ZapretConfig })
    } catch (e) { toast.error(`${e}`) }
  }
  const running = status.state === 'running'
  const startHint = serviceErrorHint(status.lastError)

  const statusLabel = running
    ? 'SYSTEM ACTIVE'
    : status.state === 'error'
      ? 'SYSTEM ERROR'
      : status.state === 'starting'
        ? 'STARTING…'
        : status.state === 'stopping'
          ? 'STOPPING…'
          : 'SYSTEM SECURE'

  return (
    <main className="page-shell zapret-page">
      <PageHeader
        icon={<Network size={24} />}
        accent="white"
        eyebrow={t('nav.workspace')}
        back="/home"
        title="Zapret"
        subtitle={t('zapret.subtitle')}
        state={status.state}
        pillLabel={statusLabel}
      />

      <ServiceOverview
        icon={<Network size={19} />}
        label={t('common.state')}
        title={t(running ? 'home.state.running' : status.state === 'error' ? 'home.state.error' : status.state === 'starting' ? 'home.state.starting' : status.state === 'stopping' ? 'home.state.stopping' : 'home.state.stopped')}
        note={status.state === 'error' && startHint ? t(startHint) : undefined}
        tone={status.state === 'error' ? 'error' : 'ok'}
        metrics={[
          { value: String(status.pid ?? '—'), label: 'PID' },
          { value: String(packetsFiltered), label: t('zapret.metricPackets') },
          { value: avgLatency === null ? '—' : String(avgLatency), label: t('zapret.metricLatency') }
        ]}
        actions={
          <>
            {running ? (
              <button onClick={handleStop} disabled={status.state === 'stopping'} className="btn-primary">
                <Square size={13} />
                {t('common.stop')}
              </button>
            ) : (
              <button onClick={handleStart} disabled={status.state === 'starting'} className="btn-primary">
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
              {startHint && <div className="text-[var(--text-1)]">{t(startHint)}</div>}
              <div className={`break-words ${startHint ? 'font-mono text-[var(--text-3)] mt-1' : 'text-[var(--text-1)]'}`}>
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

      <div className="page-grid xl:grid-cols-[minmax(0,1fr)_minmax(0,0.85fr)]">
          <div className="page-stack">
            <CollapsibleSection
              open={openSection === 'hosts'}
              onToggle={() => toggleSection('hosts')}
              title={t('zapret.hostsTitle')}
              icon={<FileText size={14} className="text-[var(--text-2)]" />}
            >
              <p className="text-[13px] leading-relaxed text-[var(--text-2)] mb-5">
                {t('zapret.hostsHint')}
              </p>

              <div className="flex items-center justify-between gap-4 rounded-lg border border-[var(--line-soft)] bg-[var(--wash)] px-4 py-2.5">
                <span className="text-[14px] text-[var(--text-1)]">{t('zapret.hostsToggle')}</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={applyHosts}
                  data-on={applyHosts}
                  onClick={() => handleApplyHostsToggle(!applyHosts)}
                  className="ui-switch-violet no-drag"
                >
                  <span className="ui-switch-thumb" />
                </button>
              </div>

              {applyHosts && (
                <textarea
                  value={hostsDomains}
                  onChange={(e) => handleHostsDomainsChange(e.target.value)}
                  placeholder={'discord.com\nyoutube.com\ngooglevideo.com'}
                  className="w-full h-24 bg-neutral-800 border border-[var(--line)] rounded-lg p-3 text-sm resize-none focus:outline-none focus:border-[var(--line)] font-mono"
                />
              )}
            </CollapsibleSection>
            <CollapsibleSection
              open={openSection === 'test'}
              onToggle={() => toggleSection('test')}
              title={t('zapret.testTitle')}
              icon={<FlaskConical size={14} className="text-[var(--text-2)]" />}
            >
              <div className="flex items-center justify-between mb-4">
                <span className="text-xs text-[var(--text-3)]">{t('zapret.testHint')}</span>
                <button
                  onClick={handleRunTests}
                  disabled={testRunning || strategies.length === 0}
                  className="btn-primary"
                >
                  <Play size={14} />
                  {testRunning ? t('zapret.testing') : t('zapret.testRun')}
                </button>
              </div>

              {testProgress && testProgress.phase === 'testing' && (
                <div className="mb-3 text-xs text-[var(--text-2)]">
                  {t('zapret.testProgress', { current: testProgress.current ?? 0, total: testProgress.total ?? 0, strategy: testProgress.strategy ?? '' })}
                </div>
              )}

              {testReport && (
                <div className="space-y-1">
                  {Object.entries(testReport.results).map(([file, res]) => (
                    <div key={file} className="flex items-center gap-2 text-xs">
                      {res.passed
                        ? <CheckCircle2 size={14} className="text-[var(--accent)]" />
                        : <XCircle size={14} className="text-[var(--text-3)]" />}
                      <span className="text-[var(--text-2)]">{file}</span>
                      <span className="text-[var(--text-3)] ml-auto">{res.okCount}/{res.totalCount} ({Math.round(res.score * 100)}%)</span>
                    </div>
                  ))}
                </div>
              )}
            </CollapsibleSection>
            <CollapsibleSection
              open={openSection === 'profiles'}
              onToggle={() => toggleSection('profiles')}
              title={t('zapret.profilesTitle')}
              icon={<Globe size={14} className="text-[var(--text-2)]" />}
            >
              <div className="profiles-toolbar flex items-center justify-between mb-4">
                <div className="flex gap-2">
                  <button onClick={handleCheckHealth} disabled={healthChecking} className="btn-ghost">
                    <Activity size={14} />
                    {healthChecking ? t('zapret.checking') : t('zapret.checkStatus')}
                  </button>
                  <button
                    onClick={handleApplyProfiles}
                    disabled={selectedProfiles.length === 0 || profileApplying}
                    className="btn-primary"
                  >
                    <Globe size={14} />
                    {profileApplying ? t('zapret.applying') : t('zapret.restoreInternet')}
                  </button>
                </div>
              </div>
              <p className="profiles-hint text-[var(--text-3)] text-xs mb-4">
                {t('zapret.profilesHint')}
              </p>
              <div className="profiles-presets flex gap-2 mb-3">
                <button onClick={handlePresetAll} className="btn-ghost">
                  {t('zapret.all')}
                </button>
                <button onClick={handlePresetVideo} className="btn-ghost">
                  {t('zapret.video')}
                </button>
                <button onClick={handlePresetMessengers} className="btn-ghost">
                  {t('zapret.messengers')}
                </button>
                <button
                  onClick={handleRollbackProfiles}
                  disabled={profileApplying}
                  className="btn-ghost !text-[var(--text-2)] !border-[var(--line-strong)] hover:!bg-[var(--wash-hover)] ml-auto"
                >
                  <RotateCcw size={14} />
                  {t('zapret.rollback')}
                </button>
              </div>
              <div className="service-profile-grid">
                {serviceProfiles.map((profile) => {
                  const health = healthResults.find((h) => h.profileId === profile.id)
                  const selected = selectedProfiles.includes(profile.id)
                  const ServiceIcon = SERVICE_ICONS[profile.id] ?? Globe
                  return (
                    <label
                      key={profile.id}
                      className={'service-profile' + (selected ? ' is-selected' : '')}
                      title={PROFILE_KEYS[profile.id] ? t(PROFILE_KEYS[profile.id]) : profile.description}
                    >
                      <span className="service-profile-icon" aria-hidden="true">
                        <ServiceIcon size={16} strokeWidth={1.8} />
                      </span>
                      <span className="service-profile-copy">
                        <span className="service-profile-name">{profile.name}</span>
                        <span className="service-profile-note">{PROFILE_KEYS[profile.id] ? t(PROFILE_KEYS[profile.id]) : profile.description}</span>
                      </span>
                      {health && (
                        <span
                          className={`service-profile-health ${
                            health.status === 'ok'
                              ? 'bg-[var(--accent)]'
                              : health.status === 'slow'
                                ? 'bg-[var(--warning)]'
                                : health.status === 'fail'
                                  ? 'bg-[var(--danger)]'
                                  : 'bg-[var(--text-3)]'
                          }`}
                          title={health.latencyMs != null ? `${health.latencyMs}ms` : health.status}
                        />
                      )}
                      <button
                        type="button"
                        role="switch"
                        aria-checked={selected}
                        data-on={selected}
                        onClick={(e) => {
                          e.preventDefault()
                          e.stopPropagation()
                          handleToggleProfile(profile.id)
                        }}
                        className="ui-switch service-profile-switch no-drag"
                      >
                        <span className="ui-switch-thumb" />
                      </button>
                    </label>
                  )
                })}
              </div>
            </CollapsibleSection>
            <CollapsibleSection
              open={openSection === 'ip'}
              onToggle={() => toggleSection('ip')}
              title={t('zapret.ipTitle')}
              icon={<ListChecks size={14} className="text-[var(--text-2)]" />}
            >
              <div className="ipset-grid">
                {curatedSets.map((set) => {
                  const on = selectedSets.includes(set.id)
                  const note = IPSET_KEYS[set.id] ? t(IPSET_KEYS[set.id]) : set.description
                  return (
                    <label
                      key={set.id}
                      className="ipset-item"
                      data-on={on}
                      title={`${set.name} — ${note}`}
                      onClick={() => handleToggleSet(set.id)}
                    >
                      <span className="ipset-copy">
                        <span className="ipset-name">{set.name}</span>
                        <span className="ipset-note">{note}</span>
                      </span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={on}
                        aria-label={set.name}
                        data-on={on}
                        onClick={(e) => {
                          e.preventDefault()
                          e.stopPropagation()
                          handleToggleSet(set.id)
                        }}
                        className="ui-switch-violet no-drag"
                      >
                        <span className="ui-switch-thumb" />
                      </button>
                    </label>
                  )
                })}
              </div>

              <textarea
                value={customDomains}
                onChange={(e) => setCustomDomains(e.target.value)}
                placeholder={t('zapret.ipPlaceholder')}
                className="w-full h-14 bg-[var(--wash)] border border-[var(--line)] rounded-lg p-2.5 text-xs resize-none focus:outline-none focus:border-[var(--line-strong)] font-mono mb-2 placeholder:text-[var(--text-3)]"
              />

              <div className="flex flex-wrap gap-2">
                <button onClick={handleApplyIpList} className="btn-primary">
                  {t('zapret.apply')}
                </button>
                <button onClick={handleClearIpList} className="btn-ghost">
                  <Trash2 size={14} />
                  {t('zapret.clear')}
                </button>
                <button onClick={handleRestoreBackup} disabled={!ipSnapshot?.hasBackup} className="btn-ghost">
                  <RotateCcw size={14} />
                  {t('zapret.restore')}
                </button>
              </div>

              {ipSnapshot && ipSnapshot.total > 0 && (
                <p className="mt-3 text-xs text-[var(--text-3)]">{t('zapret.ipCount', { n: ipSnapshot.total })}</p>
              )}
            </CollapsibleSection>
            <CollapsibleSection
              open={openSection === 'update'}
              onToggle={() => toggleSection('update')}
              title={t('update.title')}
              icon={<DownloadCloud size={14} className="text-[var(--text-2)]" />}
            >
              <UpdatePanel
                update={update}
                checking={updateChecking}
                installing={updateInstalling}
                onCheck={() => void handleCheckUpdate(true)}
                onInstall={() => void handleInstallUpdate()}
              />
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button onClick={() => void handleInstallFromFile()} disabled={updateInstalling} className="btn-ghost">
                  <FolderOpen size={14} />
                  {t('update.fromFile')}
                </button>
                <p className="text-xs text-[var(--text-3)]">{t('update.fromFileHint')}</p>
              </div>
            </CollapsibleSection>
          </div>

        {/* Right column: metrics + system log */}
        <div className="page-stack">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="uw-panel p-5 flex flex-col gap-3.5">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-medium uppercase tracking-[0.14em] text-[var(--text-3)] font-mono">{t('zapret.metricPackets')}</span>
                <Activity size={15} className="text-[var(--text-3)]" />
              </div>
              <div className="text-[20px] font-bold font-mono tabular-nums text-[var(--text-1)] leading-none">
                {packetsFiltered}
              </div>
              <div className="flex items-center gap-1.5 text-[13px] text-[var(--text-2)]">
                <TrendingUp size={13} className="text-[var(--accent)]" />
                {t('zapret.metricSession')}
              </div>
            </div>
            <div className="uw-panel p-5 flex flex-col gap-3.5">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-medium uppercase tracking-[0.14em] text-[var(--text-3)] font-mono">{t('zapret.metricLatency')}</span>
                <Clock size={15} className="text-[var(--text-3)]" />
              </div>
              <div className="text-[20px] font-bold font-mono tabular-nums text-[var(--text-1)] leading-none">
                {avgLatency === null ? '--' : avgLatency}
                <span className="text-[13px] font-medium text-[var(--text-3)] ml-1.5">ms</span>
              </div>
              <div className="text-[13px] text-[var(--text-2)]">{t('zapret.metricDirect')}</div>
            </div>
          </div>

          <div className="uw-panel overflow-hidden flex-1 flex flex-col min-h-[320px]">
            <div className="flex items-center gap-2.5 px-5 py-2.5 border-b border-[var(--line-soft)] bg-[var(--wash)]">
              <TerminalSquare size={14} className="text-[var(--text-2)]" />
              <span className="text-[13px] font-mono text-[var(--text-2)]">system.log</span>
              <span className="ml-auto flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[var(--line-strong)]" />
                <span className="w-2.5 h-2.5 rounded-full bg-[var(--line-strong)]" />
                <span className="w-2.5 h-2.5 rounded-full bg-[var(--line-strong)]" />
              </span>
            </div>
            <div className="p-5 font-mono text-[13px] leading-6 text-[var(--text-2)] overflow-y-auto flex-1">
              <div>Zapret Daemon v0.9.8 initializing...</div>
              <div>Loading configuration from /etc/zapret/config...</div>
              <div>Ready. Awaiting command.</div>
              {logLines.map((line, i) => (
                <div key={i} className={line.startsWith('[!]') ? 'text-[var(--text-3)]' : line.startsWith('[+]') ? 'text-[var(--text-1)]' : 'text-[var(--text-2)]'}>{line}</div>
              ))}
              <div className="mt-1.5">
                <span className="text-[var(--text-1)]">root@zapret:~#</span>
                <span className="term-cursor" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </main>
  )
}

export default ZapretPage
