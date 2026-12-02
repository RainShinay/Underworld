import React, { useCallback, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { toast } from 'sonner'
import { Layers, Plus, Trash2, RefreshCw, Copy, Check, UserRound, FileCode2, Eye, X } from 'lucide-react'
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

const Section: React.FC<{
  title: string
  hint?: string
  icon: React.ReactNode
  action?: React.ReactNode
  className?: string
  children: React.ReactNode
}> = ({ title, hint, icon, action, className, children }) => (
  <section className={'uw-panel page-panel-pad subs-panel' + (className ? ' ' + className : '')}>
    <div className="uw-panel-title">
      {icon}
      <strong>{title}</strong>
      {action && <span className="subs-title-action">{action}</span>}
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
  const [configOpen, setConfigOpen] = useState(false)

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

  const yamlLines = yaml ? yaml.split('\n') : []
  const previewLines = yamlLines.slice(0, 36)
  const previewYaml = previewLines.join('\n')
  const yamlTruncated = yamlLines.length > previewLines.length
  const yamlParts = (() => {
    if (!previewYaml) return []
    if (previewLines.length <= 20) return [previewYaml]
    // Делим превью по смысловой границе, а не посередине блока:
    // слева — порт, DNS и fallback, справа — группы и правила.
    const groupIndex = previewLines.findIndex((line) => line.startsWith('proxy-groups:'))
    const mid = groupIndex > 4 ? groupIndex : Math.ceil(previewLines.length / 2)
    return [
      previewLines.slice(0, mid).join('\n'),
      previewLines.slice(mid).join('\n')
    ]
  })()

  useEffect(() => {
    if (!configOpen) return
    const main = document.querySelector('.app-main')
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') setConfigOpen(false)
    }
    main?.classList.add('is-modal-open')
    window.addEventListener('keydown', onKey)
    return () => {
      main?.classList.remove('is-modal-open')
      window.removeEventListener('keydown', onKey)
    }
  }, [configOpen])

  return (
    <main className="page-shell subs-page">
      <PageHeader
        icon={<Layers size={26} />}
        accent="violet"
        eyebrow={t('nav.workspace')}
        back="/home"
        title={t('subs.title')}
        subtitle={t('subs.subtitle')}
      />

      <div className="subs-layout">
        <div className="subs-col">
          <Section
            title={t('subs.accounts')}
            icon={<UserRound size={15} />}
            hint={t('subs.accountsHint')}
            className="subs-accounts"
          >
            {accounts.length === 0 ? (
              <EmptyHint>{t('subs.accountsEmpty')}</EmptyHint>
            ) : (
              <div className="subs-account-list">
                {accounts.map((acc) => (
                  <div
                    key={acc.id}
                    className={'subs-account-chip' + (acc.id === activeId ? ' is-active' : '')}
                  >
                    <button
                      onClick={() => {
                        void handleSelectAccount(acc.id)
                      }}
                      className="subs-account-pick"
                      title={t('subs.makeActive')}
                    >
                      {acc.id === activeId && <Check size={11} />}
                      <span className="subs-account-name">{acc.name}</span>
                      <span className="subs-account-count">{acc.subscriptions.length}</span>
                    </button>
                    <button
                      onClick={() => {
                        void handleDeleteAccount(acc.id)
                      }}
                      className="subs-icon-btn"
                      title={t('subs.deleteAccount')}
                    >
                      <Trash2 size={11} />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="subs-inline-form">
              <input
                value={accountName}
                onChange={(e) => setAccountName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void handleCreateAccount()
                }}
                placeholder={t('subs.accountNamePlaceholder')}
                className={`${inputClass} subs-input`}
              />
              <button onClick={() => void handleCreateAccount()} className="btn-primary subs-action">
                <Plus size={13} />
                {t('subs.create')}
              </button>
            </div>

            {active && (
              <div className="subs-inline-form subs-rename">
                <label htmlFor="subs-active-name">{t('subs.activeName')}</label>
                <input
                  id="subs-active-name"
                  value={accountDraft}
                  onChange={(e) => setAccountDraft(e.target.value)}
                  onBlur={() => void handleRenameAccount()}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void handleRenameAccount()
                  }}
                  className={`${inputClass} subs-input`}
                />
              </div>
            )}
          </Section>

          <Section
            title={active ? t('subs.subsOf', { name: active.name }) : t('subs.title')}
            icon={<Layers size={15} />}
            hint={t('subs.subsHint')}
            className="subs-subscriptions"
          >
            {!active ? (
              <EmptyHint>{t('subs.needAccount')}</EmptyHint>
            ) : (
              <>
                {active.subscriptions.length === 0 ? (
                  <EmptyHint>{t('subs.noSubs')}</EmptyHint>
                ) : (
                  <div className="subs-sub-grid">
                    {active.subscriptions.map((sub) => (
                      <div key={sub.id} className="subs-sub-card">
                        <div className="subs-sub-main">
                          <strong>{sub.name}</strong>
                          <span title={sub.url || undefined}>
                            {sub.url ? sub.url : t('subs.manualList')} · {t('subs.nodes', { n: sub.nodeCount })}
                          </span>
                          {sub.error && <span className="subs-sub-error">{sub.error}</span>}
                        </div>
                        <div className="subs-sub-actions">
                          <button
                            onClick={() => void handleRefreshSubscription(sub.id)}
                            disabled={busy || !sub.url}
                            className="subs-icon-btn"
                            title={t('subs.refreshSub')}
                          >
                            <RefreshCw size={12} className={busy ? 'animate-spin' : ''} />
                          </button>
                          <button
                            onClick={() => void handleRemoveSubscription(sub.id)}
                            className="subs-icon-btn is-danger"
                            title={t('subs.deleteSub')}
                          >
                            <Trash2 size={11} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="subs-add">
                  <div className="subs-add-row">
                    <input
                      value={subName}
                      onChange={(e) => setSubName(e.target.value)}
                      placeholder={t('subs.subNamePlaceholder')}
                      className={`${inputClass} subs-input`}
                    />
                    <input
                      value={subUrl}
                      onChange={(e) => setSubUrl(e.target.value)}
                      placeholder="https://example.com/sub?token=..."
                      className={`${inputClass} subs-input font-mono`}
                    />
                  </div>
                  <div className="subs-add-row">
                    <textarea
                      value={subLinks}
                      onChange={(e) => setSubLinks(e.target.value)}
                      placeholder={t('subs.linksPlaceholder')}
                      className="subs-input subs-links"
                    />
                    <button
                      onClick={() => void handleAddSubscription()}
                      disabled={!subUrl.trim() && !subLinks.trim()}
                      title={subUrl.trim() || subLinks.trim() ? undefined : t('subs.pasteHint')}
                      className="btn-primary subs-action disabled:opacity-40"
                    >
                      <Plus size={13} />
                      {t('subs.addSub')}
                    </button>
                  </div>
                </div>
              </>
            )}
          </Section>
        </div>

        <div className="subs-col">

          <Section
            title={t('subs.templates')}
            icon={<FileCode2 size={15} />}
            hint={t('subs.templatesHint')}
            className="subs-templates"
          >
            {!store ? (
              <EmptyHint>{t('subs.loadingTemplates')}</EmptyHint>
            ) : (
              <>
                <div className="subs-template-grid">
                  {store.templates.map((tpl) => {
                    const on = active?.templateIds.includes(tpl.id) ?? false
                    const builtinKey = tpl.builtin ? BUILTIN_TEMPLATE_KEYS[tpl.id] : undefined
                    return (
                      <div key={tpl.id} className="subs-template-row">
                        <button
                          onClick={() => void handleToggleTemplate(tpl.id)}
                          disabled={!active}
                          className={'subs-check' + (on ? ' is-on' : '')}
                          title={on ? t('subs.disableTemplate') : t('subs.enableTemplate')}
                        >
                          {on && <Check size={10} />}
                        </button>
                        <div className="subs-template-copy">
                          <strong>{builtinKey ? t(builtinKey) : tpl.name}</strong>
                          <span>{t('subs.rulesGroup', { rules: tpl.rules.length, group: tpl.proxyGroup })}</span>
                        </div>
                        {!tpl.builtin && (
                          <button
                            onClick={() => void handleDeleteTemplate(tpl.id)}
                            className="subs-icon-btn is-danger"
                            title={t('subs.deleteTemplate')}
                          >
                            <Trash2 size={11} />
                          </button>
                        )}
                      </div>
                    )
                  })}
                </div>

                <div className="subs-template-create">
                  <input
                    value={tplName}
                    onChange={(e) => setTplName(e.target.value)}
                    placeholder={t('subs.templateNamePlaceholder')}
                    className={`${inputClass} subs-input`}
                  />
                  <input
                    value={tplRules}
                    onChange={(e) => setTplRules(e.target.value)}
                    placeholder="DOMAIN-SUFFIX,youtube.com,PROXY"
                    className={`${inputClass} subs-input font-mono`}
                  />
                  <button onClick={() => void handleCreateTemplate()} className="btn-ghost subs-action">
                    <Plus size={13} />
                    {t('subs.template')}
                  </button>
                </div>
              </>
            )}
          </Section>

          <Section
            title={t('subs.readyConfig')}
            icon={<FileCode2 size={15} />}
            className="subs-config"
            action={
              <span className="subs-title-action">
                <button
                  onClick={() => setConfigOpen(true)}
                  disabled={!yaml}
                  className="subs-copy"
                  title={t('subs.viewConfig')}
                >
                  <Eye size={12} />
                  {t('subs.viewConfig')}
                </button>
                <button onClick={() => void handleCopyYaml()} disabled={!yaml} className="subs-copy">
                  <Copy size={12} />
                  {t('subs.copy')}
                </button>
              </span>
            }
          >
            {warnings.length > 0 && (
              <ul className="subs-warnings">
                {warnings.map((w, i) => (
                  <li key={i}>• {w}</li>
                ))}
              </ul>
            )}

            {yamlParts.length > 1 ? (
              <div className={`subs-yaml-cols${yamlTruncated ? ' is-truncated' : ''}`}>
                {yamlParts.map((part, i) => (
                  <pre key={i} className="subs-yaml-col">
                    {part}
                  </pre>
                ))}
                {yamlTruncated && (
                  <span className="subs-yaml-more" title={t('subs.viewConfig')}>
                    +{yamlLines.length - previewLines.length}
                  </span>
                )}
              </div>
            ) : (
              <pre className="subs-yaml">{yaml || t('subs.emptyConfig')}</pre>
            )}
          </Section>
        </div>
      </div>

      {configOpen &&
        createPortal(
          <div
            className="subs-config-modal"
            role="dialog"
            aria-modal="true"
            aria-label={t('subs.readyConfig')}
            onClick={() => setConfigOpen(false)}
          >
            <div
              className="subs-config-dialog"
              tabIndex={-1}
              autoFocus
              onClick={(e) => e.stopPropagation()}
            >
              <header className="subs-config-dialog-head">
                <FileCode2 size={15} />
                <strong>{t('subs.readyConfig')}</strong>
                <button onClick={() => void handleCopyYaml()} className="subs-copy">
                  <Copy size={12} />
                  {t('subs.copy')}
                </button>
                <button
                  onClick={() => setConfigOpen(false)}
                  className="subs-config-close"
                  aria-label={t('subs.closeConfig')}
                >
                  <X size={15} />
                </button>
              </header>
              <pre className="subs-config-full">{yaml}</pre>
            </div>
          </div>,
          document.body
        )}
    </main>
  )
}

export default SubscriptionsPage
