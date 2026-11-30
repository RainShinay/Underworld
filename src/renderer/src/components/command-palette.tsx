import React, { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import {
  Activity,
  BookOpen,
  Boxes,
  Download,
  FileText,
  Gauge,
  Home as HomeIcon,
  Languages,
  Layers,
  Palette,
  PanelLeft,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  Settings as SettingsIcon,
  ShieldCheck,
  Sparkles,
  Square,
  UserRound,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { LOCALES, setLocale, useT, type TKey } from "@renderer/i18n";
import {
  THEME_PRESETS,
  setThemePreset,
  useAppearanceStore,
} from "@renderer/store/appearance-store";
import { useTgwsStore } from "@renderer/store/tgws-store";
import { useZapretStore } from "@renderer/store/zapret-store";
import { useWarpStore } from "@renderer/store/warp-store";
import { requestMotionLevel } from "@renderer/store/motion-warning-store";
import { useSidebarStore } from "@renderer/store/sidebar-store";
import {
  exportConfig,
  exportLogs,
  tgwsCheckUpdate,
  tgwsRestart,
  tgwsStart,
  tgwsStop,
  warpCheckUpdate,
  warpRestart,
  warpStart,
  warpStop,
  zapretCheckUpdate,
  zapretRestart,
  zapretStart,
  zapretStop,
} from "@renderer/utils/ipc";

type GroupKey = "pages" | "services" | "appearance" | "language" | "data";

const GROUP_ORDER: GroupKey[] = [
  "pages",
  "services",
  "appearance",
  "language",
  "data",
];

/** Китайские названия пресетов — для поиска на zh, где подписи остаются латиницей. */
const CN_PRESETS: Record<string, string> = {
  graphite: "石墨",
  nord: "北欧",
  ember: "琥珀",
  violet: "紫罗兰",
};

interface PaletteItem {
  id: string;
  group: GroupKey;
  label: string;
  hint?: string;
  keywords: string;
  icon: LucideIcon;
  run: () => void | Promise<void>;
}

interface ServiceState {
  state: string;
  start: () => Promise<void>;
  stop: () => Promise<void>;
  restart: () => Promise<void>;
}

/**
 * Командная палитра: Ctrl+K — поиск по разделам и действиям.
 *
 * Живёт отдельно от страниц: открывается глобально, действия берёт из тех же
 * store/ipc, что и интерфейс, поэтому состояние сервисов и темы совпадает.
 */
const CommandPalette: React.FC = () => {
  const t = useT();
  const navigate = useNavigate();
  const reduced = useAppearanceStore((s) => s.reduced);
  const preset = useAppearanceStore((s) => s.preset);
  const motionLevel = useAppearanceStore((s) => s.motion);
  const sidebarAutoHide = useSidebarStore((s) => s.autoHide);
  const sidebarRevealed = useSidebarStore((s) => s.revealed);
  const setSidebarAutoHide = useSidebarStore((s) => s.setAutoHide);
  const revealSidebar = useSidebarStore((s) => s.reveal);
  const concealSidebar = useSidebarStore((s) => s.conceal);
  const tgws = useTgwsStore((s) => s.status.state);
  const zapret = useZapretStore((s) => s.status.state);
  const warp = useWarpStore((s) => s.status.state);

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [canScroll, setCanScroll] = useState(false);

  const close = (): void => {
    setOpen(false);
    setQuery("");
    setActive(0);
  };

  // Открытие: Ctrl+K из любого места и событие от кнопки в сайдбаре.
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (
        (e.ctrlKey || e.metaKey) &&
        !e.shiftKey &&
        !e.altKey &&
        e.key.toLowerCase() === "k"
      ) {
        e.preventDefault();
        setOpen((prev) => !prev);
      }
    };
    const onOpen = (): void => setOpen(true);
    window.addEventListener("keydown", onKey);
    window.addEventListener("underworld:palette", onOpen);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("underworld:palette", onOpen);
    };
  }, []);

  // Пока палитра открыта, глобальные Ctrl+1..7 не должны уводить со страницы.
  useEffect(() => {
    if (open) document.documentElement.dataset.palette = "open";
    else delete document.documentElement.dataset.palette;
    return () => {
      delete document.documentElement.dataset.palette;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setActive(0);
    const id = window.setTimeout(() => inputRef.current?.focus(), 30);
    return () => window.clearTimeout(id);
  }, [open]);

  const items = useMemo<PaletteItem[]>(() => {
    const toggle = (
      state: string,
      start: () => Promise<void>,
      stop: () => Promise<void>,
    ): (() => Promise<void>) => (state === "running" ? stop : start);
    const pages: PaletteItem[] = [
      {
        id: "page.home",
        group: "pages",
        label: t("nav.overview"),
        hint: t("nav.hintOverview"),
        keywords: "home overview dashboard start 主页 概览 仪表盘",
        icon: HomeIcon,
        run: () => navigate("/home"),
      },
      {
        id: "page.subscriptions",
        group: "pages",
        label: t("nav.subscriptions"),
        hint: t("nav.hintSubscriptions"),
        keywords: "subscriptions profiles config links 订阅 配置 链接",
        icon: Layers,
        run: () => navigate("/subscriptions"),
      },
      {
        id: "page.pro",
        group: "pages",
        label: t("nav.pro"),
        hint: t("nav.hintPro"),
        keywords: "pro license paid лицензия 许可证",
        icon: Sparkles,
        run: () => navigate("/pro"),
      },
      {
        id: "page.account",
        group: "pages",
        label: t("nav.account"),
        hint: t("nav.hintAccount"),
        keywords: "account cloud profile privacy telemetry аккаунт облако профиль приватность статистика 账户 云端 资料 隐私 统计",
        icon: UserRound,
        run: () => navigate("/account"),
      },
      {
        id: "page.tgws",
        group: "pages",
        label: t("nav.tgws"),
        keywords: "tgws telegram proxy mtproto 电报 代理",
        icon: Boxes,
        run: () => navigate("/tgws"),
      },
      {
        id: "page.zapret",
        group: "pages",
        label: t("nav.zapret"),
        keywords: "zapret dpi bypass 拦截 绕过",
        icon: ShieldCheck,
        run: () => navigate("/zapret"),
      },
      {
        id: "page.warp",
        group: "pages",
        label: t("nav.warp"),
        keywords: "warp cloudflare tunnel dns 隧道 域名",
        icon: Gauge,
        run: () => navigate("/warp"),
      },
      {
        id: "page.hosts",
        group: "pages",
        label: t("nav.hosts"),
        keywords: "hosts dns generator 主机 文件",
        icon: BookOpen,
        run: () => navigate("/hosts"),
      },
      {
        id: "page.diagnostics",
        group: "pages",
        label: t("nav.diagnostics"),
        keywords: "diagnostics check network dns binaries 诊断 检查 网络",
        icon: Activity,
        run: () => navigate("/diagnostics"),
      },
      {
        id: "page.settings",
        group: "pages",
        label: t("nav.settings"),
        keywords: "settings preferences theme language 设置 首选项 主题 语言",
        icon: SettingsIcon,
        run: () => navigate("/settings"),
      },
    ];

    const services: ServiceState[] = [
      { state: tgws, start: tgwsStart, stop: tgwsStop, restart: tgwsRestart },
      {
        state: zapret,
        start: zapretStart,
        stop: zapretStop,
        restart: zapretRestart,
      },
      { state: warp, start: warpStart, stop: warpStop, restart: warpRestart },
    ];
    const names = ["TG WS", "Zapret", "WARP"];
    const serviceItems: PaletteItem[] = [];
    services.forEach((svc, i) => {
      const name = names[i];
      const running = svc.state === "running";
      serviceItems.push({
        id: `svc.${name}.toggle`,
        group: "services",
        label: `${running ? t("common.stop") : t("common.start")} · ${name}`,
        hint: running ? t("home.state.running") : t("home.state.stopped"),
        keywords: `${name.toLowerCase()} ${running ? "stop" : "start"} service запустить остановить 启动 停止 服务`,
        icon: running ? Square : Play,
        run: () => toggle(svc.state, svc.start, svc.stop)(),
      });
      serviceItems.push({
        id: `svc.${name}.restart`,
        group: "services",
        label: `${t("common.restart")} · ${name}`,
        hint: t("common.restartShort"),
        keywords: `${name.toLowerCase()} restart перезапуск 重启`,
        icon: RotateCcw,
        run: () => svc.restart(),
      });
    });
    const runningCount = services.filter((s) => s.state === "running").length;
    if (runningCount < services.length) {
      serviceItems.push({
        id: "svc.all.start",
        group: "services",
        label: t("palette.startAll"),
        keywords: "start all services запустить все 启动全部 全部启动",
        icon: Play,
        run: async () => {
          await Promise.allSettled(
            services.filter((s) => s.state !== "running").map((s) => s.start()),
          );
        },
      });
    }
    if (runningCount > 0) {
      serviceItems.push({
        id: "svc.all.stop",
        group: "services",
        label: t("palette.stopAll"),
        keywords: "stop all services остановить все 停止全部 全部停止",
        icon: Square,
        run: async () => {
          await Promise.allSettled(
            services.filter((s) => s.state === "running").map((s) => s.stop()),
          );
        },
      });
    }

    const appearance: PaletteItem[] = THEME_PRESETS.map((p) => ({
      id: `theme.${p.id}`,
      group: "appearance",
      label: p.label,
      hint: `${t(`preset.${p.id}.hint` as TKey)}${p.id === preset ? " · " + t("palette.current") : ""}`,
      keywords:
        `theme preset ${p.id} ${t(`preset.${p.id}.hint` as TKey)} тема оформление 主题 预设 外观 ${CN_PRESETS[p.id] ?? ""}`.toLowerCase(),
      icon: Palette,
      run: () => setThemePreset(p.id),
    }));
    appearance.push({
      id: "sidebar.toggle",
      group: "appearance",
      label: sidebarAutoHide && sidebarRevealed ? t("palette.sidebar.hide") : t("palette.sidebar.show"),
      hint: t("set.item.sidebar") + " · Ctrl+B",
      keywords: "sidebar panel hide show сайдбар панель скрыть показать 侧边栏 隐藏 显示",
      icon: PanelLeft,
      run: () => {
        if (!sidebarAutoHide) {
          void setSidebarAutoHide(true);
          return;
        }
        if (sidebarRevealed) concealSidebar(); else revealSidebar();
      },
    });
    appearance.push({
      id: "motion.toggle",
      group: "appearance",
      label:
        motionLevel === "reduced"
          ? t("palette.motion.restore")
          : t("palette.motion.reduce"),
      hint: t("set.item.motion"),
      keywords:
        "motion animation reduced reduce animations движение анимации 动态效果 动画 减少 恢复",
      icon: Sparkles,
      run: async () => {
        await requestMotionLevel(motionLevel === "reduced" ? "full" : "reduced");
      },
    });

    const languages: PaletteItem[] = LOCALES.map((l) => ({
      id: `lang.${l.value}`,
      group: "language",
      label: l.label,
      hint: t("settings.language"),
      keywords: `language locale ${l.value} язык 语言`.toLowerCase(),
      icon: Languages,
      run: () => setLocale(l.value),
    }));

    const data: PaletteItem[] = [
      {
        id: "data.checkUpdates",
        group: "data",
        label: t("palette.checkUpdates"),
        keywords:
          "updates update check github components обновления проверить обновление 更新 检查 组件",
        icon: RefreshCw,
        run: async () => {
          const toastId = toast.loading(t("palette.checkUpdatesRunning"));
          try {
            const [tgwsInfo, zapretInfo, warpInfo] = await Promise.all([
              tgwsCheckUpdate(true),
              zapretCheckUpdate(true),
              warpCheckUpdate(true),
            ]);
            const rows = [
              { name: "TG WS", info: tgwsInfo },
              { name: "Zapret", info: zapretInfo },
              { name: "WARP", info: warpInfo },
            ];
            const updates = rows
              .filter((r) => r.info.hasUpdate && r.info.latest)
              .map((r) => `${r.name} ${r.info.latest}`);
            if (updates.length > 0) {
              toast.success(
                t("palette.updatesAvailable", { list: updates.join(", ") }),
                { id: toastId },
              );
              return;
            }
            const failed = rows.filter((r) => r.info.error);
            if (failed.length > 0) {
              toast.error(
                t("palette.updatesFailed", {
                  error: failed.map((r) => r.name).join(", "),
                }),
                { id: toastId },
              );
              return;
            }
            toast.success(t("palette.updatesNone"), { id: toastId });
          } catch (e) {
            toast.error(t("palette.updatesFailed", { error: String(e) }), {
              id: toastId,
            });
          }
        },
      },
      {
        id: "data.exportConfig",
        group: "data",
        label: t("set.ui.exportConfig"),
        keywords: "export config yaml backup экспорт конфиг 导出 配置 备份",
        icon: Download,
        run: async () => {
          await exportConfig();
        },
      },
      {
        id: "data.exportLogs",
        group: "data",
        label: t("set.ui.exportLogs"),
        keywords: "export logs diagnostic журнал логи 导出 日志 诊断",
        icon: FileText,
        run: async () => {
          await exportLogs();
        },
      },
    ];

    return [...pages, ...serviceItems, ...appearance, ...languages, ...data];
  }, [
    t,
    navigate,
    preset,
    motionLevel,
    tgws,
    zapret,
    warp,
    sidebarAutoHide,
    sidebarRevealed,
    setSidebarAutoHide,
    revealSidebar,
    concealSidebar,
  ]);

  const ordered = useMemo<PaletteItem[]>(() => {
    const q = query.trim().toLowerCase();
    const filtered =
      q.length === 0
        ? items
        : items.filter((item) =>
            `${item.label} ${item.hint ?? ""} ${item.keywords}`
              .toLowerCase()
              .includes(q),
          );
    return GROUP_ORDER.flatMap((group) =>
      filtered.filter((item) => item.group === group),
    );
  }, [items, query]);

  // Тень у нижней кромки: список длиннее панели, и без неё обрезанная строка
  // читается как конец списка, а не как «есть ещё».
  const syncScroll = (): void => {
    const el = listRef.current;
    if (!el) return;
    setCanScroll(el.scrollHeight - el.scrollTop - el.clientHeight > 6);
  };

  useEffect(() => {
    if (!open) return;
    const el = listRef.current?.querySelector<HTMLElement>(
      '[data-active="true"]',
    );
    el?.scrollIntoView({ block: "nearest" });
    const id = window.setTimeout(syncScroll, 80);
    return () => window.clearTimeout(id);
  }, [active, open, ordered.length, query]);

  const runItem = (item: PaletteItem | undefined): void => {
    if (!item) return;
    close();
    try {
      const result = item.run();
      if (result instanceof Promise)
        result.catch((e: unknown) => toast.error(String(e)));
    } catch (e) {
      toast.error(String(e));
    }
  };

  const onKeyDown = (e: React.KeyboardEvent): void => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((prev) =>
        ordered.length === 0 ? 0 : (prev + 1) % ordered.length,
      );
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((prev) =>
        ordered.length === 0 ? 0 : (prev - 1 + ordered.length) % ordered.length,
      );
    } else if (e.key === "Enter") {
      e.preventDefault();
      runItem(ordered[active]);
    } else if (e.key === "Escape") {
      e.preventDefault();
      close();
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[120]"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduced ? 0 : 0.12 }}
        >
          <div
            className="absolute inset-0 bg-black/55 backdrop-blur-[2px]"
            onClick={close}
          />
          <div className="relative flex justify-center px-4 pt-[12vh]">
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label={t("palette.search")}
              initial={{
                opacity: 0,
                y: reduced ? 0 : -8,
                scale: reduced ? 1 : 0.985,
              }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{
                opacity: 0,
                y: reduced ? 0 : -6,
                scale: reduced ? 1 : 0.99,
              }}
              transition={{ duration: reduced ? 0 : 0.16, ease: "easeOut" }}
              className="w-full max-w-[580px] overflow-hidden rounded-2xl border border-[var(--line-strong)] shadow-[0_28px_90px_rgba(0,0,0,0.6)] backdrop-blur-2xl"
              style={{
                background:
                  "color-mix(in srgb, var(--surface-1) 94%, transparent)",
              }}
            >
              <div className="flex h-14 items-center gap-3 border-b border-[var(--line-soft)] px-4">
                <Search size={17} className="shrink-0 text-[var(--text-3)]" />
                <input
                  ref={inputRef}
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setActive(0);
                  }}
                  onKeyDown={onKeyDown}
                  placeholder={t("palette.placeholder")}
                  aria-label={t("palette.placeholder")}
                  className="min-w-0 flex-1 bg-transparent text-sm text-[var(--text-1)] outline-none placeholder:text-[var(--text-3)]"
                />
                <kbd className="palette-kbd">Esc</kbd>
              </div>

              <div className="relative">
                <div
                  ref={listRef}
                  onScroll={syncScroll}
                  className="palette-list max-h-[52vh] overflow-y-auto py-1.5"
                >
                  {ordered.length === 0 && (
                    <div className="px-4 py-10 text-center text-sm text-[var(--text-3)]">
                      {t("palette.empty")}
                    </div>
                  )}
                  {GROUP_ORDER.map((group) => {
                    const groupItems = ordered.filter(
                      (item) => item.group === group,
                    );
                    if (groupItems.length === 0) return null;
                    return (
                      <div key={group}>
                        <div className="px-4 pb-1 pt-2 text-[10px] uppercase tracking-[0.14em] text-[var(--text-3)]">
                          {t(`palette.group.${group}` as TKey)}
                        </div>
                        {groupItems.map((item) => {
                          const Icon = item.icon;
                          const index = ordered.indexOf(item);
                          const isActive = index === active;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              data-active={isActive}
                              onMouseEnter={() => setActive(index)}
                              onClick={() => runItem(item)}
                              className={`relative flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors ${isActive ? "bg-[var(--wash-hover)] text-white" : "text-[var(--text-1)] hover:bg-[var(--wash)]"}`}
                            >
                              {isActive && (
                                <span className="absolute left-0 top-1/2 h-5 w-[2px] -translate-y-1/2 rounded-r bg-[var(--accent)]" />
                              )}
                              <Icon
                                size={16}
                                className="shrink-0 text-[var(--text-2)]"
                              />
                              <span className="min-w-0 flex-1 truncate text-sm">
                                {item.label}
                              </span>
                              {item.hint && (
                                <span className="hidden shrink-0 truncate text-[11px] text-[var(--text-3)] sm:block">
                                  {item.hint}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
                {canScroll && (
                  <div
                    className="pointer-events-none absolute inset-x-0 bottom-0 h-12"
                    style={{
                      background:
                        "linear-gradient(to top, var(--surface-1), transparent)",
                    }}
                  />
                )}
              </div>

              <div className="flex h-10 items-center gap-4 border-t border-[var(--line-soft)] px-4 text-[11px] text-[var(--text-3)]">
                <span className="flex items-center gap-1.5">
                  <kbd className="palette-kbd">↑</kbd>
                  <kbd className="palette-kbd">↓</kbd>
                  {t("palette.navHint")}
                </span>
                <span className="flex items-center gap-1.5">
                  <kbd className="palette-kbd">Enter</kbd>
                  {t("palette.runHint")}
                </span>
                <span className="ml-auto">Ctrl K</span>
              </div>
            </motion.div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default CommandPalette;
