import { create } from 'zustand'

interface BackgroundStore {
  /** Атмосферная сцена живая; reduced отключает движение на уровне рендера. */
  animated: boolean
  /** Готов ли фон к отрисовке после старта. */
  ready: boolean
  setReady: (v: boolean) => void
  /** Подписка на config:updated уже навешена (защита от дублей). */
  watching: boolean
  setWatching: (v: boolean) => void
}

export const useBackgroundStore = create<BackgroundStore>((set) => ({
  animated: true,
  ready: false,
  setReady: (ready): void => set({ ready }),
  watching: false,
  setWatching: (watching): void => set({ watching })
}))

/** Фон живёт в полном режиме; reduced гасит анимацию в AmbientBackground. */
export const loadBackgroundSettings = async (): Promise<void> => {
  useBackgroundStore.setState({ animated: true, ready: true })
}
