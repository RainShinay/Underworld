/**
 * Единый каталог пресетов оформления.
 *
 * Один и тот же список используют настройки, трей и текст уведомлений:
 * если добавить тему только в CSS, она появится в интерфейсе, но останется
 * без правильного акцента в системных поверхностях. Держим источник правды
 * рядом с общими типами.
 */
export interface ThemePresetMeta {
  id: AppThemePreset
  label: string
  /** Акцент пресета — для образца в настройках, независимо от активной темы. */
  accent: string
  /** Второй акцент: используется свечением и переливающимися темами. */
  accent2?: string
  /** Подложка пресета — второй слой образца. */
  surface: string
  /** Готовый градиент для живого образца в настройках. */
  gradient?: string
  /** Тема переливается: свечение и фирменная строка анимированы. */
  animated?: boolean
}

export const THEME_PRESETS: ThemePresetMeta[] = [
  { id: 'graphite', label: 'Graphite', accent: '#b8f36b', surface: '#111416' },
  { id: 'nord', label: 'Nord', accent: '#88c0d0', surface: '#0e1518' },
  { id: 'ember', label: 'Ember', accent: '#f3a35c', surface: '#191210' },
  { id: 'violet', label: 'Violet', accent: '#a78bfa', surface: '#15121f' },
  { id: 'ocean', label: 'Ocean', accent: '#5eead4', surface: '#071820' },
  { id: 'sakura', label: 'Sakura', accent: '#f9a8d4', surface: '#1b0e16' },
  { id: 'solar', label: 'Solar', accent: '#facc15', surface: '#1c1507' },
  { id: 'cyber', label: 'Cyber', accent: '#f472b6', accent2: '#22d3ee', surface: '#150b1f' },
  {
    id: 'aurora',
    label: 'Aurora',
    accent: '#7dd3fc',
    accent2: '#a78bfa',
    surface: '#07151a',
    gradient: 'linear-gradient(135deg, #7dd3fc 0%, #a78bfa 48%, #5eead4 100%)',
    animated: true
  },
  {
    id: 'holo',
    label: 'Holo',
    accent: '#f0abfc',
    accent2: '#67e8f9',
    surface: '#17101d',
    gradient: 'linear-gradient(135deg, #f0abfc 0%, #facc15 34%, #67e8f9 68%, #f0abfc 100%)',
    animated: true
  }
]

const FALLBACK_ACCENT = '#b8f36b'

export const isThemePreset = (value: unknown): value is AppThemePreset =>
  THEME_PRESETS.some((preset) => preset.id === value)

export const presetMeta = (value: unknown): ThemePresetMeta =>
  THEME_PRESETS.find((preset) => preset.id === value) ?? THEME_PRESETS[0]

export const accentForPreset = (value: unknown): string => presetMeta(value).accent || FALLBACK_ACCENT

export const accent2ForPreset = (value: unknown): string => presetMeta(value).accent2 || presetMeta(value).accent
