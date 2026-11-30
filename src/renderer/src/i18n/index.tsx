import { useCallback, useMemo, useSyncExternalStore } from 'react'
import { ru, type TKey } from './ru'
import { en } from './en'
import { zh } from './zh'
import { getAppConfig, patchAppConfig } from '@renderer/utils/ipc'

export type Locale = 'ru' | 'en' | 'zh'

export interface LocaleInfo {
  value: Locale
  /** Подпись на самом языке — её не переводят. */
  label: string
  config: 'ru-RU' | 'en-US' | 'zh-CN'
  htmlLang: string
}

export const LOCALES: LocaleInfo[] = [
  { value: 'ru', label: 'Русский', config: 'ru-RU', htmlLang: 'ru' },
  { value: 'en', label: 'English', config: 'en-US', htmlLang: 'en' },
  { value: 'zh', label: '中文', config: 'zh-CN', htmlLang: 'zh-CN' }
]

const DICTS: Record<Locale, Record<TKey, string>> = { ru, en, zh }
const STORAGE_KEY = 'uw.locale'

function isLocale(value: string | null): value is Locale {
  return value === 'ru' || value === 'en' || value === 'zh'
}

function detectInitial(): Locale {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (isLocale(saved)) return saved
  } catch {
    /* приватный режим */
  }
  const nav = (navigator.language || 'ru').toLowerCase()
  if (nav.startsWith('zh')) return 'zh'
  if (nav.startsWith('en')) return 'en'
  return 'ru'
}

let current: Locale = detectInitial()
const listeners = new Set<() => void>()

function applyDocumentLang(locale: Locale): void {
  const info = LOCALES.find((l) => l.value === locale)
  if (!info) return
  document.documentElement.lang = info.htmlLang
  document.documentElement.dataset.locale = locale
}

applyDocumentLang(current)

function emit(): void {
  listeners.forEach((listener) => listener())
}

function persist(locale: Locale): void {
  const info = LOCALES.find((l) => l.value === locale)
  if (!info) return
  void patchAppConfig({ language: info.config }).catch(() => void 0)
}

export function getLocale(): Locale {
  return current
}

/** BCP-47 тег для toLocaleTimeString/toLocaleDateString. */
export function localeTag(): string {
  return LOCALES.find((l) => l.value === current)?.config ?? 'ru-RU'
}

export function setLocale(locale: Locale, save = true): void {
  if (locale === current) {
    if (save) persist(locale)
    return
  }
  current = locale
  try {
    localStorage.setItem(STORAGE_KEY, locale)
  } catch {
    /* приватный режим */
  }
  applyDocumentLang(locale)
  emit()
  if (save) persist(locale)
}

/** Язык из config.yaml применяется при старте, если в localStorage ничего нет. */
export async function initLocale(): Promise<void> {
  try {
    const cfg = await getAppConfig()
    const info = LOCALES.find((l) => l.config === cfg.language)
    if (!info) return
    let saved: string | null = null
    try {
      saved = localStorage.getItem(STORAGE_KEY)
    } catch {
      saved = null
    }
    // Явный выбор пользователя в приложении важнее значения из конфига.
    if (!saved) setLocale(info.value, false)
  } catch {
    /* конфиг ещё не готов — остаёмся на системном языке */
  }
}

export function translate(locale: Locale, key: TKey, vars?: Record<string, string | number>): string {
  const template = DICTS[locale]?.[key] ?? ru[key] ?? key
  if (!vars) return template
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    Object.prototype.hasOwnProperty.call(vars, name) ? String(vars[name]) : match
  )
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function useLocale(): Locale {
  return useSyncExternalStore(subscribe, getLocale, getLocale)
}

export function useT(): (key: TKey, vars?: Record<string, string | number>) => string {
  const locale = useLocale()
  return useCallback((key: TKey, vars?: Record<string, string | number>) => translate(locale, key, vars), [locale])
}

export function useI18n(): {
  locale: Locale
  t: (key: TKey, vars?: Record<string, string | number>) => string
  setLocale: (locale: Locale) => void
} {
  const locale = useLocale()
  const t = useT()
  return useMemo(() => ({ locale, t, setLocale }), [locale, t])
}

export type { TKey }
