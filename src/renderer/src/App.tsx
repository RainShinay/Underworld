import { Suspense, useEffect } from "react";
import { useRoutes, useLocation, useNavigate } from "react-router-dom";
import { Toaster, toast } from "sonner";
import { AnimatePresence, motion } from "framer-motion";
import routes from "@renderer/routes";
import AppSidebar from "@renderer/components/app-sidebar";
import WindowControls from "@renderer/components/window-controls";
import BackgroundLayer from "@renderer/components/background-layer";
import ServiceToasts from "@renderer/components/service-toasts";
import CommandPalette from "@renderer/components/command-palette";
import IntroSplash from "@renderer/components/intro-splash";
import MotionWarningDialog from "@renderer/components/motion-warning";
import PrivacyConsentDialog from "@renderer/components/privacy-consent";
import AppUpdateDialog from "@renderer/components/app-update-dialog";
import { getAppConfig, setUiZoom, telemetryEvent } from "@renderer/utils/ipc";
import { attachTgwsStore } from "@renderer/store/tgws-store";
import { attachZapretStore } from "@renderer/store/zapret-store";
import { attachWarpStore } from "@renderer/store/warp-store";
import { loadBackgroundSettings } from "@renderer/store/background-store";
import { maybePromptPrivacyConsent } from "@renderer/store/privacy-consent-store";
import { initSidebar, useSidebarStore } from "@renderer/store/sidebar-store";
import { useAdaptiveDensity } from "@renderer/lib/adaptive-layout";
import {
  initAppearance,
  useAppearanceStore,
} from "@renderer/store/appearance-store";

const pageVariants = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -8 },
};

// Щадящий режим: только смена прозрачности, без сдвига страницы.
const pageVariantsReduced = {
  initial: { opacity: 0 },
  animate: { opacity: 1 },
  exit: { opacity: 0 },
};

const PageFallback: React.FC = () => (
  <div className="page-loading" aria-hidden="true">
    <i />
    <i />
    <i />
  </div>
);

const PAGE_SHORTCUTS: Record<string, string> = {
  "1": "/home",
  "2": "/tgws",
  "3": "/zapret",
  "4": "/warp",
  "5": "/hosts",
  "6": "/diagnostics",
  "7": "/settings",
};

const App: React.FC = () => {
  const page = useRoutes(routes);
  const location = useLocation();
  const navigate = useNavigate();
  const reduceMotion = useAppearanceStore((s) => s.reduced);
  const sidebarAutoHide = useSidebarStore((s) => s.autoHide);
  const sidebarRevealed = useSidebarStore((s) => s.revealed);
  useAdaptiveDensity();

  useEffect(() => {
    const d1 = attachTgwsStore();
    const d2 = attachZapretStore();
    const d3 = attachWarpStore();
    // Тема и уровень движения применяются к <html> до первого кадра:
    // CSS-переменные пресета действуют на весь интерфейс, не только на текущую страницу.
    const stopAppearance = initAppearance();
    const stopSidebar = initSidebar();
    // Настройки фона (интерактивный след) живут в конфиге на диске —
    // подтягиваем их при старте, чтобы эффект сразу был в нужном состоянии.
    void loadBackgroundSettings();
    return () => {
      d1();
      d2();
      d3();
      stopAppearance();
      stopSidebar();
    };
  }, []);

  // Анонимная статистика принимает только стабильное имя маршрута.
  // Если согласие не дано, main-процесс молча отбросит событие.
  useEffect(() => {
    void telemetryEvent("page.view", { page: location.pathname }).catch(() => void 0);
  }, [location.pathname]);

  // Экран приватности — один раз, после заставки: одновременно с ней он
  // выглядел бы частью анимации. Если заставку уже видели в этой сессии,
  // показываем сразу; таймер — страховка на случай пропущенного события.
  useEffect(() => {
    let handled = false;
    const run = (): void => {
      if (handled) return;
      handled = true;
      void maybePromptPrivacyConsent();
    };
    window.addEventListener("uw:intro-done", run);
    let seen = false;
    try {
      seen = sessionStorage.getItem("uw.intro.seen") === "1";
    } catch {
      seen = false;
    }
    if (seen) run();
    const fallback = window.setTimeout(run, 6500);
    return () => {
      window.removeEventListener("uw:intro-done", run);
      window.clearTimeout(fallback);
    };
  }, []);

  // Keyboard shortcuts: Ctrl+1..7 for page navigation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent): void => {
      // Палитра перехватывает клавиатуру: Ctrl+1..7 при открытом поиске не должны
      // уводить пользователя со страницы, пока он набирает запрос.
      if (document.documentElement.dataset.palette === "open") return;
      if (e.ctrlKey && !e.shiftKey && !e.altKey) {
        const path = PAGE_SHORTCUTS[e.key];
        if (path) {
          e.preventDefault();
          navigate(path);
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [navigate]);

  // Масштаб интерфейса живёт у окна (zoomFactor): применяем из конфига при
  // старте и на каждый config:updated — включая импорт конфига.
  useEffect(() => {
    const apply = (cfg: AppConfig): void => {
      if (typeof cfg?.uiScale === "number")
        void setUiZoom(cfg.uiScale).catch(() => void 0);
    };
    getAppConfig()
      .then(apply)
      .catch(() => void 0);
    const listener = (_e: unknown, cfg: AppConfig): void => {
      if (cfg) apply(cfg);
    };
    window.electron.ipcRenderer.on("config:updated", listener);
    return () => {
      window.electron.ipcRenderer.removeListener("config:updated", listener);
    };
  }, []);

  useEffect(() => {
    const handleShowError = (
      _e: unknown,
      title: string,
      message: string,
    ): void => {
      // Ошибки из главного процесса раньше уходили только в консоль —
      // пользователь о них не узнавал.
      toast.error(title, { description: message, duration: 8000 });
    };
    window.electron.ipcRenderer.on("showError", handleShowError);
    return () => {
      window.electron.ipcRenderer.removeAllListeners("showError");
    };
  }, []);

  return (
    <div className="flex w-full h-screen overflow-hidden text-white relative">
      <IntroSplash />
      <BackgroundLayer />
      <div className="fixed top-0 left-0 right-0 h-8 z-50 flex items-center justify-end app-drag">
        <WindowControls />
      </div>
      <AppSidebar />
      <div className={"app-main relative z-[2] flex-1 h-full overflow-y-auto pt-8" + (sidebarAutoHide ? (sidebarRevealed ? " is-shifted" : " is-full") : "")}>
        <AnimatePresence mode="wait">
          <motion.div
            key={location.pathname}
            className="page-stage"
            variants={reduceMotion ? pageVariantsReduced : pageVariants}
            initial="initial"
            animate="animate"
            exit="exit"
            transition={{ duration: reduceMotion ? 0 : 0.2, ease: "easeInOut" }}
          >
            <Suspense fallback={<PageFallback />}>{page}</Suspense>
          </motion.div>
        </AnimatePresence>
      </div>
      <ServiceToasts />
      <CommandPalette />
      <MotionWarningDialog />
      <PrivacyConsentDialog />
      <AppUpdateDialog />
      <Toaster position="bottom-right" theme="dark" />
    </div>
  );
};

export default App;
