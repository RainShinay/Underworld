import { getAppConfigSync } from '../config/app'
import { accent2ForPreset, accentForPreset } from '../../shared/theme-presets'
import { accentForBackground } from '../../shared/background-accent'

export interface ThemePalette {
  accent: string
  accent2: string
}

/** Акцент системных поверхностей: свой фон важнее пресета темы. */
export function paletteForConfig(config: AppConfig): ThemePalette {
  const fromBackground = accentForBackground(config.background)
  if (fromBackground) {
    return { accent: fromBackground.accent, accent2: fromBackground.accent2 }
  }
  return {
    accent: accentForPreset(config.themePreset),
    accent2: accent2ForPreset(config.themePreset)
  }
}

export function currentPalette(): ThemePalette {
  return paletteForConfig(getAppConfigSync())
}
