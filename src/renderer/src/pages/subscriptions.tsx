import React, { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Layers, Plus, Trash2, RefreshCw, Copy, Check, UserRound, FileCode2 } from 'lucide-react'
import PageHeader from '@renderer/components/page-header'
import { useT, type TKey } from '@renderer/i18n'
import {
  subsGetStore,
  subsCreateAccount,
  subsDeleteAccount,
  subsSelectAccount,
  subsRenameAccount,
  subsToggleTemplate,
  subsAddSubscription,
  subsRemoveSubscription,
  subsRefreshSubscription,
  subsRenderAccount,
  subsCreateTemplate,
  subsDeleteTemplate
} from '@renderer/utils/ipc'

const inputClass =
  'w-full bg-[var(--wash)] border border-[var(--line)] rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-[var(--line-strong)] transition-colors placeholder:text-[var(--text-3)] disabled:opacity-50'

/** Подсказка для пустого состояния: объясняет, что здесь появится. */
const EmptyHint: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="rounded-xl border border-dashed border-[var(--line)] bg-[var(--wash)] px-3 py-3 text-xs leading-relaxed text-[var(--text-3)]">
    {children}
  </div>
)

const Section: React.FC<{ title: string; hint?: string; icon: React.ReactNode; children: React.ReactNode }> = ({
  title,
  hint,
  icon,
  children
}) => (
  <section className="uw-panel page-panel-pad">
    <div className="uw-panel-title">
      {icon}
      <strong>{title}</strong>
    </div>
    {hint && <p className="text-xs text-[var(--text-3)] -mt-2 mb-3">{hint}</p>}
    {children}
  </section>
)

const BUILTIN_TEMPLATE_KEYS: Record<string, TKey> = {
  'tpl-global': 'tpl.global',
  'tpl-rule': 'tpl.rule',
  'tpl-streaming': 'tpl.streaming',
  'tpl-gaming': 'tpl.gaming',
  'tpl-datacenter': 'tpl.datacenter'
}

