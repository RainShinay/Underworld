import { create } from 'zustand'
import { getAppConfig, patchAppConfig } from '@renderer/utils/ipc'

/**
 * Поведение боковой панели.
 *
 * autoHide=false — панель закреплена и занимает место в сетке.
 * autoHide=true  — панель уезжает за левый край, остаётся язычок;
 *                  клик или Ctrl+B выдвигает её и сдвигает контент вправо.
 * Настройка живёт в конфиге, а revealed — только состояние текущего сеанса.
 */
interface SidebarState {
  autoHide: boolean
  revealed: boolean
  setAutoHide: (value: boolean) => Promise<void>
  reveal: () => void
  conceal: () => void
}

export const useSidebarStore = create<SidebarState>((set, get) => ({
  autoHide: false,
  revealed: false,
  setAutoHide: async (value) => {
    const previous = get().autoHide
    set({ autoHide: value, revealed: false })
    try {
      await patchAppConfig({ sidebarAutoHide: value } as Partial<AppConfig>)
    } catch (e) {
      set({ autoHide: previous })
      throw e
    }
  },
  reveal: () => {
    if (get().autoHide) set({ revealed: true })
  },
  conceal: () => set({ revealed: false })
}))

/** Подтягивает сохранённое поведение и слушает изменения конфига. */
export const initSidebar = (): (() => void) => {
  const sync = (cfg: Partial<AppConfig> | null | undefined): void => {
    const autoHide = cfg?.sidebarAutoHide === true
    useSidebarStore.setState((state) => ({
      autoHide,
      // При закреплении выдвинутое состояние больше не нужно.
      revealed: autoHide ? state.revealed : false
    }))
  }
  getAppConfig().then(sync).catch(() => sync(null))
  const onConfig = (_e: unknown, cfg: AppConfig): void => sync(cfg)
  window.electron.ipcRenderer.on('config:updated', onConfig)
  return () => window.electron.ipcRenderer.removeListener('config:updated', onConfig)
}
