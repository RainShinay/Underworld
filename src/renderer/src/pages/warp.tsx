import React, { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useWarpStore } from '@renderer/store/warp-store'
import {
  getAppConfig,
  patchAppConfig,
  warpStart,
  warpStop,
  warpRestart,
  warpScan,
  warpAutoEndpoint,
  warpTest,
  warpCheckUpdate,
  warpInstallUpdate,
  type WarpUpdateInfo
} from '@renderer/utils/ipc'
import { toast } from 'sonner'
import {
  Copy,
  DownloadCloud,
  Globe,
  History,
  MapPin,
  Play,
  RotateCcw,
  Save,
  Search,
  Sparkles,
  Square,
  Zap
} from 'lucide-react'
import PageHeader from '@renderer/components/page-header'
import ServiceOverview from '@renderer/components/service-overview'
import UpdatePanel from '@renderer/components/update-panel'
import UiSelect from '@renderer/components/ui-select'
import { useT } from '@renderer/i18n'

/** Популярные anycast-адреса Cloudflare. Это не страны выхода. */
const ENDPOINT_PRESETS = [
  '162.159.192.1:2408',
  '162.159.193.10:2408',
  '188.114.96.1:2408',
  '188.114.97.1:2408',
  '190.93.240.1:2408'
]

/**
 * Каталог стран для режима cfon (Psiphon). Бесплатный выбор региона:
 * Cloudflare в direct-режиме сам выбирает ближайший colo, а Psiphon позволяет
 * выйти в выбранной стране без лицензии WARP+.
 */
const REGION_LIST: { code: string; name: string; group: string }[] = [
  { code: 'AT', name: 'Австрия', group: 'Европа' },
  { code: 'BE', name: 'Бельгия', group: 'Европа' },
  { code: 'BG', name: 'Болгария', group: 'Европа' },
  { code: 'CH', name: 'Швейцария', group: 'Европа' },
  { code: 'CZ', name: 'Чехия', group: 'Европа' },
  { code: 'DE', name: 'Германия', group: 'Европа' },
  { code: 'DK', name: 'Дания', group: 'Европа' },
  { code: 'EE', name: 'Эстония', group: 'Европа' },
  { code: 'ES', name: 'Испания', group: 'Европа' },
  { code: 'FI', name: 'Финляндия', group: 'Европа' },
  { code: 'FR', name: 'Франция', group: 'Европа' },
  { code: 'GB', name: 'Великобритания', group: 'Европа' },
  { code: 'GR', name: 'Греция', group: 'Европа' },
  { code: 'HR', name: 'Хорватия', group: 'Европа' },
  { code: 'HU', name: 'Венгрия', group: 'Европа' },
  { code: 'IE', name: 'Ирландия', group: 'Европа' },
  { code: 'IS', name: 'Исландия', group: 'Европа' },
  { code: 'IT', name: 'Италия', group: 'Европа' },
  { code: 'LT', name: 'Литва', group: 'Европа' },
  { code: 'LV', name: 'Латвия', group: 'Европа' },
  { code: 'MD', name: 'Молдова', group: 'Европа' },
  { code: 'NL', name: 'Нидерланды', group: 'Европа' },
  { code: 'NO', name: 'Норвегия', group: 'Европа' },
  { code: 'PL', name: 'Польша', group: 'Европа' },
  { code: 'PT', name: 'Португалия', group: 'Европа' },
  { code: 'RO', name: 'Румыния', group: 'Европа' },
  { code: 'RS', name: 'Сербия', group: 'Европа' },
  { code: 'SE', name: 'Швеция', group: 'Европа' },
  { code: 'SK', name: 'Словакия', group: 'Европа' },
  { code: 'UA', name: 'Украина', group: 'Европа' },
  { code: 'AE', name: 'ОАЭ', group: 'Азия' },
  { code: 'AM', name: 'Армения', group: 'Азия' },
  { code: 'AZ', name: 'Азербайджан', group: 'Азия' },
  { code: 'GE', name: 'Грузия', group: 'Азия' },
  { code: 'HK', name: 'Гонконг', group: 'Азия' },
  { code: 'IL', name: 'Израиль', group: 'Азия' },
  { code: 'IN', name: 'Индия', group: 'Азия' },
  { code: 'JP', name: 'Япония', group: 'Азия' },
  { code: 'KZ', name: 'Казахстан', group: 'Азия' },
  { code: 'KR', name: 'Южная Корея', group: 'Азия' },
  { code: 'SG', name: 'Сингапур', group: 'Азия' },
  { code: 'TH', name: 'Таиланд', group: 'Азия' },
  { code: 'TR', name: 'Турция', group: 'Азия' },
  { code: 'VN', name: 'Вьетнам', group: 'Азия' },
  { code: 'BR', name: 'Бразилия', group: 'Америка' },
  { code: 'CA', name: 'Канада', group: 'Америка' },
  { code: 'MX', name: 'Мексика', group: 'Америка' },
  { code: 'US', name: 'США', group: 'Америка' },
  { code: 'AU', name: 'Австралия', group: 'Другое' },
  { code: 'ZA', name: 'ЮАР', group: 'Другое' }
]
const REGION_BY_CODE: Record<string, { code: string; name: string; group: string }> = Object.fromEntries(
  REGION_LIST.map((region) => [region.code, region])
)