const SubscriptionsPage: React.FC = () => {
  const t = useT()
  const [store, setStore] = useState<SubStore | null>(null)
  const [activeId, setActiveId] = useState<string>('')
  const [yaml, setYaml] = useState('')
  const [warnings, setWarnings] = useState<string[]>([])
  const [busy, setBusy] = useState(false)

  // Формы добавления.
  const [accountName, setAccountName] = useState('')
  const [accountDraft, setAccountDraft] = useState('')
  const [subName, setSubName] = useState('')
  const [subUrl, setSubUrl] = useState('')
  const [subLinks, setSubLinks] = useState('')
  const [tplName, setTplName] = useState('')
  const [tplRules, setTplRules] = useState('MATCH,PROXY')

  const reload = useCallback(async (): Promise<void> => {
    try {
      const s = await subsGetStore()
      setStore(s)
      const activeAcc = s.accounts.find((a) => a.active) ?? s.accounts[0]
      setActiveId(activeAcc?.id ?? '')
    } catch (e) {
      toast.error(`${e}`)
    }
  }, [])

  useEffect(() => {
    void reload()
  }, [reload])

  const active = store?.accounts.find((a) => a.id === activeId) ?? null
  const accounts = store?.accounts ?? []

  // Поле имени активного аккаунта живёт отдельным состоянием: иначе правка
  // мутировала объект в сторе и переименование терялось при перерисовке.
  useEffect(() => {
    setAccountDraft(active?.name ?? '')
  }, [active?.id, active?.name])

  // Пересобираем YAML при смене аккаунта или состава подписок.
  const rebuild = useCallback(async (accountId: string): Promise<void> => {
    if (!accountId) {
      setYaml('')
      setWarnings([])
      return
    }
    try {
      const res = await subsRenderAccount(accountId)
      setYaml(res?.yaml ?? '')
      setWarnings(res?.warnings ?? [])
    } catch (e) {
      toast.error(`${e}`)
    }
  }, [])

  useEffect(() => {
    void rebuild(activeId)
  }, [activeId, rebuild])

  const handleCreateAccount = async (): Promise<void> => {
    if (!accountName.trim()) {
      toast.error(t('subs.nameRequired'))
      return
    }
    try {
      const acc = await subsCreateAccount(accountName.trim())
      setAccountName('')
      await reload()
      await subsSelectAccount(acc.id)
      await reload()
      toast.success(t('subs.accountCreated'))
    } catch (e) {
      toast.error(`${e}`)
    }
  }

  const handleDeleteAccount = async (id: string): Promise<void> => {
    try {
      await subsDeleteAccount(id)
      await reload()
      toast.success(t('subs.accountDeleted'))
    } catch (e) {
      toast.error(`${e}`)
    }
  }

  const handleSelectAccount = async (id: string): Promise<void> => {
    try {
      await subsSelectAccount(id)
      await reload()
    } catch (e) {
      toast.error(`${e}`)
    }
  }

  const handleRenameAccount = async (): Promise<void> => {
    if (!active || !accountDraft.trim() || accountDraft === active.name) return
    try {
      await subsRenameAccount(active.id, accountDraft.trim())
      await reload()
      toast.success(t('subs.nameSaved'))
    } catch (e) {
      toast.error(`${e}`)
    }
  }

  const handleToggleTemplate = async (templateId: string): Promise<void> => {
    if (!active) return
    try {
      await subsToggleTemplate(active.id, templateId)
      await reload()
      await rebuild(active.id)
    } catch (e) {
      toast.error(`${e}`)
    }
  }

  const handleAddSubscription = async (): Promise<void> => {
    if (!active) {
      toast.error(t('subs.pickAccount'))
      return
    }
    if (!subUrl.trim() && !subLinks.trim()) {
      toast.error(t('subs.urlRequired'))
      return
    }
    try {
      await subsAddSubscription(active.id, subName.trim(), subUrl.trim(), subLinks)
      setSubName('')
      setSubUrl('')
      setSubLinks('')
      await reload()
      await rebuild(active.id)
      toast.success(t('subs.subAdded'))
    } catch (e) {
      toast.error(`${e}`)
    }
  }

  const handleRemoveSubscription = async (subId: string): Promise<void> => {
    if (!active) return
    try {
      await subsRemoveSubscription(active.id, subId)
      await reload()
      await rebuild(active.id)
    } catch (e) {
      toast.error(`${e}`)
    }
  }

  const handleRefreshSubscription = async (subId: string): Promise<void> => {
    if (!active) return
    setBusy(true)
    try {
      const res = await subsRefreshSubscription(active.id, subId)
      if (res.ok) {
        toast.success(t('subs.updated', { n: res.nodeCount ?? 0 }))
        await reload()
        await rebuild(active.id)
      } else {
        toast.error(res.message ?? t('subs.updateFailed'))
      }
    } catch (e) {
      toast.error(`${e}`)
    } finally {
      setBusy(false)
    }
  }

  const handleCreateTemplate = async (): Promise<void> => {
    if (!tplName.trim()) {
      toast.error(t('subs.tplNameRequired'))
      return
    }
    try {
      const rules = tplRules.split('\n').map((r) => r.trim()).filter(Boolean)
      await subsCreateTemplate(tplName.trim(), '', rules)
      setTplName('')
      setTplRules('MATCH,PROXY')
      await reload()
      toast.success(t('subs.tplCreated'))
    } catch (e) {
      toast.error(`${e}`)
    }
  }

  const handleDeleteTemplate = async (id: string): Promise<void> => {
    try {
      await subsDeleteTemplate(id)
      await reload()
      toast.success(t('subs.tplDeleted'))
    } catch (e) {
      toast.error(`${e}`)
    }
  }

  const handleCopyYaml = async (): Promise<void> => {
    if (!yaml) return
    try {
      await navigator.clipboard.writeText(yaml)
      toast.success(t('subs.copied'))
    } catch (e) {
      toast.error(`${e}`)
    }
  }

  return (
    <main className="page-shell">
      <PageHeader
        icon={<Layers size={26} />}
        accent="violet"
        eyebrow={t('nav.workspace')}
        back="/home"
        title={t('subs.title')}
        subtitle={t('subs.subtitle')}
      />

      <Section
        title={t('subs.accounts')}
        icon={<UserRound size={15} />}
        hint={t('subs.accountsHint')}
      >
        {accounts.length === 0 ? (
          <EmptyHint>{t('subs.accountsEmpty')}</EmptyHint>
        ) : (
          <div className="flex flex-wrap gap-2 mb-4">
            {accounts.map((acc) => (
              <div
                key={acc.id}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs transition-colors ${
                  acc.id === activeId
                    ? 'border-[var(--line-strong)] bg-[var(--wash-hover)] text-[var(--text-1)]'
                    : 'border-[var(--line)] bg-[var(--wash)] text-[var(--text-2)] hover:bg-[var(--wash-hover)]'
                }`}
              >
                <button
                  onClick={() => {
                    void handleSelectAccount(acc.id)
                  }}
                  className="flex items-center gap-1.5"
                  title={t('subs.makeActive')}
                >
                  {acc.id === activeId && <Check size={12} />}
                  {acc.name}
                  <span className="text-[var(--text-3)]">· {acc.subscriptions.length}</span>
                </button>
                <button
                  onClick={() => {
                    void handleDeleteAccount(acc.id)
                  }}
                  className="text-[var(--text-3)] hover:text-[var(--danger)] transition-colors"
                  title={t('subs.deleteAccount')}
                >
                  <Trash2 size={12} />
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="flex flex-wrap gap-2 mt-3">
          <input
            value={accountName}
            onChange={(e) => setAccountName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void handleCreateAccount()
            }}
            placeholder={t('subs.accountNamePlaceholder')}
            className={`${inputClass} flex-1 min-w-48`}
          />
          <button onClick={() => void handleCreateAccount()} className="btn-primary">
            <Plus size={14} />
            {t('subs.create')}
          </button>
        </div>

        {active && (
          <div className="mt-3">
            <label className="text-[11px] uppercase tracking-[0.16em] text-[var(--text-3)]">{t('subs.activeName')}</label>
            <input
              value={accountDraft}
              onChange={(e) => setAccountDraft(e.target.value)}
              onBlur={() => void handleRenameAccount()}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void handleRenameAccount()
              }}
              className={`${inputClass} mt-1.5`}
            />
          </div>
        )}
      </Section>

      <Section
        title={active ? t('subs.subsOf', { name: active.name }) : t('subs.title')}
        icon={<Layers size={15} />}
        hint={t('subs.subsHint')}
      >
        {!active ? (
          <EmptyHint>{t('subs.needAccount')}</EmptyHint>
        ) : (
          <>
            {active.subscriptions.length === 0 ? (
              <EmptyHint>{t('subs.noSubs')}</EmptyHint>
            ) : (
              <div className="space-y-2">
                {active.subscriptions.map((sub) => (
                  <div
                    key={sub.id}
                    className="flex items-center gap-3 px-3 py-2 rounded-xl bg-[var(--wash)] border border-[var(--line)] text-xs"
                  >
                    <div className="flex-1 min-w-0">
                      <div className="text-[var(--text-1)] truncate">{sub.name}</div>
                      <div className="text-[var(--text-3)] truncate">
                        {sub.url ? sub.url : t('subs.manualList')} · {t('subs.nodes', { n: sub.nodeCount })}
                      </div>
                      {sub.error && <div className="text-[var(--danger)] truncate">{sub.error}</div>}
                    </div>
                    <button
                      onClick={() => void handleRefreshSubscription(sub.id)}
                      disabled={busy || !sub.url}
                      className="text-[var(--text-3)] hover:text-[var(--text-1)] transition-colors disabled:opacity-40"
                      title={t('subs.refreshSub')}
                    >
                      <RefreshCw size={13} className={busy ? 'animate-spin' : ''} />
                    </button>
                    <button
                      onClick={() => void handleRemoveSubscription(sub.id)}
                      className="text-[var(--text-3)] hover:text-[var(--danger)] transition-colors"
                      title={t('subs.deleteSub')}
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-2 mt-3">
              <input
                value={subName}
                onChange={(e) => setSubName(e.target.value)}
                placeholder={t('subs.subNamePlaceholder')}
                className={inputClass}
              />
              <input
                value={subUrl}
                onChange={(e) => setSubUrl(e.target.value)}
                placeholder="https://example.com/sub?token=..."
                className={`${inputClass} font-mono`}
              />
              <textarea
                value={subLinks}
                onChange={(e) => setSubLinks(e.target.value)}
                placeholder={t('subs.linksPlaceholder')}
                className="w-full h-24 bg-[var(--wash)] border border-[var(--line)] rounded-xl p-3 text-xs font-mono resize-none focus:outline-none focus:border-[var(--line-strong)] transition-colors placeholder:text-[var(--text-3)]"
              />
              <button
                onClick={() => void handleAddSubscription()}
                disabled={!subUrl.trim() && !subLinks.trim()}
                title={subUrl.trim() || subLinks.trim() ? undefined : t('subs.pasteHint')}
                className="btn-primary disabled:opacity-40"
              >
                <Plus size={14} />
                {t('subs.addSub')}
              </button>
            </div>
          </>
        )}
      </Section>

      <Section
        title={t('subs.templates')}
        icon={<FileCode2 size={15} />}
        hint={t('subs.templatesHint')}
      >
        {!store ? (
          <EmptyHint>{t('subs.loadingTemplates')}</EmptyHint>
        ) : (
          <>
            <div className="space-y-2">
              {store.templates.map((tpl) => {
                const on = active?.templateIds.includes(tpl.id) ?? false
                const builtinKey = tpl.builtin ? BUILTIN_TEMPLATE_KEYS[tpl.id] : undefined
                return (
                  <div
                    key={tpl.id}
                    className="flex items-center gap-3 px-3 py-2 rounded-xl bg-[var(--wash)] border border-[var(--line)] text-xs"
                  >
                    <button
                      onClick={() => void handleToggleTemplate(tpl.id)}
                      disabled={!active}
                      className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors disabled:opacity-40 ${
                        on ? 'bg-[var(--accent)] border-[var(--accent)]' : 'border-[var(--line-strong)]'
                      }`}
                      title={on ? t('subs.disableTemplate') : t('subs.enableTemplate')}
                    >
                      {on && <Check size={11} className="text-[var(--accent-contrast)]" />}
                    </button>
                    <div className="flex-1 min-w-0">
                      <div className="text-[var(--text-1)] truncate">{builtinKey ? t(builtinKey) : tpl.name}</div>
                      <div className="text-[var(--text-3)] truncate">
                        {t('subs.rulesGroup', { rules: tpl.rules.length, group: tpl.proxyGroup })}
                      </div>
                    </div>
                    {!tpl.builtin && (
                      <button
                        onClick={() => void handleDeleteTemplate(tpl.id)}
                        className="text-[var(--text-3)] hover:text-[var(--danger)] transition-colors"
                        title={t('subs.deleteTemplate')}
                      >
                        <Trash2 size={12} />
                      </button>
                    )}
                  </div>
                )
              })}
            </div>

            <div className="flex flex-wrap gap-2 mt-3">
              <input
                value={tplName}
                onChange={(e) => setTplName(e.target.value)}
                placeholder={t('subs.templateNamePlaceholder')}
                className={`${inputClass} flex-1 min-w-40`}
              />
              <input
                value={tplRules}
                onChange={(e) => setTplRules(e.target.value)}
                placeholder="DOMAIN-SUFFIX,youtube.com,PROXY / MATCH,PROXY"
                className={`${inputClass} font-mono flex-1 min-w-52`}
              />
              <button onClick={() => void handleCreateTemplate()} className="btn-ghost">
                <Plus size={14} />
                {t('subs.template')}
              </button>
            </div>
          </>
        )}
      </Section>

      <Section title={t('subs.readyConfig')} icon={<FileCode2 size={15} />}>
        <div className="flex items-center justify-end mb-2">
          <button onClick={() => void handleCopyYaml()} disabled={!yaml} className="btn-ghost disabled:opacity-40">
            <Copy size={14} />
            {t('subs.copy')}
          </button>
        </div>

        {warnings.length > 0 && (
          <ul className="mb-3 space-y-1 text-xs text-[var(--warning)]">
            {warnings.map((w, i) => (
              <li key={i}>• {w}</li>
            ))}
          </ul>
        )}

        <pre className="w-full max-h-96 overflow-auto bg-[var(--wash)] border border-[var(--line)] rounded-xl p-3 text-xs font-mono text-[var(--text-2)] whitespace-pre-wrap break-all">
          {yaml || t('subs.emptyConfig')}
        </pre>
      </Section>
    </main>
  )
}

export default SubscriptionsPage
