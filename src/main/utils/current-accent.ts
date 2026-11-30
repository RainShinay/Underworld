import { getAppConfigSync } from '../config/app'
import { accentForPreset } from '../../shared/theme-presets'

/** Цвет активного акцента для tray и системных уведомлений. */
export const getCurrentAccent = (): string =>
  accentForPreset(getAppConfigSync().themePreset)
