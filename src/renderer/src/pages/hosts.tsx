import React, { useEffect, useState } from 'react'
import { hostsStatus, hostsGenerate, hostsApply, hostsRemove, hostsRestore } from '@renderer/utils/ipc'
import { toast } from 'sonner'
import { Check, Copy, FileText, HelpCircle, Loader2, RotateCcw, ShieldAlert, Trash2 } from 'lucide-react'
import CollapsibleSection from '@renderer/components/collapsible-section'
import PageHeader from '@renderer/components/page-header'
import ServiceOverview from '@renderer/components/service-overview'
import { useT } from '@renderer/i18n'

interface HostsState {
  active: boolean
  entries: string[]
  backupExists: boolean
}

const HostsPage: React.FC = () => {
  const t = useT()
  const [status, setStatus] = useState<HostsState>({ active: false, entries: [], backupExists: false })
  const [domainInput, setDomainInput] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    hostsStatus()
      .then(setStatus)
      .catch(() => void 0)
  }, [])

  const refresh = async (): Promise<void> => {
    try {
      setStatus(await hostsStatus())
    } catch {
      /* noop */
    }
  }

  const handleApply = async (): Promise<void> => {
    const domains = domainInput
      .split('\n')
      .map((d) => d.trim())
      .filter(Boolean)
    if (!domains.length) {
      toast.error(t('hosts.noDomains'))
      return
    }
    setBusy(true)
    try {
      const entries = await hostsGenerate(domains)
      await hostsApply(entries)
      toast.success(t('hosts.appliedToast', { n: entries.length }))
      setDomainInput('')
      await refresh()
    } catch (e) {
      toast.error(`${e}`)
    } finally {
      setBusy(false)
    }
  }

  const handleRemove = async (): Promise<void> => {
    setBusy(true)
    try {
      await hostsRemove()
      toast.success(t('hosts.removedToast'))
      await refresh()
    } catch (e) {
      toast.error(`${e}`)
    } finally {
      setBusy(false)
    }
  }

  // Копия блока — чтобы перенести записи на другую машину или приложить к отчёту.
  const handleCopyEntries = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(status.entries.join('\n'))
      toast.success(t('hosts.entriesCopied'))
    } catch (e) {
      toast.error(String(e))
    }
  }

  const handleRestore = async (): Promise<void> => {
    setBusy(true)
    try {
      await hostsRestore()
      toast.success(t('hosts.restoredToast'))
      await refresh()
    } catch (e) {
      toast.error(`${e}`)
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="page-shell">
      <PageHeader
        icon={<FileText size={26} />}
        accent="violet"
        eyebrow={t('nav.tools')}
        back="/home"
        title={t('hosts.title')}
        subtitle={t('hosts.subtitle')}
      />

      <ServiceOverview
        icon={<FileText size={20} />}
        label={t('hosts.state')}
        title={status.active ? t('hosts.applied') : t('hosts.none')}
        note={status.active ? t('hosts.removable') : t('hosts.nothingToRemove')}
        tone={status.active ? 'ok' : 'idle'}
        metrics={[
          { value: String(status.entries.length), label: t('hosts.entries') },
          { value: status.backupExists ? t('common.yes') : t('common.no'), label: t('hosts.backup') }
        ]}
      />

      <div className="uw-panel page-panel-pad">
        <div className="uw-panel-title"><strong>{t('hosts.domains')}</strong></div>
        <p className="text-xs text-[var(--text-3)] mb-3">{t('hosts.domainsHint')}</p>
        <textarea
          value={domainInput}
          onChange={(e) => setDomainInput(e.target.value)}
          placeholder={'example.com\nsubdomain.example.com'}
          className="w-full h-32 bg-[var(--wash)] border border-[var(--line)] rounded-xl p-3 text-sm resize-none focus:outline-none focus:border-[var(--line-strong)] transition-colors placeholder:text-[var(--text-3)] font-mono"
        />
        <div className="flex flex-wrap gap-3 mt-4">
          <button onClick={() => void handleApply()} disabled={busy} className="btn-primary">
            {busy ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
            {t('hosts.apply')}
          </button>
          <button onClick={() => void handleRemove()} disabled={busy || !status.active} className="btn-ghost">
            <Trash2 size={14} />
            {t('hosts.remove')}
          </button>
          <button onClick={() => void handleRestore()} disabled={busy || !status.backupExists} className="btn-ghost">
            <RotateCcw size={14} />
            {t('hosts.restoreBackup')}
          </button>
        </div>
        {!status.backupExists && (
          <p className="text-xs text-[var(--text-3)] mt-2">
            {t('hosts.backupNote')}
          </p>
        )}
      </div>

      {status.entries.length > 0 && (
        <CollapsibleSection
          title={t('hosts.entriesTitle', { n: status.entries.length })}
          icon={<FileText size={14} className="text-[var(--text-2)]" />}
          right={
            <button
              type="button"
              onClick={() => void handleCopyEntries()}
              className="btn-ghost !px-2 !py-1"
              title={t('hosts.copyEntries')}
              aria-label={t('hosts.copyEntries')}
            >
              <Copy size={12} />
            </button>
          }
        >
          <div className="space-y-1 max-h-40 overflow-y-auto">
            {status.entries.map((e, i) => (
              <div key={i} className="text-xs text-[var(--text-2)] font-mono bg-[var(--wash)] rounded px-2 py-1">
                {e}
              </div>
            ))}
          </div>
        </CollapsibleSection>
      )}

      <CollapsibleSection title={t('hosts.howTitle')} icon={<HelpCircle size={14} className="text-[var(--text-2)]" />}>
        <div className="space-y-2 text-xs leading-relaxed text-[var(--text-2)]">
          <p>{t('hosts.how1')}</p>
          <p>{t('hosts.how2')}</p>
          <p>{t('hosts.how3')}</p>
          <p className="flex items-start gap-2 text-[var(--warning)]">
            <ShieldAlert size={14} className="shrink-0 mt-0.5" />
            {t('hosts.howWarn')}
          </p>
        </div>
      </CollapsibleSection>
    </main>
  )
}

export default HostsPage
