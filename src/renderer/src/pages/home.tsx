import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import {
  Activity,
  ArrowUpRight,
  CheckCircle2,
  Globe2,
  Link2,
  Loader2,
  MessageCircle,
  Play,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Square,
  Terminal,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import { useTgwsStore } from "@renderer/store/tgws-store";
import { useZapretStore } from "@renderer/store/zapret-store";
import { useWarpStore } from "@renderer/store/warp-store";
import {
  tgwsStart,
  tgwsStop,
  zapretStart,
  zapretStop,
  warpStart,
  warpStop,
  tgwsRestart,
  zapretRestart,
  warpRestart,
  tgwsGetLink,
  tgwsStatus,
  zapretStatus,
  warpStatus,
  binariesStatus,
  configSnapshotCreate,
  type BinaryStatus,
} from "@renderer/utils/ipc";
import ContextMenu, {
  type ContextMenuItem,
} from "@renderer/components/context-menu";
import SetupComponents from "@renderer/components/setup-components";
import { localeTag, useT, type TKey } from "@renderer/i18n";
import type { LucideIcon } from "lucide-react";

interface Service {
  key: string;
  name: string;
  description: string;
  icon: LucideIcon;
  state: string;
  path: string;
  port: string;
  since?: number;
  toggle: () => Promise<void>;
  restart: () => Promise<void>;
}

const STATE_KEYS: Record<string, TKey> = {
  running: "home.state.running",
  starting: "home.state.starting",
  stopping: "home.state.stopping",
  error: "home.state.error",
  stopped: "home.state.stopped",
};

const ServiceCard: React.FC<{
  service: Service;
  index: number;
  onMenu: (x: number, y: number, service: Service) => void;
}> = ({ service, index, onMenu }) => {
  const navigate = useNavigate();
  const t = useT();
  const Icon = service.icon;
  const running = service.state === "running";
  const busy = service.state === "starting" || service.state === "stopping";
  const handleToggle = async (): Promise<void> => {
    try {
      await service.toggle();
    } catch (e) {
      toast.error(`${service.name}: ${e}`);
    }
  };
  return (
    <motion.article
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.06 }}
      onContextMenu={(e) => {
        e.preventDefault();
        onMenu(e.clientX, e.clientY, service);
      }}
      className={`service-card ${running ? "is-running" : ""}`}
    >
      <div className="service-card-top">
        <div className={`service-icon ${running ? "is-running" : ""}`}>
          <Icon size={19} />
        </div>
        <span className={`service-state ${running ? "is-running" : ""}`}>
          <span />
          {t(STATE_KEYS[service.state] ?? "home.state.stopped")}
        </span>
        <button
          className="service-more"
          onClick={() => navigate(service.path)}
          aria-label={t("home.openService", { name: service.name })}
        >
          <ArrowUpRight size={16} />
        </button>
      </div>
      <div className="service-title-row">
        <div>
          <h3>{service.name}</h3>
          <p>{service.description}</p>
        </div>
        <span className="service-port">{service.port}</span>
      </div>
      <button
        className={`service-action ${running ? "stop" : ""}`}
        disabled={busy}
        onClick={() => void handleToggle()}
      >
        {running ? <Square size={14} /> : <Play size={14} />}
        {running
          ? t("common.stop")
          : busy
            ? t("home.state.starting")
            : t("common.start")}
      </button>
    </motion.article>
  );
};

