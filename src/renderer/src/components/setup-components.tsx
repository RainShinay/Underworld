import React, { useCallback, useEffect, useState } from 'react'
import { CheckCircle2, Loader2, RefreshCw, AlertTriangle } from 'lucide-react'
import { toast } from 'sonner'
import { useT } from '@renderer/i18n'
import {
  binariesStatus,
  tgwsCheckUpdate,
  tgwsInstallUpdate,
  zapretCheckUpdate,
  zapretInstallUpdate,
  warpCheckUpdate,
  warpInstallUpdate,
  type BinaryStatus
} from '@renderer/utils/ipc'

type Kind = 'tgws' | 'zapret' | 'warp'

interface UpdateInfo {
  installed?: string
  latest?: string
  hasUpdate: boolean
  assetUrl?: string
  error?: string
}

const KINDS: Kind[] = ['tgws', 'zapret', 'warp']

const LABELS: Record<Kind, string> = {
  tgws: 'TG WS Proxy',
  zapret: 'Zapret (winws)',
  warp: 'WARP+'
}

const CHECKS: Record<Kind, (force: boolean) => Promise<UpdateInfo>> = {
  tgws: (force) => tgwsCheckUpdate(force),
  zapret: (force) => zapretCheckUpdate(force),
  warp: (force) => warpCheckUpdate(force)
}

const INSTALLS: Record<Kind, (url: string, version?: string) => Promise<unknown>> = {
  tgws: (url, version) => tgwsInstallUpdate(url, version),
  zapret: (url, version) => zapretInstallUpdate(url, version),
  warp: (url, version) => warpInstallUpdate(url, version)
}

/**
 * Первый запуск: без бинарников сервисы не стартуют, а раньше приложение
 * узнавало об этом только после нажатия «Запустить». Карточка показывает
 * наличие файлов и даёт установить/обновить каждый компонент.
 */
const SetupComponents: React.FC<{ onInstalled?: () => void }> = ({ onInstalled }) => {
  const t = useT()
  const [bins, setBins] = useState<BinaryStatus[] | null>(null)
  const [infos, setInfos] = useState<Partial<Record<Kind, UpdateInfo>>>({})
  const [loading, setLoading] = useState(true)
  const [installing, setInstalling] = useState<Kind | null>(null)

  const load = useCallback(async (force = false): Promise<void> => {
    setLoading(true)
    try {
      const list = await binariesStatus()
      setBins(list)
      // Проверка обновлений ходит в GitHub: если он недоступен, компонент
      // всё равно покажет «не установлен», а не пустой экран.
      const checked = await Promise.allSettled(KINDS.map((k) => CHECKS[k](force)))
      const next: Partial<Record<Kind, UpdateInfo>> = {}
      checked.forEach((res, i) => {
        if (res.status === 'fulfilled') next[KINDS[i]] = res.value
      })
      setInfos(next)
    } catch (e) {
      toast.error(t('setup.checkErrorToast', { error: String(e) }))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load(false)
  }, [load])

  const installedCount = bins?.filter((b) => b.installed).length ?? 0

  const handleInstall = async (kind: Kind): Promise<void> => {
    const info = infos[kind]
    if (!info?.assetUrl) return
    setInstalling(kind)
    try {
      await INSTALLS[kind](info.assetUrl, info.latest)
      toast.success(t('setup.installedToast', { name: LABELS[kind] }))
      // Сайдбар и другие экраны держат свой снимок наличия файлов — сообщаем им.
      window.dispatchEvent(new Event('underworld:binaries-changed'))
      await load(true)
      onInstalled?.()
    } catch (e) {
      toast.error(t('setup.installError', { name: LABELS[kind], error: String(e) }))
    } finally {
      setInstalling(null)
    }
  }

  return (
    <section className="setup-card">
      <div className="setup-card-head">
        <div className="setup-card-title">
          <strong>
            {t('setup.title', { installed: installedCount, total: KINDS.length })}
          </strong>
          <span>{t('setup.hint')}</span>
        </div>
        <button onClick={() => void load(true)} disabled={loading} className="setup-refresh">
          {loading ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} />}
          {t('common.check')}
        </button>
      </div>

      <div className="setup-rows">
        {KINDS.map((kind) => {
          const info = infos[kind]
          const row = bins?.[KINDS.indexOf(kind)]
          const isInstalled = Boolean(row?.installed)
          const installed = info?.installed
          const path = row?.path
          return (
            <div key={kind} className={`setup-row ${isInstalled ? '' : 'is-missing'}`}>
              <span className={`setup-dot ${isInstalled ? 'is-ok' : 'is-missing'}`} />
              <div className="setup-row-main">
                <strong>{LABELS[kind]}</strong>
                <span className="setup-row-sub">
                  {isInstalled ? (installed ? t('setup.installedVersion', { version: installed }) : t('common.installed')) : t('common.notInstalled')}
                </span>
                {!isInstalled && info?.error && (
                  <span className="setup-row-warn">
                    <AlertTriangle size={12} />
                    {t('setup.checkError', { error: info.error })}
                  </span>
                )}
                {!isInstalled && !info?.error && !info?.assetUrl && !loading && (
                  <span className="setup-row-warn">{t('setup.noAsset')}</span>
                )}
                {!isInstalled && path && <span className="setup-row-path" title={path}>{path}</span>}
              </div>
              <div className="setup-row-actions">
                {isInstalled ? (
                  info?.hasUpdate && info.assetUrl ? (
                    <button onClick={() => void handleInstall(kind)} disabled={installing !== null} className="setup-btn">
                      {installing === kind ? <Loader2 size={12} className="animate-spin" /> : null}
                      {t('setup.update', { version: info.latest ?? '' })}
                    </button>
                  ) : (
                    <CheckCircle2 size={16} className="text-[var(--accent)]" />
                  )
                ) : info?.assetUrl ? (
                  <button onClick={() => void handleInstall(kind)} disabled={installing !== null} className="setup-btn">
                    {installing === kind ? <Loader2 size={12} className="animate-spin" /> : null}
                    {info.latest ? t('setup.installVersion', { version: info.latest }) : t('common.install')}
                  </button>
                ) : (
                  <button onClick={() => void load(true)} disabled={loading} className="setup-btn setup-btn-ghost">
                    {loading ? <Loader2 size={12} className="animate-spin" /> : <RefreshCw size={12} />}
                    {t('common.retry')}
                  </button>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}

export default SetupComponents
