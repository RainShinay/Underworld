import React, { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";
import {
  Activity,
  Check,
  ChevronRight,
  Copy,
  Eye,
  FileCode2,
  Layers,
  Pencil,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  Users,
  X,
} from "lucide-react";
import PageHeader from "@renderer/components/page-header";
import { useT, type TKey } from "@renderer/i18n";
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
  subsDeleteTemplate,
} from "@renderer/utils/ipc";

const inputClass =
  "w-full bg-[var(--wash)] border border-[var(--line)] rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-[var(--line-strong)] transition-colors placeholder:text-[var(--text-3)] disabled:opacity-50";

const BUILTIN_TEMPLATE_KEYS: Record<string, TKey> = {
  "tpl-global": "tpl.global",
  "tpl-rule": "tpl.rule",
  "tpl-streaming": "tpl.streaming",
  "tpl-gaming": "tpl.gaming",
  "tpl-datacenter": "tpl.datacenter",
};

function initialOf(value: string): string {
  const chars = Array.from(value.trim());
  return chars.length > 0 ? chars[0].toUpperCase() : "U";
}

function hostOf(url: string | undefined, fallback: string): string {
  if (!url) return fallback;
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url.replace(/^[a-z]+:\/\//i, "").split(/[/?#]/)[0] || fallback;
  }
}