const Home: React.FC = () => {
  const navigate = useNavigate();
  const t = useT();
  const tgws = useTgwsStore((s) => s.status);
  const zapret = useZapretStore((s) => s.status);
  const warp = useWarpStore((s) => s.status);
  const setTgws = useTgwsStore((s) => s.setStatus);
  const setZapret = useZapretStore((s) => s.setStatus);
  const setWarp = useWarpStore((s) => s.setStatus);
  const [menu, setMenu] = useState<{
    x: number;
    y: number;
    service: Service;
  } | null>(null);
  // Наличие бинарников: без них «Ядро готово» — обещание, которое не сдержится.
  const [bins, setBins] = useState<BinaryStatus[] | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);
  useEffect(() => {
    binariesStatus()
      .then(setBins)
      .catch(() => setBins(null));
  }, []);

  // «Обновить» перечитывает статусы через IPC, а не перезагружает всё окно:
  // так не сбрасываются скролл, открытые меню и анимации.
  const handleRefresh = async (): Promise<void> => {
    if (refreshing) return;
    setRefreshing(true);
    try {
      const [tgwsResult, zapretResult, warpResult, binsResult] =
        await Promise.allSettled([
          tgwsStatus(),
          zapretStatus(),
          warpStatus(),
          binariesStatus(),
        ]);
      if (tgwsResult.status === "fulfilled") setTgws(tgwsResult.value);
      if (zapretResult.status === "fulfilled") setZapret(zapretResult.value);
      if (warpResult.status === "fulfilled") setWarp(warpResult.value);
      if (binsResult.status === "fulfilled") setBins(binsResult.value);
      if (
        tgwsResult.status === "rejected" ||
        zapretResult.status === "rejected" ||
        warpResult.status === "rejected"
      ) {
        toast.error(t("home.refreshFailed"));
      } else {
        toast.success(t("home.refreshed"));
      }
    } finally {
      setRefreshing(false);
    }
  };

  // Одна кнопка вместо трёх: запускает недостающие сервисы, а когда работают
  // все — останавливает стек. Это те же операции, что в меню трея.
  const handleBulk = async (): Promise<void> => {
    if (busy || bulkBusy) return;
    setBulkBusy(true);
    try {
      // Массовое действие меняет сразу несколько сервисов. Снимок — страховка:
      // его можно откатить в Настройки → Данные → Снимки.
      try {
        await configSnapshotCreate("before-bulk");
      } catch {
        // Снимок не должен блокировать запуск или остановку сервисов.
      }
      const allRunning = activeCount === services.length;
      const targets = allRunning
        ? [
            { name: "TG WS", run: tgwsStop },
            { name: "Zapret", run: zapretStop },
            { name: "WARP", run: warpStop },
          ]
        : services
            .filter((service) => service.state !== "running")
            .map((service) => ({
              name: service.name,
              run:
                service.key === "tgws"
                  ? tgwsStart
                  : service.key === "zapret"
                    ? zapretStart
                    : warpStart,
            }));
      const results = await Promise.allSettled(
        targets.map((target) => target.run()),
      );
      const failed = results
        .map((result, index) =>
          result.status === "rejected" ? targets[index].name : null,
        )
        .filter((name): name is string => name !== null);
      if (failed.length > 0) {
        toast.error(t("home.bulkFailed", { names: failed.join(", ") }));
      } else {
        toast.success(t("home.bulkDone", { n: targets.length }));
      }
    } finally {
      setBulkBusy(false);
    }
  };

  // Правый клик по карточке: быстрые действия без перехода на страницу сервиса.
  const copyTgwsLink = async (): Promise<void> => {
    try {
      const link = await tgwsGetLink();
      await navigator.clipboard.writeText(link);
      toast.success(t("home.copyLinkOk"));
    } catch (e) {
      toast.error(t("home.copyLinkError", { error: String(e) }));
    }
  };
  const menuItems: ContextMenuItem[] = menu
    ? [
        {
          label: t("ctx.openPage"),
          icon: <ArrowUpRight size={15} />,
          onClick: () => navigate(menu.service.path),
        },
        menu.service.state === "running"
          ? {
              label: t("common.stop"),
              icon: <Square size={15} />,
              onClick: () => void menu.service.toggle(),
            }
          : {
              label: t("common.start"),
              icon: <Play size={15} />,
              onClick: () => void menu.service.toggle(),
            },
        {
          label: t("common.restart"),
          icon: <RotateCcw size={15} />,
          onClick: () =>
            void menu.service.restart().catch((e) => toast.error(`${e}`)),
        },
        ...(menu.service.key === "tgws"
          ? [
              {
                label: t("common.copyLink"),
                icon: <Link2 size={15} />,
                onClick: () => void copyTgwsLink(),
              },
            ]
          : []),
      ]
    : [];
  const services: Service[] = [
    {
      key: "tgws",
      name: "TG WS",
      description: t("service.tgws.desc"),
      icon: MessageCircle,
      state: tgws.state,
      since: tgws.startedAt,
      path: "/tgws",
      port: "1443",
      toggle: () => (tgws.state === "running" ? tgwsStop() : tgwsStart()),
      restart: () => tgwsRestart(),
    },
    {
      key: "zapret",
      name: "Zapret",
      description: t("service.zapret.desc"),
      icon: Zap,
      state: zapret.state,
      since: zapret.startedAt,
      path: "/zapret",
      port: "system",
      toggle: () => (zapret.state === "running" ? zapretStop() : zapretStart()),
      restart: () => zapretRestart(),
    },
    {
      key: "warp",
      name: "WARP",
      description: t("service.warp.desc"),
      icon: Globe2,
      state: warp.state,
      since: warp.startedAt,
      path: "/warp",
      port: "wireguard",
      toggle: () => (warp.state === "running" ? warpStop() : warpStart()),
      restart: () => warpRestart(),
    },
  ];
  const activeCount = services.filter((s) => s.state === "running").length;
  const errorCount = services.filter((s) => s.state === "error").length;
  const hasError = errorCount > 0;
  const busy = services.some(
    (s) => s.state === "starting" || s.state === "stopping",
  );
  const missing = (bins ?? []).filter((b) => !b.installed);
  const installedCount = bins ? bins.length - missing.length : services.length;
  // Приветствие по времени суток вместо статичного «Добрый вечер».
  const hour = new Date().getHours();
  const greeting =
    hour < 5
      ? t("home.greeting.night")
      : hour < 12
        ? t("home.greeting.morning")
        : hour < 18
          ? t("home.greeting.day")
          : t("home.greeting.evening");
  // Сводка состояния: сбои важнее переключения, переключение важнее простоя.
  const health = hasError
    ? {
        line1: t("home.health.failures"),
        line2: `${errorCount} / ${services.length}`,
        cls: "is-bad",
      }
    : missing.length > 0
      ? {
          line1: t("home.health.missing"),
          line2: t("home.health.missingOf", { n: missing.length }),
          cls: "is-warn",
        }
      : busy
        ? {
            line1: t("home.health.switching"),
            line2: t("home.health.starting"),
            cls: "is-warn",
          }
        : activeCount > 0
          ? {
              line1: t("home.health.allGood"),
              line2: t("home.health.normal"),
              cls: "",
            }
          : {
              line1: t("home.health.waiting"),
              line2: t("home.health.start"),
              cls: "is-idle",
            };
  const activity = services.filter((s) => s.state !== "stopped");
  const timeFmt = (ts: number): string =>
    new Date(ts).toLocaleTimeString(localeTag(), {
      hour: "2-digit",
      minute: "2-digit",
    });
  return (
    <main className="dashboard-shell">
      <header className="dashboard-header">
        <div>
          <div className="eyebrow">
            <span className="eyebrow-line" /> {t("home.eyebrow")}
          </div>
          <h1>{greeting}</h1>
          <p>{t("home.subtitle")}</p>
        </div>
        <div className="dashboard-actions">
          <button
            className={`dashboard-bulk ${activeCount === services.length ? "is-stop" : "is-primary"}`}
            onClick={() => void handleBulk()}
            disabled={busy || bulkBusy || refreshing}
            title={
              activeCount === services.length
                ? t("home.stopAll")
                : activeCount > 0
                  ? t("home.startRest")
                  : t("home.startAll")
            }
          >
            {bulkBusy ? (
              <Loader2 className="animate-spin" size={15} />
            ) : activeCount === services.length ? (
              <Square size={14} />
            ) : (
              <Play size={14} />
            )}
            {activeCount === services.length
              ? t("home.stopAll")
              : activeCount > 0
                ? t("home.startRest")
                : t("home.startAll")}
          </button>
          <button
            className="dashboard-refresh"
            onClick={() => void handleRefresh()}
            disabled={refreshing}
            title={t("common.refresh")}
            aria-label={t("common.refresh")}
          >
            <RefreshCw
              className={refreshing ? "animate-spin" : ""}
              size={15}
            />{" "}
            {t("common.refresh")}
          </button>
        </div>
      </header>
      <section className={`overview-card ${hasError ? "has-error" : ""}`}>
        <div className="overview-main">
          <div className="overview-orb">
            <ShieldCheck size={29} />
          </div>
          <div>
            <span className="overview-label">{t("home.systemState")}</span>
            <h2>
              {hasError
                ? t("home.title.check")
                : missing.length > 0
                  ? t("home.title.install")
                  : busy
                    ? t("home.title.switching")
                    : activeCount > 0
                      ? t("home.title.active")
                      : t("home.title.ready")}
            </h2>
            <p>
              {activeCount > 0
                ? t("home.note.running", { n: activeCount })
                : missing.length > 0
                  ? t("home.note.install")
                  : t("home.note.start")}
            </p>
          </div>
        </div>
        <div className="overview-metrics">
          <div>
            <strong>{activeCount.toString().padStart(2, "0")}</strong>
            <span>{t("home.metric.active")}</span>
          </div>
          <div>
            <strong>
              {installedCount}/{services.length}
            </strong>
            <span>{t("home.metric.components")}</span>
          </div>
          <div className={`overview-health ${health.cls}`}>
            <span className="health-ring">
              <CheckCircle2 size={15} />
            </span>
            <span>
              {health.line1}
              <br />
              {health.line2}
            </span>
          </div>
        </div>
      </section>
      {missing.length > 0 && (
        <SetupComponents
          onInstalled={() => {
            void binariesStatus()
              .then(setBins)
              .catch(() => void 0);
          }}
        />
      )}
      <div className="section-heading">
        <div>
          <span className="eyebrow">
            {t("home.servicesEyebrow").toUpperCase()}
          </span>
          <h2>{t("home.services")}</h2>
        </div>
        <span className="section-count">
          {t("home.servicesCount", { n: activeCount })}
        </span>
      </div>
      <section className="service-grid">
        {services.map((service, index) => (
          <ServiceCard
            key={service.key}
            service={service}
            index={index}
            onMenu={(x, y, s) => setMenu({ x, y, service: s })}
          />
        ))}
      </section>
      <section className="quick-grid">
        <button className="quick-card" onClick={() => navigate("/diagnostics")}>
          <div className="quick-icon">
            <Activity size={18} />
          </div>
          <div>
            <strong>{t("home.quickDiagnostics")}</strong>
            <span>{t("home.quickDiagnosticsNote")}</span>
          </div>
          <ArrowUpRight size={16} />
        </button>
        <button
          className="quick-card"
          onClick={() => navigate("/subscriptions")}
        >
          <div className="quick-icon">
            <Terminal size={18} />
          </div>
          <div>
            <strong>{t("home.quickConfigurator")}</strong>
            <span>{t("home.quickConfiguratorNote")}</span>
          </div>
          <ArrowUpRight size={16} />
        </button>
        <div className="activity-card">
          <div className="activity-head">
            <span>{t("home.activity")}</span>
            <small>
              {activity.length > 0
                ? t("home.activityNow")
                : t("home.activityNone")}
            </small>
          </div>
          {activity.length === 0 && (
            <div className="activity-row muted">
              <span className="activity-dot is-idle" />
              <span>{t("home.noServices")}</span>
              <time>—</time>
            </div>
          )}
          {activity.map((s) => (
            <div
              key={s.key}
              className={`activity-row ${s.state === "running" ? "" : "muted"}`}
            >
              <span
                className={`activity-dot ${s.state === "error" ? "is-bad" : s.state === "running" ? "" : "is-idle"}`}
              />
              <span>
                {s.name} — {t(STATE_KEYS[s.state] ?? "home.state.stopped")}
              </span>
              <time>{s.since ? timeFmt(s.since) : "—"}</time>
            </div>
          ))}
        </div>
      </section>
      {/* Подсказки: палитра, контекстное меню и горячие клавиши не видны сами по себе —
          напоминаем о них там, где пользователь закончил читать состояние системы. */}
      <section className="home-hints">
        <span className="home-hint">{t("home.hints.palette")}</span>
        <span className="home-hint">{t("home.hints.context")}</span>
        <span className="home-hint">{t("home.hints.shortcuts")}</span>
      </section>
      {menu && (
        <ContextMenu
          x={menu.x}
          y={menu.y}
          items={menuItems}
          onClose={() => setMenu(null)}
        />
      )}
    </main>
  );
};

export default Home;
