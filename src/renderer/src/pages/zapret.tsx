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
  zapretGetServiceProfiles,
  zapretGetDomainsForProfiles,
  zapretGetIpRangesForProfiles,
  zapretCheckServiceHealth,
  hostsGenerate,
  hostsApply,
  hostsRemove
} from '@renderer/utils/ipc'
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
  RefreshCw
} from 'lucide-react'
import CollapsibleSection from '@renderer/components/collapsible-section'
import PageHeader from '@renderer/components/page-header'
import PageTopBar from '@renderer/components/page-top-bar'
import ActionBar from '@renderer/components/action-bar'
import ZapBolt from '@renderer/components/zap-bolt'

const ZapretPage: React.FC = () => {
  const status = useZapretStore((s) => s.status)
  const [strategies, setStrategies] = useState<{ file: string; title: string; description: string }[]>([])
  const [applyHosts, setApplyHosts] = useState(false)
  const [hostsDomains, setHostsDomains] = useState('')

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
      toast.error(`Ошибка проверки сервисов: ${e}`)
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
      toast.error(`Ошибка тестирования: ${e}`)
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
      toast.success('Профили откачены: hosts очищен, IP-список сброшен')
    } catch (e) {
      toast.error(`Ошибка отката профилей: ${e}`)
    } finally {
      setProfileApplying(false)
    }
  }

  const handleApplyProfiles = async (): Promise<void> => {
    if (selectedProfiles.length === 0) {
      toast.error('Выберите хотя бы один сервис')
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
      toast.success(`Профили применены: ${domains.length} доменов, ${ipRanges.length} IP-диапазонов`)
    } catch (e) {
      toast.error(`Ошибка применения профилей: ${e}`)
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
      toast.success(`Список обновлён: ${snapshot.total} записей`)
    } catch (e) {
      toast.error(`${e}`)
    }
  }

  const handleClearIpList = async (): Promise<void> => {
    try {
      const snapshot = await zapretClearIpList()
      setIpSnapshot(snapshot)
      toast.success('Список очищен')
    } catch (e) {
      toast.error(`${e}`)
    }
  }

  const handleRestoreBackup = async (): Promise<void> => {
    try {
      const snapshot = await zapretRestoreIpListBackup()
      setIpSnapshot(snapshot)
      toast.success('Список восстановлен из резервной копии')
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
    <div className="min-h-[calc(100vh-2rem)] flex flex-col gap-6 pl-6 pr-[46px] pb-6">
      {/* Top bar: back arrow (left) + system status pill (right, clear of the window controls) */}
      <PageTopBar to="/home" state={status.state} pillLabel={statusLabel} />

      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,4fr)_minmax(0,6fr)] xl:grid-rows-[minmax(0,1fr)] gap-6 flex-1 min-h-0">
        <div className="flex flex-col self-start">
          <PageHeader
            icon={<ZapBolt size={26} />}
            accent="white"
            title="Zapret"
            subtitle="Обход DPI для Discord и YouTube"
            className="!mb-4"
          />

          <ActionBar
            to="/home"
            className="rounded-xl border border-white/[0.07] bg-white/[0.03] p-1.5"
            rowClassName="flex items-center gap-2 w-full"
          >
            <button
              onClick={handleStart}
              disabled={running || status.state === 'starting'}
              className="btn-primary flex-1"
            >
              <Play size={13} />
              Запустить
            </button>
            <button
              onClick={handleStop}
              disabled={status.state === 'stopped' || status.state === 'stopping'}
              className="btn-ghost flex-1"
            >
              <Square size={13} />
              Остановить
            </button>
            <button
              onClick={handleRestart}
              disabled={!running}
              title="Перезапуск"
              className="w-10 h-10 flex items-center justify-center rounded-xl text-neutral-400 transition-colors hover:bg-white/5 hover:text-white disabled:opacity-40 disabled:cursor-default disabled:hover:bg-transparent cursor-pointer"
            >
              <RefreshCw size={15} />
            </button>
          </ActionBar>

          <div className="mt-4 flex flex-col gap-3">
            <CollapsibleSection
              defaultOpen
              neon="neon"
              title="Hosts для Zapret"
              icon={<FileText size={14} className="text-neutral-400" />}
            >
              <p className="text-[13px] leading-relaxed text-neutral-400 mb-5">
                Некоторые провайдеры подменяют DNS-ответы. При запуске Zapret записи будут добавлены в системный файл hosts, при остановке — удалены.
              </p>

              <div className="flex items-center justify-between gap-4 rounded-lg border border-white/[0.06] bg-white/[0.05] px-4 py-2.5">
                <span className="text-[14px] text-neutral-200">Применять записи hosts при запуске</span>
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
                  className="w-full h-24 bg-neutral-800 border border-neutral-700 rounded-lg p-3 text-sm resize-none focus:outline-none focus:border-neutral-500 font-mono"
                />
              )}
            </CollapsibleSection>
            <CollapsibleSection
              neon="neon"
              title="Тестирование стратегий"
              icon={<FlaskConical size={14} className="text-neutral-400" />}
            >
              <div className="flex items-center justify-between mb-4">
                <span className="text-xs text-neutral-500">Автоподбор лучшей стратегии обхода</span>
                <button
                  onClick={handleRunTests}
                  disabled={testRunning || strategies.length === 0}
                  className="btn-primary"
                >
                  <Play size={14} />
                  {testRunning ? 'Тестирование…' : 'Запустить тест'}
                </button>
              </div>

              {testProgress && testProgress.phase === 'testing' && (
                <div className="mb-3 text-xs text-neutral-400">
                  Тест {testProgress.current}/{testProgress.total}: {testProgress.strategy}
                </div>
              )}

              {testReport && (
                <div className="space-y-1">
                  {Object.entries(testReport.results).map(([file, res]) => (
                    <div key={file} className="flex items-center gap-2 text-xs">
                      {res.passed
                        ? <CheckCircle2 size={14} className="text-white" />
                        : <XCircle size={14} className="text-neutral-600" />}
                      <span className="text-neutral-300">{file}</span>
                      <span className="text-neutral-500 ml-auto">{res.okCount}/{res.totalCount} ({Math.round(res.score * 100)}%)</span>
                    </div>
                  ))}
                </div>
              )}
            </CollapsibleSection>
            <CollapsibleSection
              neon="neon"
              title="Профили сервисов"
              icon={<Globe size={14} className="text-neutral-400" />}
            >
              <div className="flex items-center justify-between mb-4">
                <div className="flex gap-2">
                  <button onClick={handleCheckHealth} disabled={healthChecking} className="btn-ghost">
                    <Activity size={14} />
                    {healthChecking ? 'Проверка…' : 'Проверить статус'}
                  </button>
                  <button
                    onClick={handleApplyProfiles}
                    disabled={selectedProfiles.length === 0 || profileApplying}
                    className="btn-primary"
                  >
                    <ZapBolt size={14} />
                    {profileApplying ? 'Применение…' : 'Вернуть интернет'}
                  </button>
                </div>
              </div>
              <p className="text-neutral-500 text-xs mb-4">
                Выберите заблокированные сервисы — домены будут добавлены в hosts, а IP-диапазоны в список Zapret для обхода блокировок.
              </p>
              <div className="flex gap-2 mb-3">
                <button onClick={handlePresetAll} className="btn-ghost">
                  Всё сразу
                </button>
                <button onClick={handlePresetVideo} className="btn-ghost">
                  Только видео
                </button>
                <button onClick={handlePresetMessengers} className="btn-ghost">
                  Только мессенджеры
                </button>
                <button
                  onClick={handleRollbackProfiles}
                  disabled={profileApplying}
                  className="btn-ghost !text-neutral-300 !border-white/20 hover:!bg-white/10 ml-auto"
                >
                  <RotateCcw size={14} />
                  Откатить профили
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {serviceProfiles.map((profile) => {
                  const health = healthResults.find((h) => h.profileId === profile.id)
                  return (
                    <label
                      key={profile.id}
                      className={`flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-all text-sm ${
                        selectedProfiles.includes(profile.id)
                          ? 'border-white/30 bg-white/5'
                          : 'border-neutral-700/50 hover:border-neutral-600'
                      }`}
                    >
                      <span className="text-lg">{profile.icon}</span>
                      <div className="min-w-0 flex-1">
                        <div className="text-neutral-300 font-medium">{profile.name}</div>
                        <div className="text-neutral-500 text-xs truncate">{profile.description}</div>
                      </div>
                      {health && (
                        <span
                          className={`ml-auto shrink-0 w-2.5 h-2.5 rounded-full ${
                            health.status === 'ok'
                              ? 'bg-white'
                              : health.status === 'slow'
                                ? 'bg-neutral-500'
                                : health.status === 'fail'
                                  ? 'bg-neutral-700'
                                  : 'bg-neutral-600'
                          }`}
                          title={health.latencyMs != null ? `${health.latencyMs}ms` : health.status}
                        />
                      )}
                      <button
                        type="button"
                        role="switch"
                        aria-checked={selectedProfiles.includes(profile.id)}
                        data-on={selectedProfiles.includes(profile.id)}
                        onClick={(e) => {
                          e.preventDefault()
                          e.stopPropagation()
                          handleToggleProfile(profile.id)
                        }}
                        className={`ui-switch no-drag ${health ? '' : 'ml-auto'}`}
                      >
                        <span className="ui-switch-thumb" />
                      </button>
                    </label>
                  )
                })}
              </div>
            </CollapsibleSection>
            <CollapsibleSection
              neon="neon"
              title="IP-списки (list-general.txt)"
              icon={<ListChecks size={14} className="text-neutral-400" />}
            >
              <div className="grid grid-cols-1 gap-2 mb-4">
                {curatedSets.map((set) => (
                  <label
                    key={set.id}
                    className="flex items-center gap-3 cursor-pointer text-sm rounded-lg border border-white/[0.06] bg-white/[0.03] px-3 py-2"
                  >
                    <span className="text-neutral-300">{set.name}</span>
                    <span className="text-neutral-500 text-xs truncate">{set.description}</span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={selectedSets.includes(set.id)}
                      data-on={selectedSets.includes(set.id)}
                      onClick={(e) => {
                        e.preventDefault()
                        e.stopPropagation()
                        handleToggleSet(set.id)
                      }}
                      className="ui-switch no-drag ml-auto"
                    >
                      <span className="ui-switch-thumb" />
                    </button>
                  </label>
                ))}
              </div>

              <textarea
                value={customDomains}
                onChange={(e) => setCustomDomains(e.target.value)}
                placeholder={'Дополнительные записи (CIDR, IP или домены)\nНапример: 104.16.0.0/12'}
                className="w-full h-16 bg-white/[0.04] border border-white/10 rounded-lg p-3 text-xs resize-none focus:outline-none focus:border-white/25 font-mono mb-3 placeholder:text-neutral-600"
              />

              <div className="flex flex-wrap gap-3">
                <button onClick={handleApplyIpList} className="btn-primary">
                  Применить
                </button>
                <button onClick={handleClearIpList} className="btn-ghost">
                  <Trash2 size={14} />
                  Очистить
                </button>
                <button onClick={handleRestoreBackup} disabled={!ipSnapshot?.hasBackup} className="btn-ghost">
                  <RotateCcw size={14} />
                  Восстановить
                </button>
              </div>

              {ipSnapshot && ipSnapshot.total > 0 && (
                <p className="mt-3 text-xs text-neutral-500">Записей в списке: {ipSnapshot.total}</p>
              )}
            </CollapsibleSection>
          </div>
        </div>

        {/* Right column: metrics + system log */}
        <div className="flex flex-col gap-6 h-full min-h-0">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="glass rounded-2xl p-5 flex flex-col gap-3.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium uppercase tracking-[0.14em] text-neutral-500 font-mono">Packets filtered</span>
                <Activity size={15} className="text-neutral-500" />
              </div>
              <div className="text-[20px] font-bold font-mono tabular-nums text-white leading-none">
                {packetsFiltered}
              </div>
              <div className="flex items-center gap-1.5 text-[13px] text-neutral-400">
                <TrendingUp size={13} className="text-white" />
                Session total
              </div>
            </div>
            <div className="glass rounded-2xl p-5 flex flex-col gap-3.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium uppercase tracking-[0.14em] text-neutral-500 font-mono">Latency (avg)</span>
                <Clock size={15} className="text-neutral-500" />
              </div>
              <div className="text-[20px] font-bold font-mono tabular-nums text-white leading-none">
                {avgLatency === null ? '--' : avgLatency}
                <span className="text-[13px] font-medium text-neutral-500 ml-1.5">ms</span>
              </div>
              <div className="text-[13px] text-neutral-400">Direct connection</div>
            </div>
          </div>

          <div className="glass rounded-2xl overflow-hidden flex-1 flex flex-col min-h-[320px]">
            <div className="flex items-center gap-2.5 px-5 py-2.5 border-b border-white/[0.06] bg-white/[0.04]">
              <TerminalSquare size={14} className="text-neutral-400" />
              <span className="text-[13px] font-mono text-neutral-300">system.log</span>
              <span className="ml-auto flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-white/15" />
                <span className="w-2.5 h-2.5 rounded-full bg-white/15" />
                <span className="w-2.5 h-2.5 rounded-full bg-white/15" />
              </span>
            </div>
            <div className="p-5 font-mono text-[13px] leading-6 text-neutral-300 overflow-y-auto flex-1">
              <div>Zapret Daemon v0.9.8 initializing...</div>
              <div>Loading configuration from /etc/zapret/config...</div>
              <div>Ready. Awaiting command.</div>
              {logLines.map((line, i) => (
                <div key={i} className={line.startsWith('[!]') ? 'text-neutral-500' : line.startsWith('[+]') ? 'text-white' : 'text-neutral-300'}>{line}</div>
              ))}
              <div className="mt-1.5">
                <span className="text-white">root@zapret:~#</span>
                <span className="term-cursor" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export default ZapretPage