/** Читаемые названия для кодов colo из cloudflare.com/cdn-cgi/trace. */
const COLO_REGIONS: Record<string, string> = {
  AMS: 'Amsterdam, NL',
  ARN: 'Stockholm, SE',
  ATH: 'Athens, GR',
  BEG: 'Belgrade, RS',
  BRU: 'Brussels, BE',
  BUD: 'Budapest, HU',
  CDG: 'Paris, FR',
  CPH: 'Copenhagen, DK',
  DME: 'Moscow, RU',
  DUB: 'Dublin, IE',
  DUS: 'Düsseldorf, DE',
  FCO: 'Rome, IT',
  FRA: 'Frankfurt, DE',
  GVA: 'Geneva, CH',
  HEL: 'Helsinki, FI',
  IST: 'Istanbul, TR',
  KBP: 'Kyiv, UA',
  LED: 'St. Petersburg, RU',
  LHR: 'London, GB',
  MAD: 'Madrid, ES',
  MXP: 'Milan, IT',
  OTP: 'Bucharest, RO',
  PRG: 'Prague, CZ',
  SVO: 'Moscow, RU',
  VIE: 'Vienna, AT',
  WAW: 'Warsaw, PL',
  ZRH: 'Zurich, CH',
  DXB: 'Dubai, AE',
  TBS: 'Tbilisi, GE',
  TLV: 'Tel Aviv, IL',
  BOM: 'Mumbai, IN',
  SIN: 'Singapore, SG',
  NRT: 'Tokyo, JP',
  ICN: 'Seoul, KR',
  LAX: 'Los Angeles, US',
  JFK: 'New York, US',
  SEA: 'Seattle, US',
  ORD: 'Chicago, US',
  DFW: 'Dallas, US',
  YYZ: 'Toronto, CA',
  GRU: 'São Paulo, BR',
  SYD: 'Sydney, AU'
}

