// eslint-disable-next-line @typescript-eslint/no-explicit-any
function isObject(item: any): boolean {
  return item && typeof item === 'object' && !Array.isArray(item)
}

/**
 * Сливает `other` в `target` и возвращает НОВЫЙ объект.
 *
 * Мутировать `target` нельзя: в `getAppConfig` целью слияния выступает
 * `defaultConfig`, и мутация навсегда «заражала» дефолты значениями из
 * сохранённого конфига (например, выключенный след курсора отключал его
 * и для всех, кто не задавал эту настройку явно).
 */
export function deepMerge<T extends object>(target: T, other: Partial<T>): T {
  const result: Record<string, unknown> = { ...(target as Record<string, unknown>) }

  for (const key in other) {
    const value = (other as Record<string, unknown>)[key]
    if (isObject(value)) {
      const base = isObject(result[key]) ? (result[key] as object) : {}
      result[key] = deepMerge(base, value as object)
    } else if (Array.isArray(value)) {
      // Массив копируем, чтобы дефолт и результат не делили одну ссылку.
      result[key] = [...value]
    } else {
      result[key] = value
    }
  }

  return result as T
}