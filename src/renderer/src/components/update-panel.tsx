import React from 'react'
import { DownloadCloud, Loader2, RefreshCw } from 'lucide-react'
import { useT } from '@renderer/i18n'

export interface UpdateInfoLike {
  installed?: string
  latest?: string
  hasUpdate: boolean
  assetUrl?: string
  error?: string
}

interface UpdatePanelProps {
  update: UpdateInfoLike | null
  checking: boolean
  installing: boolean
  onCheck: () => void
  onInstall: () => void
}

function InfoRow({ label, value }: { label: string; value: string }): React.ReactElement {
  return (
    <div className="flex items-center justify-between gap-4 text-xs">
      <span className="text-[var(--text-3)]">{label}</span>
      <span className="text-[var(--text-1)] font-mono tabular-nums text-right">{value}</span>
    </div>
  )
}

/**
 * Общий блок «компонент и обновления» для страниц Zapret и WARP.
 * TG WS остаётся на своей разметке, но логика та же: страница сама держит
 * состояние проверки и установки, компонент отвечает только за вид.
 */
const UpdatePanel: React.FC<UpdatePanelProps> = ({ update, checking, installing, onCheck, onInstall }): React.ReactElement => {
  const t = useT()
  // GitHub-теги WARP приходят с префиксом v, установленная версия — без него.
  const latest = update?.latest?.replace(/^v/i, '')
  const installed = update?.installed
  const state = ((): string => {
    if (update?.error) return t('update.checkFailed')
    if (!update) return checking ? t('update.checking') : '—'
    if (!installed) return latest ? t('update.notInstalled') : t('update.checkFailed')
    if (update.hasUpdate) return t('update.updateAvailable', { version: latest ?? '—' })
    return t('update.upToDate')
  })()

  return (
    <div className="flex flex-col gap-3">
      <div className="rounded-lg border border-[var(--line-soft)] bg-[var(--wash)] px-3 py-2.5 space-y-1.5">
        <InfoRow label={t('update.installed')} value={update?.installed ?? t('update.notInstalled')} />
        <InfoRow label={t('update.available')} value={latest ?? t('update.noData')} />
        <InfoRow label={t('update.state')} value={state} />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button onClick={onCheck} disabled={checking} className="btn-ghost">
          {checking ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} />}
          {t('update.check')}
        </button>
        {update?.hasUpdate && update.assetUrl && (
          <button onClick={onInstall} disabled={installing} className="btn-primary">
            {installing ? <Loader2 size={13} className="animate-spin" /> : <DownloadCloud size={13} />}
            {t('update.install', { version: latest ?? '' })}
          </button>
        )}
      </div>

      {update?.error && (
        <p className="text-xs text-[var(--warning)]">{t('update.failedHint', { error: update.error })}</p>
      )}
      {update?.hasUpdate && !update.assetUrl && (
        <p className="text-xs text-[var(--warning)]">{t('update.noAsset')}</p>
      )}
    </div>
  )
}

export default UpdatePanel
