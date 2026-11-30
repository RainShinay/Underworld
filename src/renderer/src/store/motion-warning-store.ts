import { create } from 'zustand'
import { setMotionLevel, useAppearanceStore } from './appearance-store'

/**
 * Единая точка включения полной анимации.
 *
 * Любой вход — настройки, палитра команд, будущие быстрые действия —
 * проходит через requestMotionLevel(). Если пользователь сейчас в щадящем
 * режиме, сначала открывается предупреждение о нагрузке; только после
 * подтверждения настройка применяется и сохраняется.
 */
interface MotionWarningState {
  open: boolean
}

export const useMotionWarningStore = create<MotionWarningState>(() => ({ open: false }))

let resolvePending: ((applied: boolean) => void) | null = null

export const requestMotionLevel = async (level: MotionLevel): Promise<boolean> => {
  const state = useAppearanceStore.getState()
  // Полную нельзя включить без предупреждения ни в сохранённом reduced,
  // ни когда Windows просит уменьшить движение и пользователь ещё не подтвердил override.
  if (level === 'full' && (state.motion === 'reduced' || (state.osReduced && !state.motionOverride))) {
    useMotionWarningStore.setState({ open: true })
    return new Promise<boolean>((resolve) => {
      resolvePending = resolve
    })
  }
  await setMotionLevel(level)
  return true
}

export const cancelMotionWarning = (): void => {
  const resolve = resolvePending
  resolvePending = null
  useMotionWarningStore.setState({ open: false })
  resolve?.(false)
}

export const confirmMotionWarning = async (): Promise<void> => {
  const resolve = resolvePending
  resolvePending = null
  try {
    await setMotionLevel('full')
    useMotionWarningStore.setState({ open: false })
    resolve?.(true)
  } catch (e) {
    useMotionWarningStore.setState({ open: false })
    resolve?.(false)
    throw e
  }
}