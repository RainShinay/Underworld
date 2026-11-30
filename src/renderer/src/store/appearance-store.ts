import { create } from 'zustand'
import { getAppConfig, patchAppConfig } from '@renderer/utils/ipc'

/**
 * Оформление приложения: пресет темы и уровень движения.
 *
 * Оба параметра живут в конфиге на диске (main владеет ими), но применяются
 * к DOM здесь: <html data-theme="…" data-motion="…"> переключает набор
 * CSS-переменных из assets/main.css. Благодаря этому пресет действует
 * на все страницы сразу, а не только на ту, где его выбрали.
 */

import { THEME_PRESETS, isThemePreset } from '../../../shared/theme-presets'
import { accentForBackground, type BackgroundAccent } from '../../../shared/background-accent'

export { THEME_PRESETS }
export type { ThemePresetMeta } from '../../../shared/theme-presets'

const MOTION_QUERY = '(prefers-reduced-motion: reduce)'

interface AppearanceState {
  preset: AppThemePreset
  /** Сохранённая настройка: 'full' | 'reduced'. */
  motion: MotionLevel
  /** Характер неоновой обводки интерфейса. */
  neon: NeonStyle
  /** Плотные кнопки вместо полупрозрачных. */
  opaqueButtons: boolean
  /** Системное «уменьшить движение» — по умолчанию сильнее настройки. */
  osReduced: boolean
  /** Пользователь явно подтвердил полную анимацию вопреки системной настройке. */
  motionOverride: boolean
  /** Фактический режим: настройка, системное ограничение или ручной override. */
  reduced: boolean
  /** Свой фон задаёт акцент: тема красит поверхности, но не акцент. */
  accentOverride: BackgroundAccent | null
}

const NEON_VALUES: NeonStyle[] = ['off', 'line', 'duo', 'pulse']
const isNeon = (value: unknown): value is NeonStyle => NEON_VALUES.includes(value as NeonStyle)

export const useAppearanceStore = create<AppearanceState>(() => ({
  preset: 'graphite',
  motion: 'full',
  neon: 'line',
  opaqueButtons: false,
  osReduced: false,
  motionOverride: false,
  reduced: false,
  accentOverride: null
}))

/**
 * Акцент из своего фона перекрывает пресет темы инлайновыми переменными на
 * <html>: селекторы data-theme их не перебивают. Фон сменился на атмосферный —
 * переменные снимаем, и акцент снова берётся из CSS-пресета.
 */
const applyAccentOverride = (accent: BackgroundAccent | null): void => {
  const root = document.documentElement
  const vars: Record<string, string | undefined> = {
    '--accent': accent?.accent,
    '--accent-2': accent?.accent2,
    '--accent-strong': accent?.strong,
    '--accent-contrast': accent?.contrast
  }
  for (const [name, value] of Object.entries(vars)) {
    if (value) root.style.setProperty(name, value)
    else root.style.removeProperty(name)
  }
  if (accent) root.dataset.accentSource = 'background'
  else delete root.dataset.accentSource
  useAppearanceStore.setState({ accentOverride: accent })
}

/**
 * Переносит состояние в DOM. Вызывается и после загрузки конфига, и после
 * каждого config:updated — так настройка, изменённая из другого окна
 * или импортом конфига, тоже доезжает до интерфейса.
 */
const applyAppearance = (
  preset: AppThemePreset,
  motion: MotionLevel,
  neon: NeonStyle,
  opaqueButtons: boolean,
  motionOverride: boolean
): void => {
  const osReduced = window.matchMedia(MOTION_QUERY).matches
  const reduced = motion === 'reduced' || (osReduced && !motionOverride)
  const root = document.documentElement
  root.dataset.theme = preset
  root.dataset.motion = reduced ? 'reduced' : 'full'
  root.dataset.neon = neon
  root.dataset.buttons = opaqueButtons ? 'solid' : 'glass'
  useAppearanceStore.setState({
    preset,
    motion,
    neon,
    opaqueButtons,
    osReduced,
    motionOverride: motion === 'full' && motionOverride,
    reduced
  })
}

