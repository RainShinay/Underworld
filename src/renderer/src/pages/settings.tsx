import React, { useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  getAppConfig, patchAppConfig, getAppVersion, appQuit, appRelaunch,
  exportConfig, importConfig, exportLogs, setAutoLaunch,
  runDiagnostics,
  hostsStatus, hostsGenerate, hostsApply, hostsRemove, hostsRestore
} from '@renderer/utils/ipc'
import { toast } from 'sonner'
import {
  Download, Upload, FileText, RefreshCw, X, Palette, Settings2, Activity,
  HardDrive, Globe, Cpu, Loader2, Database, ChevronDown
} from 'lucide-react'
import PageHeader from '@renderer/components/page-header'

type CatKey = 'general' | 'background' | 'data' | 'diagnostics' | 'hosts' | 'app'

interface CatItem { key: string; label: string }
interface CatDef {
  key: CatKey
  title: string
  icon: React.ComponentType<{ size?: number | string; className?: string; strokeWidth?: number | string }>
  items: CatItem[]
}

const CATEGORIES: CatDef[] = [
  { key: 'general', title: 'Общие', icon: Settings2, items: [
    { key: 'updates', label: 'Автопроверка обновлений' },
    { key: 'autolaunch', label: 'Автозапуск при входе' },
    { key: 'tray', label: 'Поведение трея' },
    { key: 'scale', label: 'Масштаб интерфейса' }
  ] },
  { key: 'background', title: 'Фон', icon: Palette, items: [
    { key: 'type', label: 'Тип фона' },
    { key: 'colors', label: 'Цвета' },
    { key: 'opacity', label: 'Прозрачность' },
    { key: 'glass', label: 'Glassmorphism' }
  ] },
  { key: 'data', title: 'Данные', icon: Database, items: [
    { key: 'config', label: 'Конфигурация' },
    { key: 'logs', label: 'Логи' }
  ] },
  { key: 'diagnostics', title: 'Диагностика', icon: Activity, items: [
    { key: 'run', label: 'Запуск и сводка' },
    { key: 'binaries', label: 'Бинарники' },
    { key: 'dns', label: 'DNS' },
    { key: 'connectivity', label: 'Подключение' },
    { key: 'system', label: 'Система' }
  ] },
  { key: 'hosts', title: 'Генератор Hosts', icon: FileText, items: [
    { key: 'generate', label: 'Генерация и применение' },
    { key: 'entries', label: 'Активные записи' },
    { key: 'backup', label: 'Бэкап и восстановление' }
  ] },
  { key: 'app', title: 'Приложение', icon: RefreshCw, items: [
    { key: 'restart', label: 'Перезапуск' },
    { key: 'quit', label: 'Выход' }
  ] }
]

// Категории группируются в строки по две. Плитки живут в сетке 2xN, а раскрытый
// список настроек выезжает отдельной полосой под своей строкой — раньше он был
// элементом той же grid-колонки с col-span-2, и CSS Grid уносил его в новую
// строку, оставляя «дыру» и сдвигая соседние плитки.
const CATEGORY_ROWS: CatDef[][] = Array.from(
  { length: Math.ceil(CATEGORIES.length / 2) },
  (_, i) => CATEGORIES.slice(i * 2, i * 2 + 2)
)

function DiagStatusIcon({ status }: { status: 'ok' | 'warn' | 'fail' }): React.ReactElement {
  if (status === 'ok') return <span className="w-2.5 h-2.5 rounded-full bg-white inline-block shrink-0" />
  if (status === 'warn') return <span className="w-2.5 h-2.5 rounded-full bg-neutral-500 inline-block shrink-0" />
  return <span className="w-2.5 h-2.5 rounded-full bg-neutral-700 inline-block shrink-0" />
}

