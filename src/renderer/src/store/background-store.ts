import { create } from 'zustand'
import { getAppConfig, patchAppConfig } from '@renderer/utils/ipc'

interface BackgroundStore {
  /** Анимация фона: дрейф тумана и взвесь. */
  animated: boolean
  /** Готов ли конфиг (до этого фон рисуется в «тихом» режиме). */
  ready: boolean
  setAnimated: (v: boolean) => void
  setReady: (v: boolean) => void
  /** Подписка на config:updated уже навешена (защита от дублей). */
  watching: boolean
  setWatching: (v: boolean) => void
}

/**
 * Настройка фона живёт в zustand, чтобы переключатель в настройках применялся
 * мгновенно, не дожидаясь записи на диск. Главный процесс рассылает
 * `config:updated` (см. main/config/app.ts), поэтому изменения из другого окна
 * или из импорта конфига тоже доезжают сюда — подписка ниже.
 */
export const useBackgroundStore = create<BackgroundStore>((set) => ({
  animated: true,
  ready: false,
  setAnimated: (animated): void => set({ animated }),
  setReady: (ready): void => set({ ready }),
  watching: false,
  setWatching: (watching): void => set({ watching })
}))

/** Загружает сохранённые настройки фона и следит за их изменениями. */
export const loadBackgroundSettings = async (): Promise<void> => {
  try {
    const cfg = await getAppConfig()
    useBackgroundStore.getState().setAnimated(cfg.backgroundAnimated ?? true)
  } catch {
    useBackgroundStore.getState().setAnimated(true)
  } finally {
    useBackgroundStore.getState().setReady(true)
  }

  if (!useBackgroundStore.getState().watching) {
    useBackgroundStore.getState().setWatching(true)
    window.electron.ipcRenderer.on('config:updated', (_e, cfg: AppConfig) => {
      if (typeof cfg?.backgroundAnimated === 'boolean') {
        useBackgroundStore.getState().setAnimated(cfg.backgroundAnimated)
      }
    })
  }
}

/** Сохраняет настройку анимации фона в конфиг на диск. */
export const saveBackgroundAnimated = async (value: boolean): Promise<void> => {
  useBackgroundStore.getState().setAnimated(value)
  await patchAppConfig({ backgroundAnimated: value } as Partial<AppConfig>)
}

