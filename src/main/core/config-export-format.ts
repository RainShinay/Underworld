/**
 * Экспорт обычного конфига — это настройки, а не хранилище секретов.
 * Полный перенос ключей и паролей выполняет шифрованный бэкап профилей:
 * он создаётся с паролем и не предназначен для публикации.
 */
export const CONFIG_EXPORT_VERSION = 1

export const CONFIG_EXPORT_REDACTED_FIELDS = [
  'license',
  'licenseDeviceId',
  'tgws.secret',
  'warp.key'
] as const

export interface ConfigExportEnvelope {
  exportedAt: string
  version: number
  redactedFields: string[]
  config: Record<string, unknown>
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function copyWithout(value: unknown, key: string): Record<string, unknown> | undefined {
  if (!isRecord(value)) return undefined
  const copy = { ...value }
  delete copy[key]
  return copy
}

/**
 * Возвращает JSON-совместимый объект без лицензии, ключа WARP и секрета
 * Telegram WS. Исходный config не мутируется. Поля удаляются, а не
 * заменяются пустыми строками: импорт пропускает отсутствующие ключи и
 * поэтому не затрёт локальный секрет при переносе обычных настроек.
 */
export function buildConfigExport(config: AppConfig, exportedAt = new Date().toISOString()): ConfigExportEnvelope {
  const safe: Record<string, unknown> = { ...config }
  delete safe.license
  delete safe.licenseDeviceId

  const tgws = copyWithout(safe.tgws, 'secret')
  if (tgws) safe.tgws = tgws
  const warp = copyWithout(safe.warp, 'key')
  if (warp) safe.warp = warp

  return {
    exportedAt,
    version: CONFIG_EXPORT_VERSION,
    redactedFields: [...CONFIG_EXPORT_REDACTED_FIELDS],
    config: safe
  }
}