function ToggleRow({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }): React.ReactElement {
  return (
    <div className="flex items-center justify-between py-2 gap-4">
      <span className="text-sm text-neutral-300">{label}</span>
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
    setLocal(null)
    onChange(v)
  }
  return (
    <div className="py-2 space-y-2.5">
      <div className="flex items-center justify-between gap-4">
        <span className="text-sm text-neutral-300">{label}</span>
        <span className="text-xs text-neutral-400 tabular-nums">{shown}%</span>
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

const SettingsPage: React.FC = () => {
  const [config, setConfig] = useState<AppConfig | null>(null)
  const [version, setVersion] = useState('')
  const [openCat, setOpenCat] = useState<CatKey | null>('general')
  const [selected, setSelected] = useState<{ cat: CatKey; item: string } | null>(null)
  const [diagReport, setDiagReport] = useState<DiagnosticsReport | null>(null)
  const [diagLoading, setDiagLoading] = useState(false)
  const [hostsState, setHostsState] = useState<{ active: boolean; entries: string[]; backupExists: boolean }>({ active: false, entries: [], backupExists: false })
  const [hostsDomainInput, setHostsDomainInput] = useState('')

  useEffect(() => {
    getAppConfig().then(setConfig).catch(() => void 0)
    getAppVersion().then(setVersion).catch(() => void 0)
    hostsStatus().then(setHostsState).catch(() => void 0)
  }, [])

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

  const handleToggle = async (key: keyof AppConfig, value: boolean): Promise<void> => {
    try {
      await patchAppConfig({ [key]: value } as Partial<AppConfig>)
      setConfig((prev) => prev ? { ...prev, [key]: value } : prev)
      if (key === 'autoLaunch') await setAutoLaunch(value)
    } catch (e) { toast.error(`${e}`) }
  }

  const handleExportConfig = async (): Promise<void> => {
    try {
      const path = await exportConfig()
      if (path) toast.success(`Конфигурация сохранена: ${path}`)
    } catch (e) { toast.error(`Ошибка экспорта: ${e}`) }
  }

  const handleImportConfig = async (): Promise<void> => {
    try {
      const ok = await importConfig()
      if (ok) {
        toast.success('Конфигурация импортирована')
        setConfig(await getAppConfig())
      }
    } catch (e) { toast.error(`Ошибка импорта: ${e}`) }
  }

  const handleExportLogs = async (): Promise<void> => {
    try {
      const path = await exportLogs()
      if (path) toast.success(`Логи сохранены: ${path}`)
    } catch (e) { toast.error(`Ошибка экспорта логов: ${e}`) }
  }

  const handleRunDiag = async (): Promise<void> => {
    setDiagLoading(true)
    try {
      setDiagReport(await runDiagnostics())
      toast.success('Диагностика завершена')
    } catch (e) { toast.error(`Ошибка диагностики: ${e}`) } finally { setDiagLoading(false) }
  }

  const refreshHosts = async (): Promise<void> => {
    try { setHostsState(await hostsStatus()) } catch { /* noop */ }
  }

  const handleHostsApply = async (): Promise<void> => {
    const domains = hostsDomainInput.split('\n').map((d) => d.trim()).filter(Boolean)
    if (!domains.length) { toast.error('Введите хотя бы один домен'); return }
    try {
      const entries = await hostsGenerate(domains)
      await hostsApply(entries)
      toast.success(`Применено ${entries.length} записей`)
      setHostsDomainInput('')
      await refreshHosts()
    } catch (e) { toast.error(`${e}`) }
  }

  const handleHostsRemove = async (): Promise<void> => {
    try { await hostsRemove(); toast.success('Записи удалены из hosts'); await refreshHosts() } catch (e) { toast.error(`${e}`) }
  }

  const handleHostsRestore = async (): Promise<void> => {
    try { await hostsRestore(); toast.success('Hosts восстановлен из бэкапа'); await refreshHosts() } catch (e) { toast.error(`${e}`) }
  }

  const handleBackgroundChange = async (patch: Partial<BackgroundConfig>): Promise<void> => {
    try {
      const currentBg = config?.background ?? { type: 'gradient' as const }
      const newBg = { ...currentBg, ...patch }
      await patchAppConfig({ background: newBg } as Partial<AppConfig>)
      setConfig((prev) => prev ? { ...prev, background: newBg } : prev)
    } catch (e) { toast.error(`${e}`) }
  }

  const renderDiagList = (items: DiagResult[]): React.ReactElement => (
    <div className="space-y-1.5">
      {items.map((item, i) => (
        <div key={i} className="flex items-center gap-2 text-xs bg-white/[0.03] border border-white/[0.06] rounded-lg px-3 py-2">
          <DiagStatusIcon status={item.status} />
          <span className="text-neutral-300">{item.name}</span>
          <span className="text-neutral-500 ml-auto truncate max-w-[45%]" title={item.detail}>{item.detail}</span>
        </div>
      ))}
    </div>
  )

  const renderDetail = (): React.ReactNode => {
    if (!selected) return null
    const { cat, item } = selected
    if (cat === 'general') {
      if (item === 'updates') return <ToggleRow label="Автопроверка обновлений" checked={config?.autoCheckUpdate ?? false} onChange={(v) => handleToggle('autoCheckUpdate', v)} />
      if (item === 'scale') return <SliderRow label="Масштаб интерфейса" value={Math.round((config?.uiScale ?? 1) * 100)} min={80} max={140} step={5} onChange={(v) => { document.documentElement.style.setProperty('--ui-scale', String(v / 100)); void patchAppConfig({ uiScale: v / 100 }) }} />
      if (item === 'autolaunch') return <ToggleRow label="Автозапуск при входе в систему" checked={config?.autoLaunch ?? false} onChange={(v) => handleToggle('autoLaunch', v)} />
      return <ToggleRow label="Скрывать в трей при закрытии" checked={!(config?.disableTray ?? false)} onChange={(v) => handleToggle('disableTray', !v)} />
    }
    if (cat === 'background') {
      if (item === 'type') return (
        <select
          value={config?.background?.type ?? 'animated'}
          onChange={(e) => handleBackgroundChange({ type: e.target.value as BackgroundConfig['type'] })}
          className="w-full bg-white/[0.04] border border-white/10 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-white/25 transition-colors [&>option]:bg-neutral-900"
        >
          <option value="animated">Анимированный (сакура)</option>
          <option value="solid">Сплошной цвет</option>
          <option value="gradient">Градиент</option>
          <option value="image">Изображение</option>
        </select>
      )
      if (item === 'colors') return (
        <div className="space-y-3">
          {(config?.background?.type ?? 'gradient') === 'gradient' && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-sm text-neutral-300 mb-1 block">Цвет 1</label>
                <input type="color" value={config?.background?.gradientFrom ?? '#0a0a0a'} onChange={(e) => handleBackgroundChange({ gradientFrom: e.target.value })} className="w-full h-8 rounded cursor-pointer bg-transparent" />
              </div>
              <div>
                <label className="text-sm text-neutral-300 mb-1 block">Цвет 2</label>
                <input type="color" value={config?.background?.gradientTo ?? '#161616'} onChange={(e) => handleBackgroundChange({ gradientTo: e.target.value })} className="w-full h-8 rounded cursor-pointer bg-transparent" />
              </div>
            </div>
          )}
          {(config?.background?.type ?? 'gradient') === 'solid' && (
            <div>
              <label className="text-sm text-neutral-300 mb-1 block">Цвет</label>
              <input type="color" value={config?.background?.color ?? '#0a0a0a'} onChange={(e) => handleBackgroundChange({ color: e.target.value })} className="w-full h-8 rounded cursor-pointer bg-transparent" />
            </div>
          )}
          {(config?.background?.type ?? 'gradient') === 'image' && (
            <div>
              <label className="text-sm text-neutral-300 mb-1 block">Путь к изображению</label>
              <input type="text" value={config?.background?.imageUrl ?? ''} onChange={(e) => handleBackgroundChange({ imageUrl: e.target.value })} placeholder="C:\path\to\image.png" className="w-full bg-white/[0.04] border border-white/10 rounded-lg px-3 py-2 text-xs font-mono focus:outline-none focus:border-white/25 transition-colors placeholder:text-neutral-600" />
            </div>
          )}
          {(config?.background?.type ?? 'animated') === 'animated' && (
            <p className="text-xs text-neutral-500">Анимированный фон: aurora-градиент и чёрно-белые лепестки сакуры. Цвета не настраиваются.</p>
          )}
        </div>
      )
      if (item === 'opacity') {
        if ((config?.background?.type ?? 'animated') === 'animated') {
          return <p className="text-xs text-neutral-500">Для анимированного фона прозрачность не настраивается.</p>
        }
        return (
          <div>
            <label className="text-sm text-neutral-300 mb-1 block">Прозрачность фона: {Math.round((config?.background?.opacity ?? 1) * 100)}%</label>
            <input type="range" min="0" max="1" step="0.05" value={config?.background?.opacity ?? 1} onChange={(e) => handleBackgroundChange({ opacity: parseFloat(e.target.value) })} className="w-full accent-white" />
          </div>
        )
      }
      return <ToggleRow label="Glassmorphism-эффект" checked={config?.background?.glassmorphism ?? true} onChange={(v) => handleBackgroundChange({ glassmorphism: v })} />
    }
    if (cat === 'data') {
      if (item === 'config') return (
        <div className="flex flex-wrap gap-3">
          <button onClick={handleExportConfig} className="btn-ghost">
            <Download className="ui-icon" /> Экспорт конфига
          </button>
          <button onClick={handleImportConfig} className="btn-ghost">
            <Upload className="ui-icon" /> Импорт конфига
          </button>
        </div>
      )
      return (
        <button onClick={handleExportLogs} className="btn-ghost">
          <FileText className="ui-icon" /> Экспорт логов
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
            {diagLoading ? 'Проверка…' : 'Запустить диагностику'}
          </button>
          {diagReport && (
            <div className="grid grid-cols-2 gap-2">
              {[
                { key: 'binaries', icon: HardDrive, t: 'Бинарники', items: diagReport.binaries },
                { key: 'dns', icon: Globe, t: 'DNS', items: diagReport.dns },
                { key: 'connectivity', icon: Activity, t: 'Подключение', items: diagReport.connectivity },
                { key: 'system', icon: Cpu, t: 'Система', items: diagReport.system }
              ].map((s) => {
                const SIcon = s.icon
                const fails = s.items.filter((x) => x.status === 'fail').length
                const warns = s.items.filter((x) => x.status === 'warn').length
                return (
                  <button
                    key={s.key}
                    onClick={() => setSelected({ cat: 'diagnostics', item: s.key })}
                    className="flex items-center gap-2 bg-white/[0.03] border border-white/[0.06] rounded-lg px-3 py-2 hover:bg-white/[0.07] cursor-pointer transition-colors text-left"
                  >
                    <SIcon className="ui-icon text-neutral-500" />
                    <span className="text-xs text-neutral-300">{s.t}</span>
                    <span className={`ml-auto text-[10px] ${fails ? 'text-neutral-500' : warns ? 'text-neutral-400' : 'text-white'}`}>
                      {fails ? `${fails} ошиб.` : warns ? `${warns} пред.` : 'OK'}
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
      if (!list) return <p className="text-sm text-neutral-500">Отчёт отсутствует — запустите диагностику в разделе «Запуск и сводка».</p>
      return renderDiagList(list)
    }
    if (cat === 'hosts') {
      if (item === 'generate') return (
        <div className="space-y-3">
          <textarea
            value={hostsDomainInput}
            onChange={(e) => setHostsDomainInput(e.target.value)}
            placeholder={'example.com\nsubdomain.example.com'}
            className="w-full h-28 bg-white/[0.04] border border-white/10 rounded-lg p-3 text-xs resize-none focus:outline-none focus:border-white/25 transition-colors font-mono placeholder:text-neutral-600"
          />
          <button onClick={handleHostsApply} className="btn-primary">
            <FileText className="ui-icon" /> Сгенерировать и применить
          </button>
        </div>
      )
      if (item === 'entries') return (
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <span className={`w-2.5 h-2.5 rounded-full ${hostsState.active ? 'bg-white animate-pulse-glow' : 'bg-neutral-600'}`} />
            <span className="text-xs text-neutral-400">{hostsState.active ? `Активно (${hostsState.entries.length} записей)` : 'Не активно'}</span>
          </div>
          {hostsState.entries.length > 0 && (
            <div className="max-h-48 overflow-y-auto space-y-0.5 bg-white/[0.03] border border-white/[0.06] rounded-lg p-3">
              {hostsState.entries.map((e, i) => (
                <div key={i} className="text-[11px] text-neutral-500 font-mono">{e}</div>
              ))}
            </div>
          )}
          <button onClick={handleHostsRemove} disabled={!hostsState.active} className="btn-ghost">
            Удалить записи
          </button>
        </div>
      )
      return (
        <div className="space-y-3">
          <p className="text-xs text-neutral-400">{hostsState.backupExists ? 'Резервная копия hosts существует.' : 'Резервной копии hosts нет.'}</p>
          <button onClick={handleHostsRestore} disabled={!hostsState.backupExists} className="btn-ghost">
            Восстановить бэкап
          </button>
        </div>
      )
    }
    if (cat === 'app') {
      if (item === 'restart') return (
        <button onClick={() => appRelaunch()} className="btn-ghost">
          <RefreshCw className="ui-icon" /> Перезапуск
        </button>
      )
      return (
        <button onClick={() => appQuit()} className="btn-ghost !text-neutral-300 !border-white/20 hover:!bg-white/10">
          <X className="ui-icon" /> Выход
        </button>
      )
    }
    return null
  }

  return (
    // Без вложенного скроллера: прокруткой занимается общий контейнер App.tsx.
    // `my-auto` вместо `justify-center` — контент центрируется, пока он короче
    // вьюпорта, но при переполнении верхняя часть остаётся доступной
    // (justify-center в flex-колонке обрезает верх и вызывает скачки).
    <div className="min-h-full flex flex-col">
      <div className="max-w-6xl w-full mx-auto px-8 py-8 my-auto flex flex-col gap-4">
        <PageHeader
          icon={<Settings2 size={26} />}
          accent="white"
          title="Настройки"
          subtitle={`Underworld v${version}`}
        />

        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] gap-6 items-start">
          <div className="flex flex-col gap-3">
            {CATEGORY_ROWS.map((row, rowIdx) => {
              const openInRow = row.find((c) => c.key === openCat) ?? null
              return (
                <div key={`row-${rowIdx}`} className="flex flex-col gap-3">
                  <div className="grid grid-cols-2 gap-3">
                    {row.map((cat) => {
                      const Icon = cat.icon
                      const open = openCat === cat.key
                      return (
                        <button
                          key={cat.key}
                          onClick={() => setOpenCat(open ? null : cat.key)}
                          className={`aspect-square w-full flex flex-col items-center justify-center gap-2 rounded-2xl border p-3 transition-all duration-200 cursor-pointer neon neon-sm ${
                            open ? 'bg-white/[0.08] border-white/25 neon-strong' : 'bg-white/[0.03] border-white/10 hover:bg-white/[0.06]'
                          }`}
                        >
                          <Icon className="ui-icon-lg shrink-0 text-neutral-200" strokeWidth={1.5} />
                          <span className="text-xs font-medium text-neutral-200 text-center leading-tight">{cat.title}</span>
                          <ChevronDown className={`ui-icon shrink-0 text-neutral-500 transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
                        </button>
                      )
                    })}
                  </div>

                  <AnimatePresence initial={false}>
                    {openInRow && (
                      <motion.div
                        key={openInRow.key}
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.2 }}
                        className="overflow-hidden"
                      >
                        <div className="rounded-xl border border-white/10 bg-white/[0.03] p-1.5 grid grid-cols-2 gap-1">
                          {openInRow.items.map((it) => (
                            <button
                              key={it.key}
                              onClick={() => setSelected({ cat: openInRow.key, item: it.key })}
                              className={`w-full text-left px-2.5 py-2 rounded-lg text-xs transition-colors cursor-pointer truncate ${
                                selected?.cat === openInRow.key && selected?.item === it.key
                                  ? 'bg-white/10 text-white'
                                  : 'text-neutral-400 hover:bg-white/5 hover:text-neutral-200'
                              }`}
                            >
                              {it.label}
                            </button>
                          ))}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              )
            })}
          </div>

          <div
            className="glass rounded-2xl p-6 h-fit w-full overflow-hidden"
          >
            {selected ? (
              <motion.div
                key={`${selected.cat}/${selected.item}`}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2 }}
              >
                <h2 className="text-base font-semibold mb-1">
                  {CATEGORIES.find((c) => c.key === selected.cat)?.title}
                </h2>
                <p className="text-xs text-neutral-500 mb-5">
                  {CATEGORIES.find((c) => c.key === selected.cat)?.items.find((i) => i.key === selected.item)?.label}
                </p>
                {renderDetail()}
              </motion.div>
            ) : (
              <div className="flex items-center justify-center py-12">
                <p className="text-sm text-neutral-500 text-center max-w-[240px]">
                  Выберите категорию и настройку слева — она откроется в этом окне
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

export default SettingsPage