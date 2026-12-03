import React, { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  getAppConfig, patchAppConfig, getAppVersion, appQuit, appRelaunch, setUiZoom,
  exportConfig, importConfig, exportLogs, setAutoLaunch,
  runDiagnostics, pickBackgroundFile,
  hostsStatus, hostsGenerate, hostsApply, hostsRemove, hostsRestore,
  configSnapshotsList, configSnapshotCreate, configSnapshotDelete, configSnapshotRestore,
  type ConfigSnapshotMeta,
 appUpdateCheck, appUpdateState, onAppUpdateState,
 type AppUpdateState
} from '@renderer/utils/ipc'
import { toast } from 'sonner'
import {
  Download, Upload, FileText, RefreshCw, X, Palette, Settings2, Activity,
  HardDrive, Globe, Cpu, Loader2, Database, Sparkles, Check, Keyboard,
  FolderOpen, Film, History, Trash2, RotateCcw
} from 'lucide-react'
import PageHeader from '@renderer/components/page-header'
import UiSelect from '@renderer/components/ui-select'
import ColorWheelPicker from '@renderer/components/color-wheel-picker'
import { LOCALES, localeTag, useI18n, type TKey } from '@renderer/i18n'
import {
  THEME_PRESETS,
  useAppearanceStore,
  setThemePreset,
  setNeonStyle,
  setOpaqueButtons
} from '@renderer/store/appearance-store'
import { useSidebarStore } from '@renderer/store/sidebar-store'
import { requestMotionLevel } from '@renderer/store/motion-warning-store'
import { mediaKindOf, mediaName, mediaUrl } from '@renderer/utils/media'

type CatKey = 'general' | 'appearance' | 'background' | 'data' | 'diagnostics' | 'hosts' | 'app' | 'shortcuts'

interface CatItem { key: string; labelKey: TKey }
interface CatDef {
  key: CatKey
  titleKey: TKey
  icon: React.ComponentType<{ size?: number | string; className?: string; strokeWidth?: number | string }>
  items: CatItem[]
}

const CATEGORIES: CatDef[] = [
  { key: 'general', titleKey: 'settings.general', icon: Settings2, items: [
    { key: 'updates', labelKey: 'set.item.updates' },
    { key: 'autolaunch', labelKey: 'set.item.autolaunch' },
    { key: 'tray', labelKey: 'set.item.tray' },
    { key: 'scale', labelKey: 'set.item.scale' }
  ] },
  { key: 'appearance', titleKey: 'set.cat.appearance', icon: Sparkles, items: [
    { key: 'theme', labelKey: 'set.item.theme' },
    { key: 'motion', labelKey: 'set.item.motion' },
    { key: 'neon', labelKey: 'set.item.neon' },
    { key: 'buttons', labelKey: 'set.item.buttons' },
    { key: 'sidebar', labelKey: 'set.item.sidebar' }
  ] },
  { key: 'background', titleKey: 'set.cat.background', icon: Palette, items: [
    { key: 'type', labelKey: 'set.item.type' },
    { key: 'colors', labelKey: 'set.item.colors' },
    { key: 'opacity', labelKey: 'set.item.opacity' }
  ] },
  { key: 'data', titleKey: 'set.cat.data', icon: Database, items: [
    { key: 'account', labelKey: 'set.item.account' },
    { key: 'config', labelKey: 'set.item.config' },
    { key: 'snapshots', labelKey: 'set.item.snapshots' },
    { key: 'logs', labelKey: 'set.item.logs' }
  ] },
  { key: 'diagnostics', titleKey: 'diag.title', icon: Activity, items: [
    { key: 'run', labelKey: 'set.item.run' },
    { key: 'binaries', labelKey: 'set.item.binaries' },
    { key: 'dns', labelKey: 'set.item.dns' },
    { key: 'connectivity', labelKey: 'set.item.connectivity' },
    { key: 'system', labelKey: 'set.item.system' }
  ] },
  { key: 'hosts', titleKey: 'hosts.title', icon: FileText, items: [
    { key: 'generate', labelKey: 'set.item.generate' },
    { key: 'entries', labelKey: 'set.item.entries' },
    { key: 'backup', labelKey: 'set.item.backup' }
  ] },
  { key: 'shortcuts', titleKey: 'set.cat.shortcuts', icon: Keyboard, items: [
    { key: 'keys', labelKey: 'set.item.all' }
  ] },
  { key: 'app', titleKey: 'set.cat.app', icon: RefreshCw, items: [
    { key: 'restart', labelKey: 'set.item.restart' },
    { key: 'quit', labelKey: 'set.item.quit' }
  ] }
]

const SNAPSHOT_REASON_KEY: Record<ConfigSnapshotMeta['reason'], TKey> = {
  manual: 'set.ui.snapshotManual',
  'before-import': 'set.ui.snapshotBeforeImport',
  'before-bulk': 'set.ui.snapshotBeforeBulk',
  'before-restore': 'set.ui.snapshotBeforeRestore'
}

function DiagStatusIcon({ status }: { status: 'ok' | 'warn' | 'fail' }): React.ReactElement {
  if (status === 'ok') return <span className="w-2.5 h-2.5 rounded-full bg-[var(--accent)] inline-block shrink-0" />
  if (status === 'warn') return <span className="w-2.5 h-2.5 rounded-full bg-neutral-500 inline-block shrink-0" />
  return <span className="w-2.5 h-2.5 rounded-full bg-neutral-700 inline-block shrink-0" />
}

function ToggleRow({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }): React.ReactElement {
  return (
    <div className="flex items-center justify-between py-2 gap-4">
      <span className="text-sm text-[var(--text-2)]">{label}</span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        data-on={checked}
        onClick={() => onChange(!checked)}
        className="ui-switch no-drag"
      >
        <span className="ui-switch-thumb" />
      </button>
    </div>
  )
}

function SliderRow({ label, value, min, max, step, onChange }: { label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void }): React.ReactElement {
  // Масштаб применяется только при отпускании ползунка (pointerup / клавиша):
  // во время перетаскивания меняется лишь локальное значение и заливка трека.
  const [local, setLocal] = useState<number | null>(null)
  const shown = local ?? value
  const fill = ((shown - min) / (max - min)) * 100
  const commit = (v: number): void => {
    // Не сбрасываем local сразу: пока родитель не пересчитал value после
    // коммита, ползунок откатился бы к предыдущему значению.
    setLocal(v)
    onChange(v)
  }
  // Значение считается подтверждённым, когда источник истины (value) совпал
  // с локальным. Если конфиг изменился извне — берём его.
  useEffect(() => {
    setLocal((prev) => (prev === null ? null : prev === value ? null : value))
  }, [value])
  return (
    <div className="py-2 space-y-2.5">
      <div className="flex items-center justify-between gap-4">
        <span className="text-sm text-[var(--text-2)]">{label}</span>
        <span className="text-xs text-[var(--text-2)] tabular-nums">{shown}%</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={shown}
        style={{ '--fill': `${fill}%` } as React.CSSProperties}
        onChange={(e) => setLocal(Number(e.target.value))}
        onPointerUp={(e) => commit(Number(e.currentTarget.value))}
        onKeyUp={(e) => commit(Number(e.currentTarget.value))}
        className="ui-range w-full"
      />
    </div>
  )
}