const WarpPage: React.FC = () => {
  const t = useT()
  const navigate = useNavigate()
  const status = useWarpStore((s) => s.status)
  const running = status.state === 'running'
  const [update, setUpdate] = useState<WarpUpdateInfo | null>(null)
  const [checking, setChecking] = useState(false)
  const [installing, setInstalling] = useState(false)

  const [endpoint, setEndpoint] = useState('')
  const [mode, setMode] = useState<WarpConfig['mode']>('direct')
  const [country, setCountry] = useState('')
  const [saving, setSaving] = useState(false)
  const [scanning, setScanning] = useState(false)
  const [autoBusy, setAutoBusy] = useState(false)
  const [scanList, setScanList] = useState<string[]>([])
  const [test, setTest] = useState<WarpTestResult | null>(null)
  const [testing, setTesting] = useState(false)
  const [regionBusy, setRegionBusy] = useState(false)
  const [regionResult, setRegionResult] = useState<WarpTestResult | null>(null)
  // История проверок выхода живёт в сессии: помогает понять, меняется ли colo
  // и задержка после переподключений, не открывая логи.
  const [history, setHistory] = useState<{ at: string; colo: string; rtt: number | null }[]>([])

  useEffect(() => {
    getAppConfig()
      .then((cfg) => {
        setEndpoint(cfg.warp?.endpoint ?? '')
        setMode(cfg.warp?.mode ?? 'direct')
        setCountry(cfg.warp?.country || '')
      })
      .catch(() => void 0)
  }, [])

  const handleStart = async (): Promise<void> => {
    try { await warpStart() } catch (e) { toast.error(String(e)) }
  }
  const handleStop = async (): Promise<void> => {
    try { await warpStop() } catch (e) { toast.error(String(e)) }
  }
  const handleRestart = async (): Promise<void> => {
    try { await warpRestart() } catch (e) { toast.error(String(e)) }
  }

  const handleSave = async (reconnect = false): Promise<void> => {
    const value = endpoint.trim()
    if (value && !/^[a-zA-Z0-9.\-]+:\d{2,5}$/.test(value)) {
      toast.error(t('warp.endpointInvalid'))
      return
    }
    setSaving(true)
    try {
      const cfg = await getAppConfig()
      const previous: WarpConfig = cfg.warp ?? {
        enabled: false,
        bind: '127.0.0.1:1080',
        mode: 'direct'
      }
      await patchAppConfig({
        warp: {
          ...previous,
          endpoint: value,
          mode,
          country
        }
      })
      toast.success(t('warp.saved'))
      if (reconnect && running) await warpRestart()
    } catch (e) {
      toast.error(t('warp.saveError', { error: String(e) }))
    } finally {
      setSaving(false)
    }
  }

  const handleScan = async (): Promise<void> => {
    setScanning(true)
    try {
      const endpoints = await warpScan()
      setScanList(endpoints)
      toast.success(t('warp.scanOk', { n: endpoints.length }))
    } catch (e) {
      toast.error(t('warp.scanError', { error: String(e) }))
    } finally {
      setScanning(false)
    }
  }

  const handleAutoEndpoint = async (): Promise<void> => {
    setAutoBusy(true)
    try {
      const picked = await warpAutoEndpoint()
      setEndpoint(picked)
      toast.success(t('warp.autoOk', { endpoint: picked }))
      if (running) await warpRestart()
    } catch (e) {
      if (String(e).includes('PRO_REQUIRED')) {
        toast.error(t('warp.proRequired'))
        navigate('/pro')
      } else {
        toast.error(t('warp.scanError', { error: String(e) }))
      }
    } finally {
      setAutoBusy(false)
    }
  }

  const handleTest = async (): Promise<void> => {
    setTesting(true)
    try {
      const result = await warpTest()
      setTest(result)
      if (result.ok) {
        const at = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        setHistory((prev) =>
          [{ at, colo: (result.loc ? result.loc + ' · ' : '') + (result.colo ?? '—'), rtt: result.latencyMs ?? null }, ...prev].slice(0, 6)
        )
      }
    } catch (e) {
      setTest({ ok: false, error: String(e) })
    } finally {
      setTesting(false)
    }
  }

  /**
   * Ждёт, пока SOCKS5 начнёт отвечать. Psiphon поднимается дольше direct, поэтому
   * проверяем несколько раз с паузой: «нет соединения» сразу после старта — норма.
   */
  const waitForExit = async (): Promise<WarpTestResult> => {
    let last: WarpTestResult = { ok: false, error: 'TIMEOUT' }
    for (let attempt = 0; attempt < 9; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, attempt === 0 ? 1800 : 1200))
      try {
        last = await warpTest()
      } catch (e) {
        last = { ok: false, error: String(e) }
      }
      if (last.ok) return last
    }
    return last
  }

  const rememberTest = (result: WarpTestResult): void => {
    if (!result.ok) return
    const at = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    setHistory((prev) =>
      [{ at, colo: (result.loc ? result.loc + ' · ' : '') + (result.colo ?? '—'), rtt: result.latencyMs ?? null }, ...prev].slice(0, 6)
    )
  }

  /** Бесплатный выбор региона: cfon + страна, затем проверка фактического loc. */
  const handleApplyRegion = async (): Promise<void> => {
    if (!country) {
      toast.error(t('warp.regionNeedCountry'))
      return
    }
    setRegionBusy(true)
    setRegionResult(null)
    try {
      const cfg = await getAppConfig()
      const previous: WarpConfig = cfg.warp ?? { enabled: false, bind: '127.0.0.1:1080', mode: 'direct' }
      await patchAppConfig({
        warp: {
          ...previous,
          endpoint: endpoint.trim(),
          mode: 'cfon',
          country
        }
      })
      setMode('cfon')
      if (running) await warpRestart()
      else await warpStart()
      const result = await waitForExit()
      setTest(result)
      setRegionResult(result)
      rememberTest(result)
      if (result.ok && result.loc?.toUpperCase() === country) {
        toast.success(t('warp.regionMatch', { country: REGION_BY_CODE[country]?.name ?? country }))
      } else if (result.ok) {
        toast.warning(t('warp.regionMismatch', { loc: result.loc ?? '—' }))
      } else {
        toast.error(t('warp.checkFailed', { error: result.error ?? '—' }))
      }
    } catch (e) {
      toast.error(t('warp.checkFailed', { error: String(e) }))
    } finally {
      setRegionBusy(false)
    }
  }

  const handleCopyEndpoint = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(endpoint)
      toast.success(t('common.copied'))
    } catch (e) {
      toast.error(String(e))
    }
  }

  // Когда туннель поднялся, показываем фактический выход, а не обещание endpoint.
  useEffect(() => {
    if (!running) {
      setTest(null)
      return
    }
    const timer = window.setTimeout(() => { void handleTest() }, 700)
    return () => window.clearTimeout(timer)
  }, [running])

  const handleCheck = async (force: boolean): Promise<void> => {
    setChecking(true)
    try {
      setUpdate(await warpCheckUpdate(force))
    } catch (e) {
      if (force) toast.error(t('update.checkError', { error: String(e) }))
    } finally {
      setChecking(false)
    }
  }

  const handleInstall = async (): Promise<void> => {
    if (!update?.assetUrl) return
    setInstalling(true)
    try {
      const res = await warpInstallUpdate(update.assetUrl, update.latest)
      toast.success(t('update.installedToast', { version: res.installedVersion ?? update.latest ?? '' }))
      setUpdate(await warpCheckUpdate(true))
    } catch (e) {
      toast.error(t('update.installError', { error: String(e) }))
    } finally {
      setInstalling(false)
    }
  }

  useEffect(() => {
    void handleCheck(false)
  }, [])

  const countryOptions = useMemo(
    () => [
      { value: '', label: t('warp.countryAuto') },
      ...REGION_LIST.map((region) => ({
        value: region.code,
        label: `${region.name} · ${region.code}`,
        hint: region.group
      }))
    ],
    [t]
  )

  const region = test?.colo ? COLO_REGIONS[test.colo] : undefined
  const actualCountry = test?.loc ? REGION_BY_CODE[test.loc.toUpperCase()] : undefined
  const regionMatch = Boolean(regionResult?.ok && regionResult.loc?.toUpperCase() === country)

  return (
    <main className="page-shell">
      <PageHeader
        icon={<Globe size={26} />}
        accent="indigo"
        eyebrow={t('nav.tools')}
        back="/home"
        title="Cloudflare WARP"
        subtitle={t('warp.subtitle')}
        state={status.state}
        pillLabel={running ? t('warp.stateRunning') : t('warp.stateStopped')}
      />

      <ServiceOverview
        icon={<Globe size={20} />}
        label={t('common.state')}
        title={running ? t('warp.stateRunning') : t('warp.stateStopped')}
        note={t('warp.modeHint')}
        tone={status.state === 'error' ? 'error' : 'ok'}
        metrics={[
          { value: mode === 'direct' ? 'Direct' : mode, label: t('warp.modeLabel') },
          { value: test?.colo ?? '—', label: 'COLO' },
          { value: test?.latencyMs != null ? test.latencyMs + ' ms' : '—', label: 'RTT' }
        ]}
        actions={
          <>
            {running ? (
              <button onClick={handleStop} disabled={status.state === 'stopping'} className="btn-primary">
                <Square size={13} />
                {t('warp.disconnect')}
              </button>
            ) : (
              <button onClick={handleStart} disabled={status.state === 'starting'} className="btn-primary">
                <Play size={13} />
                {t('warp.connect')}
              </button>
            )}
            <button onClick={handleRestart} disabled={!running} className="btn-ghost">
              <RotateCcw size={13} />
              {t('common.restartShort')}
            </button>
          </>
        }
      />

      <div className="page-grid lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
        <div className="page-stack">
          <section className="uw-panel p-5 flex flex-col gap-3.5">
            <div>
              <div className="uw-panel-title" style={{ marginBottom: 5 }}><MapPin size={14} /><strong>{t('warp.endpointTitle')}</strong></div>
              <p className="warp-note">{t('warp.endpointHint')}</p>
            </div>

            <div className="warp-presets">
              {ENDPOINT_PRESETS.map((preset, index) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setEndpoint(preset)}
                  aria-pressed={endpoint === preset}
                  className={'warp-preset ' + (endpoint === preset ? 'is-active' : '')}
                  title={preset}
                >
                  {t('warp.endpointPreset', { n: index + 1 })}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setEndpoint('')}
                aria-pressed={endpoint === ''}
                className={'warp-preset ' + (endpoint === '' ? 'is-active' : '')}
              >
                {t('warp.endpointAuto')}
              </button>
            </div>

            <div className="warp-field-row">
              <input
                value={endpoint}
                onChange={(e) => setEndpoint(e.target.value)}
                placeholder={t('warp.endpointPlaceholder')}
                aria-label={t('warp.endpointLabel')}
                className="glass-input font-mono"
              />
              <button
                type="button"
                onClick={() => void handleCopyEndpoint()}
                disabled={!endpoint}
                className="btn-ghost shrink-0 !px-2.5"
                title={t('common.copy')}
                aria-label={t('common.copy')}
              >
                <Copy size={14} />
              </button>
              <button onClick={() => void handleSave(false)} disabled={saving} className="btn-primary shrink-0">
                {saving ? <RotateCcw size={14} className="animate-spin" /> : <Save size={14} />}
                {t('warp.save')}
              </button>
            </div>

            <div className="warp-field-row">
              <div className="segmented warp-mode" role="group" aria-label={t('warp.modeLabel')}>
                {(['direct', 'gool', 'cfon'] as const).map((id) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setMode(id)}
                    aria-pressed={mode === id}
                    className={mode === id ? 'is-active' : ''}
                  >
                    {id === 'direct' ? 'Direct' : id === 'gool' ? 'gool' : 'Psiphon'}
                  </button>
                ))}
              </div>
              {running && (
                <button onClick={() => void handleSave(true)} disabled={saving} className="btn-ghost ml-auto shrink-0">
                  <Zap size={14} />
                  {t('warp.saveReconnect')}
                </button>
              )}
            </div>

            <div className="warp-region-card">
              <div className="warp-region-head">
                <span className="warp-region-title"><MapPin size={13} /><strong>{t('warp.regionTitle')}</strong></span>
                <span className="warp-region-free">FREE</span>
              </div>
              <p className="warp-note">{t('warp.regionHint')}</p>
              <div className="warp-region-row">
                <div className="warp-region-select">
                  <UiSelect
                    value={country}
                    onChange={setCountry}
                    options={countryOptions}
                    ariaLabel={t('warp.countryLabel')}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => void handleApplyRegion()}
                  disabled={regionBusy || !country}
                  className="btn-primary shrink-0"
                >
                  {regionBusy ? <RotateCcw size={14} className="animate-spin" /> : <Sparkles size={14} />}
                  {regionBusy ? t('warp.regionApplying') : t('warp.regionApply')}
                </button>
              </div>
              <p className="warp-region-foot">{t('warp.regionFoot')}</p>
              {regionResult && (
                <div className={'warp-region-result ' + (regionMatch ? 'is-ok' : 'is-warn')}>
                  <span>
                    {regionMatch
                      ? t('warp.regionMatch', { country: REGION_BY_CODE[country]?.name ?? country })
                      : t('warp.regionMismatch', { loc: regionResult.loc ?? '—' })}
                  </span>
                  <span className="font-mono">
                    {regionResult.ip ?? '—'} · {regionResult.colo ?? '—'}
                    {regionResult.latencyMs != null ? ` · ${regionResult.latencyMs} ms` : ''}
                  </span>
                </div>
              )}
            </div>

            <p className="warp-note">{t('warp.modeHint')}</p>
            <p className="warp-note warp-note-warn">{t('warp.ruNote')}</p>
          </section>

          <section className="uw-panel p-5">
            <div className="uw-panel-title">
              <Search size={14} />
              <strong>{t('warp.scan')}</strong>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button onClick={() => void handleScan()} disabled={scanning} className="btn-ghost shrink-0" style={{ whiteSpace: 'nowrap' }}>
                {scanning ? <RotateCcw size={14} className="animate-spin" /> : <Search size={14} />}
                {t('warp.scan')}
              </button>
              <button onClick={() => void handleAutoEndpoint()} disabled={autoBusy || scanning} className="btn-ghost shrink-0" style={{ whiteSpace: 'nowrap' }} title={t('warp.autoHint')}>
                {autoBusy ? <RotateCcw size={14} className="animate-spin" /> : <Sparkles size={14} />}
                {t('warp.autoPick')}
                <span className="pro-inline">PRO</span>
              </button>
              <span className="warp-scan-note">{t('warp.scanHint')}</span>
            </div>
            {scanList.length > 0 && (
              <div className="warp-scan-list">
                {scanList.slice(0, 18).map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setEndpoint(item)}
                    className={'warp-scan-chip ' + (endpoint === item ? 'is-active' : '')}
                  >
                    {item}
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>

        <div className="page-stack">
          <section className="uw-panel p-5">
            <div className="uw-panel-title">
              <Globe size={14} />
              <strong>{t('warp.exitTitle')}</strong>
              <button
                type="button"
                onClick={() => void handleTest()}
                disabled={!running || testing}
                className="btn-ghost uw-panel-actions !px-2.5 !py-1.5 !text-[11px]"
              >
                {testing ? <RotateCcw size={12} className="animate-spin" /> : <Search size={12} />}
                {t('warp.check')}
              </button>
            </div>

            {!running && <p className="warp-note">{t('warp.exitOffline')}</p>}
            {running && testing && <p className="warp-note">{t('warp.checking')}</p>}
            {running && !testing && test?.ok && (
              <div className="warp-exit">
                <div className="warp-exit-colo">
                  <strong>{test.colo ?? '—'}</strong>
                  <span>{region ?? t('warp.regionUnknown')}</span>
                </div>
                <dl className="warp-exit-grid">
                  <div><dt>IP</dt><dd>{test.ip ?? '—'}</dd></div>
                  <div><dt>LOC</dt><dd>{actualCountry ? `${test.loc} · ${actualCountry.name}` : test.loc ?? '—'}</dd></div>
                  <div><dt>WARP</dt><dd>{test.warp ?? '—'}</dd></div>
                  <div><dt>RTT</dt><dd>{test.latencyMs != null ? test.latencyMs + ' ms' : '—'}</dd></div>
                </dl>
                <p className="warp-note">{t('warp.actualNote')}</p>
              </div>
            )}
            {running && !testing && test && !test.ok && (
              <p className="warp-note warp-note-warn">{t('warp.checkFailed', { error: test.error ?? '—' })}</p>
            )}
          </section>

          <section className="uw-panel p-5">
            <div className="uw-panel-title">
              <DownloadCloud size={14} />
              <strong>{t('update.title')}</strong>
              <span className="uw-panel-actions text-[11px] font-mono normal-case tracking-normal text-[var(--text-3)]">warp-plus</span>
            </div>
            <UpdatePanel
              update={update}
              checking={checking}
              installing={installing}
              onCheck={() => void handleCheck(true)}
              onInstall={() => void handleInstall()}
            />
          </section>

          <section className="uw-panel p-5">
            <div className="uw-panel-title">
              <History size={14} />
              <strong>{t('warp.history')}</strong>
            </div>
            {history.length === 0 ? (
              <p className="warp-note">{t('warp.historyEmpty')}</p>
            ) : (
              <div className="flex flex-col">
                {history.map((row, i) => (
                  <div
                    key={row.at + i}
                    className="flex items-center gap-2 border-b border-[var(--line-soft)] py-1.5 text-[11px] last:border-0"
                  >
                    <span className="font-mono text-[var(--text-3)]">{row.at}</span>
                    <span className="font-mono text-[var(--accent)]">{row.colo}</span>
                    <span className="ml-auto font-mono text-[var(--text-2)]">
                      {row.rtt != null ? row.rtt + ' ms' : '—'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </main>
  )
}

export default WarpPage
