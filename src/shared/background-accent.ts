/**
 * Акцент, выведенный из собственного фона.
 *
 * Когда фон — градиент или сплошной цвет, пресет темы перестаёт задавать
 * акцент: иначе зелёный «Graphite» спорит с синим градиентом, который выбрал
 * пользователь. Цвет акцента берём из самого фона, но приводим его к рабочему
 * диапазону: тёмный фон иначе дал бы невидимый акцент, а пастельный — слишком
 * бледный. Насыщенные тона сохраняем и слегка поднимаем, светлость держим
 * около 0.62–0.78.
 *
 * Нейтральный фон (серый, почти чёрный градиент по умолчанию) hue не несёт —
 * подстраиваться не под что, поэтому там акцент остаётся темой и функция
 * возвращает null.
 */
export interface BackgroundAccent {
  /** Основной акцент интерфейса. */
  accent: string
  /** Второй акцент для парных обводок и переливов. */
  accent2: string
  /** Светлее основного: hover и активные подложки. */
  strong: string
  /** Текст поверх акцентной плашки. */
  contrast: string
}

interface Rgb {
  r: number
  g: number
  b: number
}

interface Hsl {
  h: number
  s: number
  l: number
}

/** Ниже этой насыщенности цвет считаем нейтральным: hue у серого случайный. */
const NEUTRAL_SATURATION = 0.15
/** Слишком тёмный фон почти не несёт цвета — акцент из него вышел бы грязным. */
const DARK_BACKGROUND_LIGHTNESS = 0.1
const DARK_BACKGROUND_SATURATION = 0.5
const MIN_ACCENT_SATURATION = 0.85
const MIN_ACCENT_LIGHTNESS = 0.62
const MAX_ACCENT_LIGHTNESS = 0.78
const DARK_TEXT = '#0b0f0c'

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value))

/** #rgb, #rrggbb и #rrggbbaa; всё остальное (rgb(), url(), мусор) — null. */
const parseHex = (value: unknown): Rgb | null => {
  if (typeof value !== 'string') return null
  const hex = value.trim().replace(/^#/, '')
  if (!/^[0-9a-f]{3,8}$/i.test(hex)) return null
  const full =
    hex.length === 3
      ? hex.split('').map((part) => part + part).join('')
      : hex.length === 4
        ? hex.slice(0, 3).split('').map((part) => part + part).join('')
        : hex.slice(0, 6)
  if (full.length !== 6) return null
  return {
    r: parseInt(full.slice(0, 2), 16),
    g: parseInt(full.slice(2, 4), 16),
    b: parseInt(full.slice(4, 6), 16)
  }
}

const toHex = ({ r, g, b }: Rgb): string =>
  '#' + [r, g, b].map((part) => clamp(Math.round(part), 0, 255).toString(16).padStart(2, '0')).join('')

const rgbToHsl = ({ r, g, b }: Rgb): Hsl => {
  const rn = r / 255
  const gn = g / 255
  const bn = b / 255
  const max = Math.max(rn, gn, bn)
  const min = Math.min(rn, gn, bn)
  const delta = max - min
  const l = (max + min) / 2
  if (delta === 0) return { h: 0, s: 0, l }
  const s = delta / (1 - Math.abs(2 * l - 1))
  let h: number
  if (max === rn) h = ((gn - bn) / delta) % 6
  else if (max === gn) h = (bn - rn) / delta + 2
  else h = (rn - gn) / delta + 4
  return { h: (h * 60 + 360) % 360, s, l }
}

const hslToRgb = ({ h, s, l }: Hsl): Rgb => {
  const c = (1 - Math.abs(2 * l - 1)) * s
  const hp = (((h % 360) + 360) % 360) / 60
  const x = c * (1 - Math.abs((hp % 2) - 1))
  const m = l - c / 2
  let rgb: [number, number, number]
  if (hp < 1) rgb = [c, x, 0]
  else if (hp < 2) rgb = [x, c, 0]
  else if (hp < 3) rgb = [0, c, x]
  else if (hp < 4) rgb = [0, x, c]
  else if (hp < 5) rgb = [x, 0, c]
  else rgb = [c, 0, x]
  return {
    r: Math.round((rgb[0] + m) * 255),
    g: Math.round((rgb[1] + m) * 255),
    b: Math.round((rgb[2] + m) * 255)
  }
}

const relativeLuminance = ({ r, g, b }: Rgb): number => {
  const channel = (value: number): number => {
    const c = value / 255
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
  }
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
}

/** Текст на акцентной плашке: тёмный или белый — что контрастнее. */
const contrastOn = (hex: string): string => {
  const rgb = parseHex(hex)
  if (!rgb) return DARK_TEXT
  const l = relativeLuminance(rgb)
  const dark = (l + 0.05) / 0.05
  const light = 1.05 / (l + 0.05)
  return dark >= light ? DARK_TEXT : '#ffffff'
}

const shiftHue = (hex: string, degrees: number): string => {
  const rgb = parseHex(hex)
  if (!rgb) return hex
  const hsl = rgbToHsl(rgb)
  return toHex(hslToRgb({ ...hsl, h: hsl.h + degrees }))
}

/** Рабочий акцент из цвета фона: тот же hue, видимая насыщенность и светлота. */
const accentFromColor = (rgb: Rgb): string | null => {
  const { h, s, l } = rgbToHsl(rgb)
  if (s < NEUTRAL_SATURATION) return null
  if (l < DARK_BACKGROUND_LIGHTNESS && s < DARK_BACKGROUND_SATURATION) return null
  return toHex(
    hslToRgb({
      h,
      s: clamp(Math.max(s, MIN_ACCENT_SATURATION), MIN_ACCENT_SATURATION, 0.95),
      l: clamp(l, MIN_ACCENT_LIGHTNESS, MAX_ACCENT_LIGHTNESS)
    })
  )
}

const buildAccent = (accent: string, accent2: string): BackgroundAccent => {
  const hsl = parseHex(accent)
  const strong = hsl
    ? toHex(hslToRgb({ ...rgbToHsl(hsl), l: Math.min(0.92, rgbToHsl(hsl).l + 0.13) }))
    : accent
  return { accent, accent2, strong, contrast: contrastOn(accent) }
}

/**
 * null — фон не задаёт акцент: атмосферный фон, картинка, серый или чёрный
 * градиент, битые цвета. Тогда работает пресет темы.
 */
export const accentForBackground = (bg: BackgroundConfig | null | undefined): BackgroundAccent | null => {
  if (!bg) return null
  if (bg.type === 'solid') {
    const rgb = parseHex(bg.color)
    const accent = rgb ? accentFromColor(rgb) : null
    if (!accent) return null
    return buildAccent(accent, shiftHue(accent, 38))
  }
  if (bg.type === 'gradient') {
    const from = parseHex(bg.gradientFrom)
    const to = parseHex(bg.gradientTo)
    const primary = from ? accentFromColor(from) : null
    const secondary = to ? accentFromColor(to) : null
    const accent = primary ?? secondary
    if (!accent) return null
    // Если цветов два — второй берём из градиента, иначе его нет и hue смещаем.
    const accent2 = primary && secondary ? secondary : shiftHue(accent, 32)
    return buildAccent(accent, accent2)
  }
  return null
}