const SubscriptionsPage: React.FC = () => {
  const t = useT();
  const [store, setStore] = useState<SubStore | null>(null);
  const [activeId, setActiveId] = useState<string>("");
  const [yaml, setYaml] = useState("");
  const [warnings, setWarnings] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [configOpen, setConfigOpen] = useState(false);
  const [subOpen, setSubOpen] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [tplOpen, setTplOpen] = useState(false);

  // Формы добавления.
  const [accountName, setAccountName] = useState("");
  const [accountDraft, setAccountDraft] = useState("");
  const [subName, setSubName] = useState("");
  const [subUrl, setSubUrl] = useState("");
  const [subLinks, setSubLinks] = useState("");
  const [tplName, setTplName] = useState("");
  const [tplRules, setTplRules] = useState("MATCH,PROXY");

  const reload = useCallback(async (): Promise<void> => {
    try {
      const s = await subsGetStore();
      setStore(s);
      const activeAcc = s.accounts.find((a) => a.active) ?? s.accounts[0];
      setActiveId(activeAcc?.id ?? "");
    } catch (e) {
      toast.error(`${e}`);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const active = store?.accounts.find((a) => a.id === activeId) ?? null;
  const accounts = store?.accounts ?? [];

  // Поле имени активного аккаунта живёт отдельным состоянием: иначе правка
  // мутировала объект в сторе и переименование терялось при перерисовке.
  useEffect(() => {
    setAccountDraft(active?.name ?? "");
  }, [active?.id, active?.name]);

  // Пересобираем YAML при смене аккаунта или состава подписок.
  const rebuild = useCallback(async (accountId: string): Promise<void> => {
    if (!accountId) {
      setYaml("");
      setWarnings([]);
      return;
    }
    try {
      const res = await subsRenderAccount(accountId);
      setYaml(res?.yaml ?? "");
      setWarnings(res?.warnings ?? []);
    } catch (e) {
      toast.error(`${e}`);
    }
  }, []);

  useEffect(() => {
    void rebuild(activeId);
  }, [activeId, rebuild]);

  const handleCreateAccount = async (): Promise<void> => {
    if (!accountName.trim()) {
      toast.error(t("subs.nameRequired"));
      return;
    }
    try {
      const acc = await subsCreateAccount(accountName.trim());
      setAccountName("");
      setAccountOpen(false);
      await reload();
      await subsSelectAccount(acc.id);
      await reload();
      toast.success(t("subs.accountCreated"));
    } catch (e) {
      toast.error(`${e}`);
    }
  };

  const handleDeleteAccount = async (id: string): Promise<void> => {
    try {
      await subsDeleteAccount(id);
      await reload();
      toast.success(t("subs.accountDeleted"));
    } catch (e) {
      toast.error(`${e}`);
    }
  };

  const handleSelectAccount = async (id: string): Promise<void> => {
    try {
      await subsSelectAccount(id);
      await reload();
    } catch (e) {
      toast.error(`${e}`);
    }
  };

  const handleRenameAccount = async (): Promise<void> => {
    if (!active || !accountDraft.trim() || accountDraft === active.name) {
      setRenaming(false);
      return;
    }
    try {
      await subsRenameAccount(active.id, accountDraft.trim());
      setRenaming(false);
      await reload();
      toast.success(t("subs.nameSaved"));
    } catch (e) {
      toast.error(`${e}`);
    }
  };

  const handleToggleTemplate = async (templateId: string): Promise<void> => {
    if (!active) return;
    try {
      await subsToggleTemplate(active.id, templateId);
      await reload();
      await rebuild(active.id);
    } catch (e) {
      toast.error(`${e}`);
    }
  };

  const handleAddSubscription = async (): Promise<void> => {
    if (!active) {
      toast.error(t("subs.pickAccount"));
      return;
    }
    if (!subUrl.trim() && !subLinks.trim()) {
      toast.error(t("subs.urlRequired"));
      return;
    }
    try {
      await subsAddSubscription(
        active.id,
        subName.trim(),
        subUrl.trim(),
        subLinks,
      );
      setSubName("");
      setSubUrl("");
      setSubLinks("");
      setSubOpen(false);
      await reload();
      await rebuild(active.id);
      toast.success(t("subs.subAdded"));
    } catch (e) {
      toast.error(`${e}`);
    }
  };

  const handleRemoveSubscription = async (subId: string): Promise<void> => {
    if (!active) return;
    try {
      await subsRemoveSubscription(active.id, subId);
      await reload();
      await rebuild(active.id);
    } catch (e) {
      toast.error(`${e}`);
    }
  };

  const handleRefreshSubscription = async (subId: string): Promise<void> => {
    if (!active) return;
    setBusy(true);
    try {
      const res = await subsRefreshSubscription(active.id, subId);
      if (res.ok) {
        toast.success(t("subs.updated", { n: res.nodeCount ?? 0 }));
        await reload();
        await rebuild(active.id);
      } else {
        toast.error(res.message ?? t("subs.updateFailed"));
      }
    } catch (e) {
      toast.error(`${e}`);
    } finally {
      setBusy(false);
    }
  };

  const handleCreateTemplate = async (): Promise<void> => {
    if (!tplName.trim()) {
      toast.error(t("subs.tplNameRequired"));
      return;
    }
    try {
      const rules = tplRules
        .split("\n")
        .map((r) => r.trim())
        .filter(Boolean);
      await subsCreateTemplate(tplName.trim(), "", rules);
      setTplName("");
      setTplRules("MATCH,PROXY");
      setTplOpen(false);
      await reload();
      toast.success(t("subs.tplCreated"));
    } catch (e) {
      toast.error(`${e}`);
    }
  };

  const handleDeleteTemplate = async (id: string): Promise<void> => {
    try {
      await subsDeleteTemplate(id);
      await reload();
      toast.success(t("subs.tplDeleted"));
    } catch (e) {
      toast.error(`${e}`);
    }
  };

  const handleCopyYaml = async (): Promise<void> => {
    if (!yaml) return;
    try {
      await navigator.clipboard.writeText(yaml);
      toast.success(t("subs.copied"));
    } catch (e) {
      toast.error(`${e}`);
    }
  };

  const yamlLines = yaml ? yaml.split("\n") : [];
  const previewYaml = yamlLines.slice(0, 18).join("\n");
  const yamlTruncated = yamlLines.length > 18;

  useEffect(() => {
    if (!configOpen && !subOpen) return;
    const main = document.querySelector(".app-main");
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === "Escape") {
        setConfigOpen(false);
        setSubOpen(false);
      }
    };
    main?.classList.add("is-modal-open");
    window.addEventListener("keydown", onKey);
    return () => {
      main?.classList.remove("is-modal-open");
      window.removeEventListener("keydown", onKey);
    };
  }, [configOpen, subOpen]);

  const header = (
    <PageHeader
      icon={<Layers size={26} />}
      accent="violet"
      eyebrow={t("nav.workspace")}
      back="/home"
      title={t("subs.title")}
      subtitle={t("subs.subtitle")}
    />
  );

  if (!store) {
    return (
      <main className="page-shell subs-page">
        {header}
        <div className="subs-skeleton" aria-hidden="true">
          <div className="subs-skeleton-hero" />
          <div className="subs-skeleton-row">
            <div />
            <div />
            <div />
          </div>
        </div>
      </main>
    );
  }

  if (!active) {
    return (
      <main className="page-shell subs-page">
        {header}
        <section className="subs-onboarding">
          <div className="subs-onboarding-orb" aria-hidden="true">
            <span />
            <span />
            <span />
            <Layers size={34} />
          </div>
          <span className="subs-kicker">
            <Sparkles size={13} />
            {t("nav.workspace")}
          </span>
          <h2>{t("subs.onboardingTitle")}</h2>
          <p>{t("subs.accountsEmpty")}</p>
          <div className="subs-onboarding-form">
            <input
              value={accountName}
              onChange={(e) => setAccountName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") void handleCreateAccount();
              }}
              placeholder={t("subs.accountNamePlaceholder")}
              className={`${inputClass} subs-input`}
            />
            <button
              onClick={() => void handleCreateAccount()}
              className="btn-primary subs-action"
            >
              <Plus size={14} />
              {t("subs.create")}
            </button>
          </div>
        </section>
      </main>
    );
  }

  const totalNodes = active.subscriptions.reduce(
    (sum, sub) => sum + (sub.nodeCount || 0),
    0,
  );
  const selectedTemplates = store.templates.filter((tpl) =>
    active.templateIds.includes(tpl.id),
  ).length;

  return (
    <main className="page-shell subs-page">
      {header}

      <section className="subs-hero">
        <div className="subs-hero-aura" aria-hidden="true" />
        <div className="subs-hero-rings" aria-hidden="true">
          <i />
          <i />
          <i />
        </div>

        <div className="subs-hero-main">
          <span className="subs-kicker">
            <span className="subs-pulse" />
            {t("subs.activeProfile")}
          </span>
          <div className="subs-hero-name">
            <h2>{active.name}</h2>
            <button
              type="button"
              className="subs-hero-edit"
              onClick={() => setRenaming((value) => !value)}
              title={t("subs.rename")}
              aria-label={t("subs.rename")}
            >
              <Pencil size={13} />
            </button>
          </div>
          <p>{t("subs.heroNote", { name: active.name })}</p>
          <div className="subs-hero-actions">
            <button
              type="button"
              className="btn-primary subs-cta"
              onClick={() => setSubOpen(true)}
            >
              <Plus size={15} />
              {t("subs.newSub")}
            </button>
            <button
              type="button"
              className="btn-ghost subs-cta"
              onClick={() => setConfigOpen(true)}
              disabled={!yaml}
            >
              <Eye size={14} />
              {t("subs.readyConfig")}
            </button>
          </div>
        </div>

        <div className="subs-hero-stats">
          <div className="subs-stat">
            <span>{t("subs.statSubs")}</span>
            <strong>{active.subscriptions.length}</strong>
          </div>
          <div className="subs-stat">
            <span>{t("subs.statNodes")}</span>
            <strong>{totalNodes}</strong>
          </div>
          <div className="subs-stat">
            <span>{t("subs.statTemplates")}</span>
            <strong>
              {selectedTemplates}
              <small>/{store.templates.length}</small>
            </strong>
          </div>
        </div>
      </section>

      <section className="subs-accounts-deck" aria-label={t("subs.accounts")}>
        <div className="subs-deck-bar">
          <span className="subs-kicker">
            <Users size={13} />
            {t("subs.accounts")}
          </span>
          <button
            type="button"
            className="subs-text-button"
            onClick={() => setAccountOpen((value) => !value)}
          >
            <Plus size={13} />
            {t("subs.newAccount")}
          </button>
        </div>

        <div className="subs-account-rail">
          {accounts.map((acc, index) => (
            <div
              key={acc.id}
              className={
                "subs-account-tile" +
                (acc.id === activeId ? " is-active" : "") +
                " tone-" +
                (index % 4)
              }
            >
              <button
                type="button"
                className="subs-account-select"
                onClick={() => void handleSelectAccount(acc.id)}
                title={t("subs.makeActive")}
                aria-pressed={acc.id === activeId}
              >
                <span className="subs-avatar">{initialOf(acc.name)}</span>
                <span className="subs-account-copy">
                  <strong>{acc.name}</strong>
                  <span>
                    {t("subs.itemsCount", { n: acc.subscriptions.length })}
                  </span>
                </span>
                {acc.id === activeId && (
                  <span className="subs-account-check">
                    <Check size={11} />
                  </span>
                )}
              </button>
              <button
                type="button"
                className="subs-tile-delete"
                onClick={() => void handleDeleteAccount(acc.id)}
                title={t("subs.deleteAccount")}
                aria-label={t("subs.deleteAccount")}
              >
                <Trash2 size={11} />
              </button>
            </div>
          ))}

          <button
            type="button"
            className="subs-account-add"
            onClick={() => setAccountOpen(true)}
          >
            <Plus size={14} />
            <span>{t("subs.newAccount")}</span>
          </button>
        </div>

        {accountOpen && (
          <div className="subs-inline-form subs-account-form">
            <input
              value={accountName}
              onChange={(e) => setAccountName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") void handleCreateAccount();
              }}
              placeholder={t("subs.accountNamePlaceholder")}
              className={`${inputClass} subs-input`}
              autoFocus
            />
            <button
              type="button"
              className="btn-primary subs-action"
              onClick={() => void handleCreateAccount()}
              disabled={!accountName.trim()}
            >
              <Plus size={13} />
              {t("subs.create")}
            </button>
            <button
              type="button"
              className="subs-icon-btn"
              onClick={() => setAccountOpen(false)}
              title={t("subs.cancel")}
            >
              <X size={13} />
            </button>
          </div>
        )}

        {renaming && (
          <div className="subs-inline-form subs-account-form">
            <label htmlFor="subs-active-name" className="subs-form-label">
              {t("subs.activeName")}
            </label>
            <input
              id="subs-active-name"
              value={accountDraft}
              onChange={(e) => setAccountDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") void handleRenameAccount();
              }}
              className={`${inputClass} subs-input`}
              autoFocus
            />
            <button
              type="button"
              className="btn-primary subs-action"
              onClick={() => void handleRenameAccount()}
              disabled={!accountDraft.trim()}
            >
              <Check size={13} />
              {t("subs.save")}
            </button>
            <button
              type="button"
              className="subs-icon-btn"
              onClick={() => {
                setAccountDraft(active.name);
                setRenaming(false);
              }}
              title={t("subs.cancel")}
            >
              <X size={13} />
            </button>
          </div>
        )}
      </section>

      <div className="subs-workspace">
        <div className="subs-col">
          <section className="subs-library">
            <div className="subs-section-head">
              <div>
                <span className="subs-kicker">
                  <Activity size={13} />
                  {t("subs.libraryKicker")}
                </span>
                <h3>{t("subs.library")}</h3>
                <p>{t("subs.libraryHint")}</p>
              </div>
              <span className="subs-library-count">
                {t("subs.itemsCount", { n: active.subscriptions.length })}
              </span>
            </div>

            {active.subscriptions.length === 0 ? (
              <div className="subs-empty">
                <div className="subs-empty-icon">
                  <Layers size={26} />
                </div>
                <strong>{t("subs.emptyLibraryTitle")}</strong>
                <p>{t("subs.emptyLibraryNote")}</p>
                <button
                  type="button"
                  className="btn-primary subs-cta"
                  onClick={() => setSubOpen(true)}
                >
                  <Plus size={14} />
                  {t("subs.addSub")}
                </button>
              </div>
            ) : (
              <div className="subs-connection-grid">
                {active.subscriptions.map((sub, index) => (
                  <article
                    key={sub.id}
                    className={"subs-connection tone-" + (index % 4)}
                  >
                    <div className="subs-connection-head">
                      <span className="subs-avatar is-small">
                        {initialOf(sub.name)}
                      </span>
                      <div className="subs-connection-copy">
                        <strong>{sub.name}</strong>
                        <span title={sub.url || undefined}>
                          {hostOf(sub.url, t("subs.manualList"))}
                        </span>
                        {sub.error && (
                          <span className="subs-sub-error">{sub.error}</span>
                        )}
                      </div>
                      <span className="subs-node-pill">
                        <Activity size={11} />
                        {sub.nodeCount}
                      </span>
                    </div>
                    <div className="subs-connection-foot">
                      <span className="subs-source-tag">
                        {sub.url
                          ? "MIHOMO / URL"
                          : t("subs.manualList").toUpperCase()}
                      </span>
                      <div className="subs-connection-actions">
                        <button
                          type="button"
                          onClick={() => void handleRefreshSubscription(sub.id)}
                          disabled={busy || !sub.url}
                          className="subs-card-action"
                          title={t("subs.refreshSub")}
                          aria-label={t("subs.refreshSub")}
                        >
                          <RefreshCw
                            size={12}
                            className={busy ? "animate-spin" : ""}
                          />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleRemoveSubscription(sub.id)}
                          className="subs-card-action is-danger"
                          title={t("subs.deleteSub")}
                          aria-label={t("subs.deleteSub")}
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </div>
                  </article>
                ))}

                <button
                  type="button"
                  className="subs-add-tile"
                  onClick={() => setSubOpen(true)}
                >
                  <span className="subs-add-tile-icon">
                    <Plus size={16} />
                  </span>
                  <span>
                    <strong>{t("subs.newSub")}</strong>
                    <small>{t("subs.quickImportHint")}</small>
                  </span>
                  <ChevronRight size={15} />
                </button>
              </div>
            )}
          </section>
        </div>

        <div className="subs-col subs-rail">
          <section className="subs-rail-card subs-templates-card">
            <div className="subs-rail-head">
              <div>
                <span className="subs-kicker">
                  <Sparkles size={13} />
                  {t("subs.routing")}
                </span>
                <h3>{t("subs.templates")}</h3>
              </div>
              <span className="subs-rail-pill">
                {selectedTemplates}/{store.templates.length}
              </span>
            </div>
            <p className="subs-rail-note">{t("subs.templatesHint")}</p>

            <div className="subs-template-list">
              {store.templates.map((tpl) => {
                const on = active.templateIds.includes(tpl.id);
                const builtinKey = tpl.builtin
                  ? BUILTIN_TEMPLATE_KEYS[tpl.id]
                  : undefined;
                return (
                  <div
                    key={tpl.id}
                    className={"subs-template-item" + (on ? " is-on" : "")}
                  >
                    <button
                      type="button"
                      onClick={() => void handleToggleTemplate(tpl.id)}
                      disabled={!active}
                      className="subs-template-toggle"
                      title={
                        on
                          ? t("subs.disableTemplate")
                          : t("subs.enableTemplate")
                      }
                      role="switch"
                      aria-checked={on}
                    >
                      <span className="subs-switch" aria-hidden="true">
                        <i />
                      </span>
                      <span className="subs-template-copy">
                        <strong>{builtinKey ? t(builtinKey) : tpl.name}</strong>
                        <span>
                          {t("subs.rulesGroup", {
                            rules: tpl.rules.length,
                            group: tpl.proxyGroup,
                          })}
                        </span>
                      </span>
                    </button>
                    {!tpl.builtin && (
                      <button
                        type="button"
                        onClick={() => void handleDeleteTemplate(tpl.id)}
                        className="subs-tile-delete is-inline"
                        title={t("subs.deleteTemplate")}
                        aria-label={t("subs.deleteTemplate")}
                      >
                        <Trash2 size={11} />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {tplOpen ? (
              <div className="subs-template-composer">
                <input
                  value={tplName}
                  onChange={(e) => setTplName(e.target.value)}
                  placeholder={t("subs.templateNamePlaceholder")}
                  className={`${inputClass} subs-input`}
                  autoFocus
                />
                <textarea
                  value={tplRules}
                  onChange={(e) => setTplRules(e.target.value)}
                  placeholder="DOMAIN-SUFFIX,youtube.com,PROXY"
                  className={`${inputClass} subs-input subs-rules font-mono`}
                />
                <div className="subs-composer-actions">
                  <button
                    type="button"
                    className="btn-ghost subs-action"
                    onClick={() => setTplOpen(false)}
                  >
                    {t("subs.cancel")}
                  </button>
                  <button
                    type="button"
                    className="btn-primary subs-action"
                    onClick={() => void handleCreateTemplate()}
                    disabled={!tplName.trim()}
                  >
                    <Plus size={13} />
                    {t("subs.create")}
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                className="subs-text-button is-block"
                onClick={() => setTplOpen(true)}
              >
                <Plus size={13} />
                {t("subs.newTemplate")}
              </button>
            )}
          </section>

          <section className="subs-rail-card subs-config-card">
            <div className="subs-rail-head">
              <div>
                <span className="subs-kicker">
                  <FileCode2 size={13} />
                  {t("subs.output")}
                </span>
                <h3>{t("subs.readyConfig")}</h3>
              </div>
              <button
                type="button"
                className="subs-icon-button"
                onClick={() => void handleCopyYaml()}
                disabled={!yaml}
                title={t("subs.copy")}
                aria-label={t("subs.copy")}
              >
                <Copy size={13} />
              </button>
            </div>

            {warnings.length > 0 && (
              <ul className="subs-warnings">
                {warnings.map((warning, index) => (
                  <li key={index}>{warning}</li>
                ))}
              </ul>
            )}

            <div className="subs-code-window">
              <div className="subs-code-bar">
                <span className="subs-code-dots" aria-hidden="true">
                  <i />
                  <i />
                  <i />
                </span>
                <span>mihomo.yaml</span>
                <span className="subs-code-lines">
                  {t("subs.lines", {
                    n: yamlTruncated
                      ? `18/${yamlLines.length}`
                      : yamlLines.length,
                  })}
                </span>
              </div>
              <pre className="subs-code-preview">
                {previewYaml || t("subs.emptyConfig")}
                {yamlTruncated ? "\n…" : ""}
              </pre>
            </div>

            <button
              type="button"
              className="subs-config-open"
              onClick={() => setConfigOpen(true)}
              disabled={!yaml}
            >
              <Eye size={13} />
              {t("subs.viewConfig")}
              <ChevronRight size={14} />
            </button>
          </section>
        </div>
      </div>

      {subOpen &&
        createPortal(
          <div
            className="subs-config-modal subs-sub-modal"
            role="dialog"
            aria-modal="true"
            aria-label={t("subs.newSub")}
            onClick={() => setSubOpen(false)}
          >
            <div className="subs-sheet" onClick={(e) => e.stopPropagation()}>
              <header className="subs-sheet-head">
                <div className="subs-sheet-icon">
                  <Layers size={18} />
                </div>
                <div>
                  <span className="subs-kicker">{t("subs.libraryKicker")}</span>
                  <h2>{t("subs.newSub")}</h2>
                </div>
                <button
                  type="button"
                  className="subs-config-close"
                  onClick={() => setSubOpen(false)}
                  aria-label={t("subs.close")}
                >
                  <X size={15} />
                </button>
              </header>

              <p className="subs-sheet-note">{t("subs.newSubHint")}</p>

              <label className="subs-field">
                <span>{t("subs.nameLabel")}</span>
                <input
                  value={subName}
                  onChange={(e) => setSubName(e.target.value)}
                  placeholder={t("subs.subNamePlaceholder")}
                  className={`${inputClass} subs-input`}
                  autoFocus
                />
              </label>

              <label className="subs-field">
                <span>{t("subs.urlLabel")}</span>
                <input
                  value={subUrl}
                  onChange={(e) => setSubUrl(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") void handleAddSubscription();
                  }}
                  placeholder="https://example.com/sub?token=..."
                  className={`${inputClass} subs-input font-mono`}
                />
              </label>

              <div className="subs-or">
                <span />
                {t("subs.or")}
                <span />
              </div>

              <label className="subs-field">
                <span>{t("subs.linksLabel")}</span>
                <textarea
                  value={subLinks}
                  onChange={(e) => setSubLinks(e.target.value)}
                  placeholder={t("subs.linksPlaceholder")}
                  className={`${inputClass} subs-input subs-rules font-mono`}
                />
              </label>

              <footer className="subs-sheet-actions">
                <button
                  type="button"
                  className="btn-ghost subs-action"
                  onClick={() => setSubOpen(false)}
                >
                  {t("subs.cancel")}
                </button>
                <button
                  type="button"
                  onClick={() => void handleAddSubscription()}
                  disabled={!subUrl.trim() && !subLinks.trim()}
                  title={
                    subUrl.trim() || subLinks.trim()
                      ? undefined
                      : t("subs.pasteHint")
                  }
                  className="btn-primary subs-action disabled:opacity-40"
                >
                  <Plus size={13} />
                  {t("subs.addSub")}
                </button>
              </footer>
            </div>
          </div>,
          document.body,
        )}

      {configOpen &&
        createPortal(
          <div
            className="subs-config-modal"
            role="dialog"
            aria-modal="true"
            aria-label={t("subs.readyConfig")}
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
                <strong>{t("subs.readyConfig")}</strong>
                <button
                  type="button"
                  onClick={() => void handleCopyYaml()}
                  className="subs-copy"
                >
                  <Copy size={12} />
                  {t("subs.copy")}
                </button>
                <button
                  type="button"
                  onClick={() => setConfigOpen(false)}
                  className="subs-config-close"
                  aria-label={t("subs.closeConfig")}
                >
                  <X size={15} />
                </button>
              </header>
              <pre className="subs-config-full">{yaml}</pre>
            </div>
          </div>,
          document.body,
        )}
    </main>
  );
};

export default SubscriptionsPage;