const ColorField: React.FC<{
  label: string
  value: string
  openLabel: string
  onClick: () => void
}> = ({ label, value, openLabel, onClick }) => (
  <div>
    <label className="text-sm text-[var(--text-2)] mb-1 block">{label}</label>
    <button
      type="button"
      className="color-field"
      onClick={onClick}
      aria-label={openLabel + ': ' + label}
      title={openLabel}
    >
      <span className="color-field-chip" style={{ background: value }} aria-hidden="true" />
      <code>{value.toUpperCase()}</code>
      <Palette size={13} />
    </button>
  </div>
)

/** Свои обои: файл из проводника и история недавних файлов. */
const BackgroundMediaPicker: React.FC<{
  mediaPath: string
  mediaKind?: BackgroundMediaKind
  history: BackgroundMediaEntry[]
  busy: boolean
  onPick: () => void
  onClear: () => void
  onApply: (entry: BackgroundMediaEntry) => void
  onRemove: (path: string) => void
  onClearHistory: () => void
}> = ({ mediaPath, mediaKind, history, busy, onPick, onClear, onApply, onRemove, onClearHistory }) => {
  const { t } = useI18n()
  const kind = mediaKindOf(mediaPath, mediaKind)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={onPick} disabled={busy} className="btn-primary">
          {busy ? <Loader2 className="ui-icon animate-spin" /> : <FolderOpen className="ui-icon" />}
          {mediaPath ? t('set.ui.mediaChange') : t('set.ui.mediaChoose')}
        </button>
        {mediaPath && (
          <button type="button" onClick={onClear} className="btn-ghost">
            <X className="ui-icon" /> {t('set.ui.mediaRemove')}
          </button>
        )}
      </div>
      <p className="text-[11px] text-[var(--text-3)]">{t('set.ui.mediaHint')}</p>

      {mediaPath ? (
        <div className="flex items-center gap-3 rounded-xl border border-[var(--line-soft)] bg-[var(--wash)] p-2.5">
          <div className="h-12 w-20 shrink-0 overflow-hidden rounded-md bg-black/40">
            {kind === 'video' ? (
              <video src={mediaUrl(mediaPath) + '#t=0.1'} muted playsInline preload="metadata" className="h-full w-full object-cover" />
            ) : (
              <img src={mediaUrl(mediaPath)} alt="" className="h-full w-full object-cover" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-xs text-[var(--text-1)]">{mediaName(mediaPath)}</div>
            <div className="mt-0.5 text-[11px] text-[var(--text-3)]">
              {kind === 'video' ? t('set.ui.mediaVideo') : t('set.ui.mediaImage')}
            </div>
          </div>
        </div>
      ) : (
        <p className="text-xs text-[var(--text-3)]">{t('set.ui.mediaEmpty')}</p>
      )}

      {history.length > 0 && (
        <div>
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium uppercase tracking-wide text-[var(--text-3)]">{t('set.ui.mediaHistory')}</span>
            <button type="button" onClick={onClearHistory} className="cursor-pointer text-[11px] text-[var(--text-3)] hover:text-[var(--text-1)]">
              {t('set.ui.mediaHistoryClear')}
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {history.map((entry) => {
              const entryKind = mediaKindOf(entry.path, entry.kind)
              const active = entry.path === mediaPath
              return (
                <div
                  key={entry.path}
                  className={`group relative overflow-hidden rounded-lg border bg-[var(--wash)] ${active ? 'border-[var(--accent-line)]' : 'border-[var(--line-soft)]'}`}
                >
                  <button type="button" onClick={() => onApply(entry)} title={entry.path} className="block w-full cursor-pointer text-left">
                    <div className="relative h-16">
                      {entryKind === 'video' ? (
                        <video src={mediaUrl(entry.path) + '#t=0.1'} muted playsInline preload="metadata" className="h-full w-full object-cover" />
                      ) : (
                        <img src={mediaUrl(entry.path)} alt="" loading="lazy" className="h-full w-full object-cover" />
                      )}
                      {entryKind === 'video' && <Film size={12} className="pointer-events-none absolute left-1.5 top-1.5 text-white/80" />}
                    </div>
                    <div className="truncate px-2 py-1.5 text-[11px] text-[var(--text-2)]">{mediaName(entry.path)}</div>
                  </button>
                  <button
                    type="button"
                    aria-label={t('set.ui.mediaHistoryRemove')}
                    title={t('set.ui.mediaHistoryRemove')}
                    onClick={() => onRemove(entry.path)}
                    className="absolute right-1 top-1 grid h-5 w-5 cursor-pointer place-items-center rounded-full bg-black/60 text-white/80 opacity-0 transition-opacity group-hover:opacity-100 hover:text-white"
                  >
                    <X size={11} />
                  </button>
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}

function UpdateSettingsPanel({ enabled, onToggle }: { enabled: boolean; onToggle: (v: boolean) => void }): React.ReactElement {
  const { t } = useI18n()
  const [state, setState] = useState<AppUpdateState | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let alive = true
    void appUpdateState().then((value) => {
      if (alive) setState(value)
    }).catch(() => void 0)
    const off = onAppUpdateState((value) => {
      if (alive) setState(value)
    })
    return () => {
      alive = false
      off()
    }
  }, [])

  const check = async (): Promise<void> => {
    setBusy(true)
    try {
      setState(await appUpdateCheck(true))
    } catch (error) {
      toast.error(t('appUpdate.error'), { description: String(error) })
    } finally {
      setBusy(false)
    }
  }

  const status = (): string => {
    if (!state) return t('appUpdate.checking')
    if (state.status === 'checking' || busy) return t('appUpdate.checking')
    if (state.status === 'downloaded') return t('appUpdate.available', { version: state.latestVersion || '' })
    if (state.status === 'available' || state.status === 'downloading') return t('appUpdate.available', { version: state.latestVersion || '' })
    if (state.status === 'unsupported') return t('appUpdate.dev')
    if (state.status === 'error') return state.message || t('appUpdate.error')
    if (state.upToDate) return t('appUpdate.uptodate')
    return t('appUpdate.autoHint')
  }

  return (
    <div className="space-y-3">
      <ToggleRow label={t('set.ui.autoupdate')} checked={enabled} onChange={onToggle} />
      <div className="flex items-center gap-3 rounded-lg border border-[var(--line-soft)] bg-[var(--wash)] px-3 py-2.5">
        <div className="min-w-0 flex-1">
          <div className="text-xs font-medium text-[var(--text-1)]">Underworld v{state?.currentVersion || '—'}</div>
          <p className="mt-0.5 truncate text-[11px] text-[var(--text-3)]" title={status()}>{status()}</p>
        </div>
        <button
          type="button"
          className="btn-ghost shrink-0"
          onClick={() => void check()}
          disabled={busy || state?.status === 'unsupported' || state?.status === 'installing'}
        >
          {busy ? <Loader2 size={13} className="spin" /> : <RefreshCw size={13} />}
          {t('appUpdate.check')}
        </button>
      </div>
    </div>
  )
}

const SettingsPage: React.FC = () => {
  const { locale, t, setLocale } = useI18n()
  const navigate = useNavigate()
  const [config, setConfig] = useState<AppConfig | null>(null)
  const [version, setVersion] = useState('')
  const [openCat, setOpenCat] = useState<CatKey | null>('general')
  const [selected, setSelected] = useState<{ cat: CatKey; item: string } | null>({ cat: 'general', item: 'updates' })
  const [diagReport, setDiagReport] = useState<DiagnosticsReport | null>(null)
  const [diagLoading, setDiagLoading] = useState(false)
  const [hostsState, setHostsState] = useState<{ active: boolean; entries: string[]; backupExists: boolean }>({ active: false, entries: [], backupExists: false })
  const [hostsDomainInput, setHostsDomainInput] = useState('')
  // Пока открыт проводник, кнопка выбора показывает спиннер и не открывает
  // второй диалог.
  const [mediaBusy, setMediaBusy] = useState(false)
  const [snapshots, setSnapshots] = useState<ConfigSnapshotMeta[]>([])
  const [snapshotsLoading, setSnapshotsLoading] = useState(false)
  const [snapshotBusy, setSnapshotBusy] = useState<string | null>(null)
  const [snapshotConfirm, setSnapshotConfirm] = useState<{ id: string; kind: 'restore' | 'delete' } | null>(null)
  const [pickerTarget, setPickerTarget] = useState<'gradientFrom' | 'gradientTo' | 'color' | null>(null)
  const closePicker = React.useCallback(() => setPickerTarget(null), [])
  const panelRef = useRef<HTMLDivElement>(null)
  const categoryPicked = useRef(false)
  // Настройки фона применяются сразу, поэтому читаем их из стора:
  // это гарантирует, что тумблеры показывают реальное состояние эффекта.
  // Пресет и уровень движения тоже читаем из стора: он же применяет их к DOM,
  // поэтому переключатель в настройках мгновенно совпадает с реальным видом.
  const themePreset = useAppearanceStore((s) => s.preset)
  // Свой фон (градиент или сплошной цвет) перекрывает акцент темы.
  const accentOverride = useAppearanceStore((s) => s.accentOverride)
  const motionReduced = useAppearanceStore((s) => s.reduced)
  const osReduced = useAppearanceStore((s) => s.osReduced)
  const motionOverride = useAppearanceStore((s) => s.motionOverride)
  const neonStyle = useAppearanceStore((s) => s.neon)
  const opaqueButtons = useAppearanceStore((s) => s.opaqueButtons)
  const sidebarAutoHide = useSidebarStore((s) => s.autoHide)
  const setSidebarAutoHide = useSidebarStore((s) => s.setAutoHide)

  useEffect(() => {
    getAppConfig().then(setConfig).catch(() => void 0)
    getAppVersion().then(setVersion).catch(() => void 0)
    hostsStatus().then(setHostsState).catch(() => void 0)

    // Импорт конфига и изменения из другого окна приходят сюда же: без этого
    // страница показывала бы старые значения до повторного открытия.
    const onConfig = (_event: unknown, cfg: AppConfig): void => {
      if (cfg) setConfig(cfg)
    }
    window.electron.ipcRenderer.on('config:updated', onConfig)
    return () => {
      window.electron.ipcRenderer.removeListener('config:updated', onConfig)
    }
  }, [])

  const refreshSnapshots = async (): Promise<void> => {
    setSnapshotsLoading(true)
    try {
      setSnapshots(await configSnapshotsList())
    } catch (e) {
      toast.error(t('set.ui.snapshotFailed', { error: String(e) }))
    } finally {
      setSnapshotsLoading(false)
    }
  }

  useEffect(() => {
    if (selected?.cat === 'data' && selected.item === 'snapshots') {
      void refreshSnapshots()
    }
    // Список перечитывается при переходе на вкладку; сами операции обновляют его явно.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected])

  // При открытии категории сразу показываем её первую настройку справа.
  // Без этого правая панель остаётся пустой и выглядит как сломанная вёрстка.
  useEffect(() => {
    if (!openCat) return
    const cat = CATEGORIES.find((c) => c.key === openCat)
    if (!cat) return
    if (selected && selected.cat === cat.key) return
    const first = cat.items[0]
    if (!first) return
    setSelected({ cat: cat.key, item: first.key })
  }, [openCat, selected])

  const handleNeonChange = async (value: NeonStyle): Promise<void> => {
    try {
      await setNeonStyle(value)
      setConfig((prev) => prev ? { ...prev, neonStyle: value } : prev)
    } catch (e) {
      toast.error(t('set.ui.neonError', { error: String(e) }))
    }
  }

  const handleButtonsChange = async (value: boolean): Promise<void> => {
    try {
      await setOpaqueButtons(value)
      setConfig((prev) => prev ? { ...prev, opaqueButtons: value } : prev)
    } catch (e) {
      toast.error(t('set.ui.buttonsError', { error: String(e) }))
    }
  }

  const handleSidebarAutoHide = async (value: boolean): Promise<void> => {
    try {
      await setSidebarAutoHide(value)
      setConfig((prev) => prev ? { ...prev, sidebarAutoHide: value } : prev)
    } catch (e) {
      toast.error(t('set.ui.sidebarError', { error: String(e) }))
    }
  }

  const handleToggle = async (key: keyof AppConfig, value: boolean): Promise<void> => {
    try {
      await patchAppConfig({ [key]: value } as Partial<AppConfig>)
      setConfig((prev) => prev ? { ...prev, [key]: value } : prev)
      if (key === 'autoLaunch') await setAutoLaunch(value)
    } catch (e) { toast.error(`${e}`) }
  }

  // Масштаб применяется к окну (zoomFactor) и сохраняется в конфиг.
  // Раньше менялся только корневой font-size: текст рос, а сетки, отступы и
  // сайдбар оставались прежними, из-за чего на 140% вёрстка разъезжалась.
  const handleScaleChange = async (percent: number): Promise<void> => {
    const scale = percent / 100
    const previous = config?.uiScale ?? 1
    await setUiZoom(scale).catch(() => void 0)
    try {
      await patchAppConfig({ uiScale: scale } as Partial<AppConfig>)
      setConfig((prev) => prev ? { ...prev, uiScale: scale } : prev)
    } catch (e) {
      // Не сохранилось — возвращаем интерфейс к прежнему масштабу.
      await setUiZoom(previous).catch(() => void 0)
      setConfig((prev) => prev ? { ...prev, uiScale: previous } : prev)
      toast.error(`${e}`)
    }
  }

  const handleExportConfig = async (): Promise<void> => {
    try {
      const path = await exportConfig()
      if (path) toast.success(t('set.ui.exportedConfig', { path }))
    } catch (e) { toast.error(t('set.ui.exportError', { error: String(e) })) }
  }

  const handleImportConfig = async (): Promise<void> => {
    try {
      const ok = await importConfig()
      if (ok) {
        toast.success(t('set.ui.imported'))
        setConfig(await getAppConfig())
      }
    } catch (e) { toast.error(t('set.ui.importError', { error: String(e) })) }
  }

  const handleSnapshotCreate = async (): Promise<void> => {
    setSnapshotBusy('create')
    try {
      await configSnapshotCreate('manual')
      await refreshSnapshots()
      toast.success(t('set.ui.snapshotCreated'))
    } catch (e) {
      toast.error(t('set.ui.snapshotFailed', { error: String(e) }))
    } finally {
      setSnapshotBusy(null)
    }
  }

  const handleSnapshotRestore = async (id: string): Promise<void> => {
    setSnapshotBusy(id)
    try {
      await configSnapshotRestore(id)
      setSnapshotConfirm(null)
      setConfig(await getAppConfig())
      await refreshSnapshots()
      toast.success(t('set.ui.snapshotRestored'), {
        description: t('set.ui.snapshotRestoreHint'),
        duration: 12000,
        action: {
          label: t('set.ui.snapshotRelaunch'),
          onClick: () => void appRelaunch()
        }
      })
    } catch (e) {
      toast.error(t('set.ui.snapshotFailed', { error: String(e) }))
    } finally {
      setSnapshotBusy(null)
    }
  }

  const handleSnapshotDelete = async (id: string): Promise<void> => {
    setSnapshotBusy(id)
    try {
      await configSnapshotDelete(id)
      setSnapshotConfirm(null)
      await refreshSnapshots()
      toast.success(t('set.ui.snapshotDeleted'))
    } catch (e) {
      toast.error(t('set.ui.snapshotFailed', { error: String(e) }))
    } finally {
      setSnapshotBusy(null)
    }
  }

  const handleExportLogs = async (): Promise<void> => {
    try {
      const path = await exportLogs()
      if (path) toast.success(t('set.ui.logsSaved', { path }))
    } catch (e) { toast.error(t('set.ui.logsError', { error: String(e) })) }
  }

  const handleRunDiag = async (): Promise<void> => {
    setDiagLoading(true)
    try {
      setDiagReport(await runDiagnostics())
      toast.success(t('set.ui.diagDone'))
    } catch (e) { toast.error(t('set.ui.diagError', { error: String(e) })) } finally { setDiagLoading(false) }
  }

  const refreshHosts = async (): Promise<void> => {
    try { setHostsState(await hostsStatus()) } catch { /* noop */ }
  }

  const handleHostsApply = async (): Promise<void> => {
    const domains = hostsDomainInput.split('\n').map((d) => d.trim()).filter(Boolean)
    if (!domains.length) { toast.error(t('hosts.noDomains')); return }
    try {
      const entries = await hostsGenerate(domains)
      await hostsApply(entries)
      toast.success(t('hosts.appliedToast', { n: entries.length }))
      setHostsDomainInput('')
      await refreshHosts()
    } catch (e) { toast.error(`${e}`) }
  }

  const handleHostsRemove = async (): Promise<void> => {
    try { await hostsRemove(); toast.success(t('hosts.removedToast')); await refreshHosts() } catch (e) { toast.error(`${e}`) }
  }

  const handleHostsRestore = async (): Promise<void> => {
    try { await hostsRestore(); toast.success(t('hosts.restoredToast')); await refreshHosts() } catch (e) { toast.error(`${e}`) }
  }

  const handleBackgroundChange = async (patch: Partial<BackgroundConfig>): Promise<void> => {
    try {
      const currentBg = config?.background ?? { type: 'gradient' as const }
      const newBg = { ...currentBg, ...patch }
      await patchAppConfig({ background: newBg } as Partial<AppConfig>)
      setConfig((prev) => prev ? { ...prev, background: newBg } : prev)
    } catch (e) { toast.error(`${e}`) }
  }


  // Свой фон: файл выбирается в проводнике, путь руками не вводим. Выбранный
  // файл встаёт первым в историю (не больше 8) и сразу становится фоном.
  const applyBackgroundMedia = async (file: string, kind: BackgroundMediaKind): Promise<void> => {
    const current = config?.background
    const rest = (current?.mediaHistory ?? []).filter((entry) => entry.path !== file)
    await handleBackgroundChange({
      type: 'image',
      mediaPath: file,
      mediaKind: kind,
      mediaHistory: [{ path: file, kind, addedAt: Date.now() }, ...rest].slice(0, 8)
    })
  }

  const handlePickBackground = async (): Promise<void> => {
    setMediaBusy(true)
    try {
      const picked = await pickBackgroundFile()
      if (!picked) return
      await applyBackgroundMedia(picked.path, picked.kind)
    } catch (e) {
      toast.error(`${e}`)
    } finally {
      setMediaBusy(false)
    }
  }

  const handleClearBackgroundFile = async (): Promise<void> => {
    await handleBackgroundChange({ mediaPath: undefined, mediaKind: undefined })
  }

  const handleRemoveMediaHistory = async (file: string): Promise<void> => {
    const rest = (config?.background?.mediaHistory ?? []).filter((entry) => entry.path !== file)
    await handleBackgroundChange({ mediaHistory: rest })
  }

  const handleClearMediaHistory = async (): Promise<void> => {
    await handleBackgroundChange({ mediaHistory: [] })
  }

  // Пикер отдаёт цвет только по «Применить»: перетаскивание по кругу не
  // превращается в поток записей конфига и перерисовок всего приложения.
  const commitPickerColor = (hex: string): void => {
    if (!pickerTarget) return
    const patch: Partial<BackgroundConfig> =
      pickerTarget === 'gradientFrom'
        ? { gradientFrom: hex }
        : pickerTarget === 'gradientTo'
          ? { gradientTo: hex }
          : { color: hex }
    void handleBackgroundChange(patch)
  }

  const pickerColor =
    pickerTarget === 'gradientFrom'
      ? (config?.background?.gradientFrom ?? '#0A0A0A')
      : pickerTarget === 'gradientTo'
        ? (config?.background?.gradientTo ?? '#161616')
        : (config?.background?.color ?? '#0A0A0A')
  const pickerTitle =
    pickerTarget === 'gradientFrom'
      ? t('set.ui.color1')
      : pickerTarget === 'gradientTo'
        ? t('set.ui.color2')
        : t('set.ui.color')

  const handlePresetChange = async (preset: AppThemePreset): Promise<void> => {
    try {
      await setThemePreset(preset)
      setConfig((prev) => prev ? { ...prev, themePreset: preset } : prev)
    } catch (e) { toast.error(t('set.ui.presetError', { error: String(e) })) }
  }

  const handleMotionChange = async (level: MotionLevel): Promise<void> => {
    try {
      const applied = await requestMotionLevel(level)
      if (!applied) return
      setConfig((prev) => prev ? { ...prev, motionLevel: level } : prev)
    } catch (e) { toast.error(t('set.ui.motionError', { error: String(e) })) }
  }

  const renderDiagList = (items: DiagResult[]): React.ReactElement => (
    <div className="space-y-1.5">
      {items.map((item, i) => (
        <div key={i} className="flex items-center gap-2 text-xs bg-[var(--wash)] border border-[var(--line-soft)] rounded-lg px-3 py-2">
          <DiagStatusIcon status={item.status} />
          <span className="text-[var(--text-2)]">{item.name}</span>
          <span className="text-[var(--text-3)] ml-auto truncate max-w-[45%]" title={item.detail}>{item.detail}</span>
        </div>
      ))}
    </div>
  )

  const renderDetail = (): React.ReactNode => {
    if (!selected) return null
    const { cat, item } = selected
    if (cat === 'shortcuts') {
      const rows: [string, string][] = [
        ['Ctrl K', t('set.shortcut.palette')],
        ['Ctrl 1 … 7', t('set.shortcut.pages')],
        ['↑ ↓ · Enter', t('set.shortcut.paletteNav')],
        ['Esc', t('set.shortcut.escape')]
      ]
      return (
        <div className="space-y-3">
          <div className="flex flex-col gap-2">
            {rows.map(([keys, label]) => (
              <div key={keys} className="flex items-center justify-between gap-3 text-xs">
                <span className="text-[var(--text-2)]">{label}</span>
                <kbd className="palette-kbd">{keys}</kbd>
              </div>
            ))}
          </div>
          <p className="text-xs text-[var(--text-3)]">{t('set.shortcut.hint')}</p>
        </div>
      )
    }
    if (cat === 'general') {
      if (item === 'updates') return <UpdateSettingsPanel enabled={config?.autoCheckUpdate ?? false} onToggle={(v) => handleToggle('autoCheckUpdate', v)} />
      if (item === 'scale') return <SliderRow label={t('set.ui.scale')} value={Math.round((config?.uiScale ?? 1) * 100)} min={80} max={140} step={5} onChange={(v) => { void handleScaleChange(v) }} />
      if (item === 'autolaunch') return <ToggleRow label={t('set.ui.autolaunch')} checked={config?.autoLaunch ?? false} onChange={(v) => handleToggle('autoLaunch', v)} />
      return <ToggleRow label={t('set.ui.hideTray')} checked={!(config?.disableTray ?? false)} onChange={(v) => handleToggle('disableTray', !v)} />
    }
    if (cat === 'appearance') {
      if (item === 'theme') return (
        <div className="space-y-3">
          {accentOverride && (
            <div className="accent-lock">
              <span className="accent-lock-dot" aria-hidden="true" />
              <div>
                <strong>{t('set.ui.accentFromBackground')}</strong>
                <p>{t('set.ui.accentFromBackgroundHint')}</p>
              </div>
            </div>
          )}
          <div className="preset-grid">
            {THEME_PRESETS.map((preset) => {
              const active = themePreset === preset.id
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => { void handlePresetChange(preset.id) }}
                  aria-pressed={active}
                  className={`preset-tile ${active ? 'is-active' : ''} ${preset.animated ? 'is-live' : ''}`}
                  style={{
                    '--preset-accent': preset.accent,
                    '--preset-accent-2': preset.accent2 ?? preset.accent,
                    '--preset-surface': preset.surface,
                    '--preset-gradient': preset.gradient ?? 'none'
                  } as React.CSSProperties}
                >
                  <span className={`preset-swatch ${preset.animated ? 'is-live' : ''}`}><i /></span>
                  <span>
                    <strong>
                      {preset.label}
                      {preset.animated && <span className="preset-live-badge">{t('set.ui.themeLive')}</span>}
                    </strong>
                    <small>{t(`preset.${preset.id}.hint` as TKey)}</small>
                  </span>
                  <Check className="ui-icon preset-check" />
                </button>
              )
            })}
          </div>
          <p className="text-xs text-[var(--text-3)]">
            {t('set.ui.themeHint')}
          </p>
        </div>
      )
      if (item === 'neon') return (
        <div className="space-y-4">
          <div className="fx-choice-grid" role="group" aria-label={t('set.ui.neonAria')}>
            {([
              { id: 'line', label: t('set.ui.neonLine') },
              { id: 'duo', label: t('set.ui.neonDuo') },
              { id: 'pulse', label: t('set.ui.neonPulse') },
              { id: 'off', label: t('set.ui.neonOff') }
            ] as const).map((option) => {
              const active = neonStyle === option.id
              return (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => { void handleNeonChange(option.id) }}
                  className={'fx-choice fx-choice-' + option.id + (active ? ' is-active' : '')}
                >
                  <span className="fx-choice-sample" aria-hidden="true"><i /></span>
                  <span>{option.label}</span>
                  {active && <Check className="ui-icon ml-auto" />}
                </button>
              )
            })}
          </div>
          <p className="text-xs text-[var(--text-3)]">{t('set.ui.neonHint')}</p>
        </div>
      )
      if (item === 'buttons') return (
        <div className="space-y-2">
          <ToggleRow
            label={t('set.ui.opaqueButtons')}
            checked={opaqueButtons}
            onChange={(v) => { void handleButtonsChange(v) }}
          />
          <p className="text-xs text-[var(--text-3)]">{t('set.ui.opaqueHint')}</p>
        </div>
      )
      if (item === 'sidebar') return (
        <div className="space-y-2">
          <ToggleRow
            label={t('set.ui.sidebarAutoHide')}
            checked={sidebarAutoHide}
            onChange={(v) => { void handleSidebarAutoHide(v) }}
          />
          <p className="text-xs text-[var(--text-3)]">{t('set.ui.sidebarAutoHint')}</p>
        </div>
      )
      return (
        <div className="space-y-3">
          <div className="segmented" role="group" aria-label={t('set.ui.motionAria')}>
            {([
              { id: 'full', label: t('set.ui.motionFull') },
              { id: 'reduced', label: t('set.ui.motionReduced') }
            ] as const).map((level) => {
              const active = level.id === 'reduced' ? motionReduced : !motionReduced
              return (
                <button
                  key={level.id}
                  type="button"
                  onClick={() => { void handleMotionChange(level.id) }}
                  aria-pressed={active}
                  className={active ? 'is-active' : ''}
                >
                  {level.label}
                </button>
              )
            })}
          </div>
          <p className="text-xs text-[var(--text-3)]">
            {t('set.ui.motionHint')}
          </p>
          {osReduced && (
            <p className="text-xs text-[var(--warning)]">
              {t(motionOverride ? 'set.ui.osOverride' : 'set.ui.osReduced')}
            </p>
          )}
        </div>
      )
    }
    if (cat === 'background') {
      if (item === 'type') return (
        <div className="space-y-2">
          <UiSelect
            value={(config?.background?.type ?? 'animated') as BackgroundConfig['type']}
            onChange={(v) => handleBackgroundChange({ type: v })}
            ariaLabel={t('set.item.type')}
            options={[
              { value: 'animated', label: t('set.ui.bgAnimated') },
              { value: 'solid', label: t('set.ui.bgSolid') },
              { value: 'gradient', label: t('set.ui.bgGradient') },
              { value: 'image', label: t('set.ui.bgImage') }
            ]}
          />
          {accentOverride && (
            <p className="text-xs text-[var(--text-3)]">{t('set.ui.accentFollowsBackground')}</p>
          )}
        </div>
      )
      if (item === 'colors') return (
        <div className="space-y-3">
          {(config?.background?.type ?? 'gradient') === 'gradient' && (
            <div className="grid grid-cols-2 gap-3">
              <ColorField
                label={t('set.ui.color1')}
                value={config?.background?.gradientFrom ?? '#0A0A0A'}
                openLabel={t('set.ui.colorOpen')}
                onClick={() => setPickerTarget('gradientFrom')}
              />
              <ColorField
                label={t('set.ui.color2')}
                value={config?.background?.gradientTo ?? '#161616'}
                openLabel={t('set.ui.colorOpen')}
                onClick={() => setPickerTarget('gradientTo')}
              />
            </div>
          )}
          {(config?.background?.type ?? 'gradient') === 'solid' && (
            <ColorField
              label={t('set.ui.color')}
              value={config?.background?.color ?? '#0A0A0A'}
              openLabel={t('set.ui.colorOpen')}
              onClick={() => setPickerTarget('color')}
            />
          )}
          {(config?.background?.type ?? 'gradient') === 'image' && (
            <BackgroundMediaPicker
              mediaPath={config?.background?.mediaPath ?? ''}
              mediaKind={config?.background?.mediaKind}
              history={config?.background?.mediaHistory ?? []}
              busy={mediaBusy}
              onPick={() => void handlePickBackground()}
              onClear={() => void handleClearBackgroundFile()}
              onApply={(entry) => void applyBackgroundMedia(entry.path, entry.kind)}
              onRemove={(file) => void handleRemoveMediaHistory(file)}
              onClearHistory={() => void handleClearMediaHistory()}
            />
          )}
          {(config?.background?.type ?? 'animated') === 'animated' && (
            <p className="text-xs text-[var(--text-3)]">{t('set.ui.animatedNote')}</p>
          )}
          {accentOverride && (
            <div className="accent-preview">
              <span className="accent-preview-dot" aria-hidden="true" />
              <span>{t('set.ui.accentPreview')}</span>
              <code>{accentOverride.accent}</code>
            </div>
          )}
        </div>
      )
      if (item === 'opacity') {
        if ((config?.background?.type ?? 'animated') === 'animated') {
          return <p className="text-xs text-[var(--text-3)]">{t('set.ui.opacityAnimated')}</p>
        }
        return (
          <div>
            <label className="text-sm text-[var(--text-2)] mb-1 block">{t('set.ui.opacity', { percent: Math.round((config?.background?.opacity ?? 1) * 100) })}</label>
            <input type="range" min="0" max="1" step="0.05" value={config?.background?.opacity ?? 1} onChange={(e) => handleBackgroundChange({ opacity: parseFloat(e.target.value) })} className="w-full accent-white" />
          </div>
        )
      }
      return null
    }
    if (cat === 'data') {
      if (item === 'account') return (
        <div className="space-y-3">
          <p className="text-sm text-[var(--text-2)]">{t('account.subtitle')}</p>
          <button onClick={() => navigate('/account')} className="btn-primary">
            <Globe className="ui-icon" /> {t('set.account.open')}
          </button>
          <p className="text-xs text-[var(--text-3)]">{t('account.localHint')}</p>
        </div>
      )
      if (item === 'config') return (
        <div className="flex flex-wrap gap-3">
          <button onClick={handleExportConfig} className="btn-ghost">
            <Download className="ui-icon" /> {t('set.ui.exportConfig')}
          </button>
          <button onClick={handleImportConfig} className="btn-ghost">
            <Upload className="ui-icon" /> {t('set.ui.importConfig')}
          </button>
        </div>
      )
      if (item === 'snapshots') return (
        <div className="space-y-4">
          <div className="snapshot-intro">
            <div>
              <p className="text-sm text-[var(--text-2)]">{t('set.ui.snapshotsHint')}</p>
              <p className="text-xs text-[var(--text-3)] mt-1">{t('set.ui.snapshotsLocal')}</p>
            </div>
            <button
              onClick={() => void handleSnapshotCreate()}
              disabled={snapshotBusy !== null}
              className="btn-primary shrink-0"
            >
              {snapshotBusy === 'create' ? <Loader2 className="ui-icon animate-spin" /> : <History className="ui-icon" />}
              {t('set.ui.snapshotCreate')}
            </button>
          </div>

          {snapshotsLoading ? (
            <div className="flex items-center gap-2 text-xs text-[var(--text-3)] py-4">
              <Loader2 size={14} className="animate-spin" /> {t('set.ui.snapshotsLoading')}
            </div>
          ) : snapshots.length === 0 ? (
            <div className="snapshot-empty">
              <History size={17} />
              <span>{t('set.ui.snapshotEmpty')}</span>
            </div>
          ) : (
            <div className="snapshot-list">
              {snapshots.map((snapshot) => {
                const date = new Date(snapshot.createdAt).toLocaleString(localeTag())
                const services = snapshot.enabledServices
                  .map((key) => t(('nav.' + key) as TKey))
                  .join(' · ')
                const confirm = snapshotConfirm?.id === snapshot.id ? snapshotConfirm.kind : null
                return (
                  <div className="snapshot-row" key={snapshot.id}>
                    <div className="snapshot-row-main">
                      <div className="snapshot-row-head">
                        <History size={13} className="text-[var(--text-3)] shrink-0" />
                        <strong>{t(SNAPSHOT_REASON_KEY[snapshot.reason])}</strong>
                        <span className="snapshot-date">{date}</span>
                      </div>
                      <p className="snapshot-meta">
                        {snapshot.enabledServices.length > 0
                          ? t('set.ui.snapshotServices', { n: snapshot.enabledServices.length })
                          : t('set.ui.snapshotNoServices')}
                        {services ? ` · ${services}` : ''}
                        {snapshot.appVersion ? ` · v${snapshot.appVersion}` : ''}
                      </p>
                    </div>
                    <div className="snapshot-actions">
                      <button
                        onClick={() => setSnapshotConfirm({ id: snapshot.id, kind: 'restore' })}
                        disabled={snapshotBusy !== null}
                        className="btn-ghost"
                      >
                        {snapshotBusy === snapshot.id ? <Loader2 size={13} className="animate-spin" /> : <RotateCcw size={13} />}
                        {t('set.ui.snapshotRestore')}
                      </button>
                      <button
                        onClick={() => setSnapshotConfirm({ id: snapshot.id, kind: 'delete' })}
                        disabled={snapshotBusy !== null}
                        className="btn-ghost is-danger snapshot-delete"
                        aria-label={t('set.ui.snapshotDelete')}
                        title={t('set.ui.snapshotDelete')}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                    {confirm && (
                      <div className="snapshot-confirm" role="group" aria-label={confirm === 'restore' ? t('set.ui.snapshotRestore') : t('set.ui.snapshotDelete')}>
                        <p>{confirm === 'restore' ? t('set.ui.snapshotConfirmRestore') : t('set.ui.snapshotConfirmDelete')}</p>
                        <div className="snapshot-confirm-actions">
                          <button
                            onClick={() => void (confirm === 'restore' ? handleSnapshotRestore(snapshot.id) : handleSnapshotDelete(snapshot.id))}
                            disabled={snapshotBusy !== null}
                            className={confirm === 'restore' ? 'btn-primary' : 'btn-ghost is-danger'}
                          >
                            {confirm === 'restore' ? t('set.ui.snapshotRestore') : t('set.ui.snapshotDelete')}
                          </button>
                          <button
                            onClick={() => setSnapshotConfirm(null)}
                            disabled={snapshotBusy !== null}
                            className="btn-ghost"
                          >
                            {t('set.ui.snapshotCancel')}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )
      return (
        <button onClick={handleExportLogs} className="btn-ghost">
          <FileText className="ui-icon" /> {t('set.ui.exportLogs')}
        </button>
      )
    }
    if (cat === 'diagnostics') {
      if (item === 'run') return (
        <div className="space-y-4">
          <button
            onClick={handleRunDiag}
            disabled={diagLoading}
            className="btn-primary"
          >
            {diagLoading ? <Loader2 className="ui-icon animate-spin" /> : <Activity className="ui-icon" />}
            {diagLoading ? t('diag.checking') : t('diag.run')}
          </button>
          {diagReport && (
            <div className="grid grid-cols-2 gap-2">
              {[
                { key: 'binaries', icon: HardDrive, tKey: 'diag.binaries', items: diagReport.binaries },
                { key: 'dns', icon: Globe, tKey: 'diag.dns', items: diagReport.dns },
                { key: 'connectivity', icon: Activity, tKey: 'diag.connectivity', items: diagReport.connectivity },
                { key: 'system', icon: Cpu, tKey: 'diag.system', items: diagReport.system }
              ].map((s) => {
                const SIcon = s.icon
                const fails = s.items.filter((x) => x.status === 'fail').length
                const warns = s.items.filter((x) => x.status === 'warn').length
                return (
                  <button
                    key={s.key}
                    onClick={() => setSelected({ cat: 'diagnostics', item: s.key })}
                    className="flex items-center gap-2 bg-[var(--wash)] border border-[var(--line-soft)] rounded-lg px-3 py-2 hover:bg-[var(--wash-hover)] cursor-pointer transition-colors text-left"
                  >
                    <SIcon className="ui-icon text-[var(--text-3)]" />
                    <span className="text-xs text-[var(--text-2)]">{t(s.tKey as TKey)}</span>
                    <span className={`ml-auto text-[10px] ${fails ? 'text-[var(--text-3)]' : warns ? 'text-[var(--text-2)]' : 'text-[var(--text-1)]'}`}>
                      {fails ? t('set.ui.fails', { n: fails }) : warns ? t('set.ui.warns', { n: warns }) : 'OK'}
                    </span>
                  </button>
                )
              })}
            </div>
          )}
        </div>
      )
      const sections: Record<string, DiagResult[] | undefined> = {
        binaries: diagReport?.binaries,
        dns: diagReport?.dns,
        connectivity: diagReport?.connectivity,
        system: diagReport?.system
      }
      const list = sections[item]
      if (!list) return <p className="text-sm text-[var(--text-3)]">{t('set.ui.noReport')}</p>
      return renderDiagList(list)
    }
    if (cat === 'hosts') {
      if (item === 'generate') return (
        <div className="space-y-3">
          <textarea
            value={hostsDomainInput}
            onChange={(e) => setHostsDomainInput(e.target.value)}
            placeholder={'example.com\nsubdomain.example.com'}
            className="w-full h-28 bg-[var(--wash)] border border-[var(--line)] rounded-lg p-3 text-xs resize-none focus:outline-none focus:border-[var(--line-strong)] transition-colors font-mono placeholder:text-[var(--text-3)]"
          />
          <button onClick={handleHostsApply} className="btn-primary">
            <FileText className="ui-icon" /> {t('set.ui.generate')}
          </button>
        </div>
      )
      if (item === 'entries') return (
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <span className={`w-2.5 h-2.5 rounded-full ${hostsState.active ? 'bg-[var(--accent)]' : 'bg-[var(--text-3)]'}`} />
            <span className="text-xs text-[var(--text-2)]">{hostsState.active ? t('set.ui.hostsActive', { n: hostsState.entries.length }) : t('set.ui.hostsInactive')}</span>
          </div>
          {hostsState.entries.length > 0 && (
            <div className="max-h-48 overflow-y-auto space-y-0.5 bg-[var(--wash)] border border-[var(--line-soft)] rounded-lg p-3">
              {hostsState.entries.map((e, i) => (
                <div key={i} className="text-[11px] text-[var(--text-3)] font-mono">{e}</div>
              ))}
            </div>
          )}
          <button onClick={handleHostsRemove} disabled={!hostsState.active} className="btn-ghost">
            {t('hosts.remove')}
          </button>
        </div>
      )
      return (
        <div className="space-y-3">
          <p className="text-xs text-[var(--text-2)]">{hostsState.backupExists ? t('set.ui.backupExists') : t('set.ui.backupMissing')}</p>
          <button onClick={handleHostsRestore} disabled={!hostsState.backupExists} className="btn-ghost">
            {t('hosts.restoreBackup')}
          </button>
        </div>
      )
    }
    if (cat === 'app') {
      if (item === 'restart') return (
        <button onClick={() => appRelaunch()} className="btn-ghost">
          <RefreshCw className="ui-icon" /> {t('set.item.restart')}
        </button>
      )
      return (
        <button onClick={() => appQuit()} className="btn-ghost !text-[var(--text-2)] !border-[var(--line-strong)] hover:!bg-[var(--wash-hover)]">
          <X className="ui-icon" /> {t('set.item.quit')}
        </button>
      )
    }
    return null
  }


  // На узком экране панель параметров уходит ниже плиток: без прокрутки клик по
  // категории выглядел бы как «ничего не произошло». Ждём, пока React отрисует
  // новую категорию (её высота меняется), и только тогда подкручиваем к панели.
  const selectCategory = (key: CatKey): void => {
    categoryPicked.current = true
    setOpenCat(key)
  }

  useEffect(() => {
    if (!openCat || !categoryPicked.current || window.innerWidth >= 1024) return
    const id = window.setTimeout(() => {
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      panelRef.current?.scrollIntoView({ block: 'nearest', behavior: reduced ? 'auto' : 'smooth' })
    }, 140)
    return () => window.clearTimeout(id)
  }, [openCat])
  const selectedCat = CATEGORIES.find((c) => c.key === selected?.cat)
  const SelectedIcon = selectedCat?.icon

  return (
    // Без вложенного скроллера: прокруткой занимается общий контейнер App.tsx.
    // Отступы и ширина — от .page-shell, как на Главной.
    <main className="page-shell">
        <PageHeader
          icon={<Settings2 size={26} />}
          accent="white"
          eyebrow={t('nav.workspace')}
          back="/home"
          title={t('nav.settings')}
          subtitle={`Underworld v${version}`}
        />

        {/* Язык интерфейса — отдельной строкой над разделами: переключение не
            должно требовать поиска по категориям, а применяется оно сразу. */}
        <div className="uw-panel flex items-center gap-3 px-4 py-2.5">
          <Globe size={15} className="text-[var(--text-2)]" />
          <div className="flex flex-col">
            <span className="text-xs font-medium text-[var(--text-1)]">{t('settings.language')}</span>
            <span className="text-[11px] text-[var(--text-3)]">{t('settings.languageNote')}</span>
          </div>
          <div className="segmented ml-auto" role="group" aria-label={t('settings.language')}>
            {LOCALES.map((item) => (
              <button
                key={item.value}
                type="button"
                onClick={() => setLocale(item.value)}
                aria-pressed={locale === item.value}
                className={locale === item.value ? 'is-active' : ''}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {CATEGORIES.map((cat) => {
              const Icon = cat.icon
              const open = openCat === cat.key
              return (
                <button
                  key={cat.key}
                  onClick={() => selectCategory(cat.key)}
                  aria-pressed={open}
                  title={t(cat.titleKey)}
                  className={`set-cat ${open ? 'is-open' : ''}`}
                >
                  <span className="set-cat-top">
                    <span className="set-cat-icon"><Icon size={16} strokeWidth={1.5} /></span>
                    <span className="set-cat-count">{cat.items.length}</span>
                  </span>
                  <span className="set-cat-name">{t(cat.titleKey)}</span>
                </button>
              )
            })}
      </div>

      {/* Панель параметров — во всю ширину под разделами: колонка из семи
          плиток всегда выше одного контрола и оставляла пустоту сбоку. */}
      <div ref={panelRef} className="uw-panel p-6 w-full overflow-hidden">
            {selected ? (
              <div>
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h2 className="text-base font-semibold">
                      {selectedCat ? t(selectedCat.titleKey) : ''}
                    </h2>
                  </div>
                  {SelectedIcon && <SelectedIcon className="ui-icon shrink-0 text-[var(--text-3)]" size={18} strokeWidth={1.5} />}
                </div>

                <div className="flex flex-wrap gap-1.5 mt-4">
                  {selectedCat?.items.map((it) => {
                    const active = selected.item === it.key
                    return (
                      <button
                        key={it.key}
                        type="button"
                        onClick={() => setSelected({ cat: selected.cat, item: it.key })}
                        aria-pressed={active}
                        className={`px-3 py-1.5 rounded-full border text-xs transition-colors cursor-pointer ${
                          active ? 'bg-[var(--accent-soft)] border-[var(--accent-line)] text-[var(--text-1)]' : 'border-[var(--line)] text-[var(--text-2)] hover:bg-[var(--wash)] hover:text-[var(--text-1)]'
                        }`}
                      >
                        {t(it.labelKey)}
                      </button>
                    )
                  })}
                </div>

                <motion.div
                  key={`${selected.cat}/${selected.item}`}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.18 }}
                  className="mt-5 pt-5 border-t border-[var(--line-soft)]"
                >
                  {renderDetail()}
                </motion.div>
              </div>
            ) : (
              <div className="flex items-center justify-center py-12">
                <p className="text-sm text-[var(--text-3)] text-center max-w-[240px]">
                  {t('set.ui.pick')}
                </p>
              </div>
            )}
      </div>

      <ColorWheelPicker
        open={pickerTarget !== null}
        color={pickerColor}
        title={pickerTitle}
        onClose={closePicker}
        onCommit={commitPickerColor}
      />
    </main>
  )
}

export default SettingsPage