/** Применяет настройки оформления при старте и следит за их изменениями. */
export const initAppearance = (): (() => void) => {
  const sync = (cfg: Partial<AppConfig> | null | undefined): void => {
    const preset = isThemePreset(cfg?.themePreset) ? cfg.themePreset : 'graphite'
    const motion: MotionLevel = cfg?.motionLevel === 'reduced' ? 'reduced' : 'full'
    const neon: NeonStyle = isNeon(cfg?.neonStyle) ? cfg.neonStyle : 'line'
    const motionOverride = motion === 'full' && cfg?.motionOverride === true
    // Без background в патче (частичное обновление) не сбрасываем акцент.
    if (cfg?.background !== undefined) {
      applyAccentOverride(accentForBackground(cfg.background))
    }
    applyAppearance(preset, motion, neon, cfg?.opaqueButtons === true, motionOverride)
  }

  getAppConfig()
    .then((cfg) => sync(cfg))
    .catch(() => sync(null))

  const onConfig = (_e: unknown, cfg: AppConfig): void => sync(cfg)
  window.electron.ipcRenderer.on('config:updated', onConfig)

  // Системная настройка «уменьшить движение» может измениться на ходу.
  const media = window.matchMedia(MOTION_QUERY)
  const onMedia = (): void => {
    const s = useAppearanceStore.getState()
    applyAppearance(s.preset, s.motion, s.neon, s.opaqueButtons, s.motionOverride)
  }
  media.addEventListener('change', onMedia)

  return () => {
    window.electron.ipcRenderer.removeListener('config:updated', onConfig)
    media.removeEventListener('change', onMedia)
  }
}

/** Выбирает пресет: сразу применяет и сохраняет в конфиг. */
export const setThemePreset = async (preset: AppThemePreset): Promise<void> => {
  const state = useAppearanceStore.getState()
  const previous = state.preset
  applyAppearance(preset, state.motion, state.neon, state.opaqueButtons, state.motionOverride)
  try {
    await patchAppConfig({ themePreset: preset } as Partial<AppConfig>)
  } catch (e) {
    applyAppearance(previous, state.motion, state.neon, state.opaqueButtons, state.motionOverride)
    throw e
  }
}

/** Переключает уровень движения: сразу применяет и сохраняет в конфиг. */
export const setMotionLevel = async (motion: MotionLevel): Promise<void> => {
  const state = useAppearanceStore.getState()
  const previous = state.motion
  const previousOverride = state.motionOverride
  // Явный выбор «Полная» — это согласие обойти системный prefers-reduced-motion.
  // Сохраняем его, чтобы после перезапуска не возвращаться молча в reduced.
  const motionOverride = motion === 'full' && window.matchMedia(MOTION_QUERY).matches
  applyAppearance(state.preset, motion, state.neon, state.opaqueButtons, motionOverride)
  try {
    await patchAppConfig({ motionLevel: motion, motionOverride } as Partial<AppConfig>)
  } catch (e) {
    applyAppearance(state.preset, previous, state.neon, state.opaqueButtons, previousOverride)
    throw e
  }
}

/** Выбирает характер неоновой обводки. */
export const setNeonStyle = async (neon: NeonStyle): Promise<void> => {
  const state = useAppearanceStore.getState()
  const previous = state.neon
  applyAppearance(state.preset, state.motion, neon, state.opaqueButtons, state.motionOverride)
  try {
    await patchAppConfig({ neonStyle: neon } as Partial<AppConfig>)
  } catch (e) {
    applyAppearance(state.preset, state.motion, previous, state.opaqueButtons, state.motionOverride)
    throw e
  }
}

/** Плотные кнопки: убирает просвечивание фона сквозь элементы управления. */
export const setOpaqueButtons = async (opaque: boolean): Promise<void> => {
  const state = useAppearanceStore.getState()
  const previous = state.opaqueButtons
  applyAppearance(state.preset, state.motion, state.neon, opaque, state.motionOverride)
  try {
    await patchAppConfig({ opaqueButtons: opaque } as Partial<AppConfig>)
  } catch (e) {
    applyAppearance(state.preset, state.motion, state.neon, previous, state.motionOverride)
    throw e
  }
}
