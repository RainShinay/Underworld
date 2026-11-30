import { getAppConfigSync } from '../config/app'
import { accentForPreset } from '../../shared/theme-presets'
import { accentForBackground } from '../../shared/background-accent'

/**
 * Цвет активного акцента для tray и системных уведомлений.
 * Свой градиент или сплошной цвет задаёт акцент сам — как и в интерфейсе.
 */
export const getCurrentAccent = (): string => {
  const cfg = getAppConfigSync()
  return accentForBackground(cfg.background)?.accent ?? accentForPreset(cfg.themePreset)
}
