import type { TKey } from '@renderer/i18n'

/**
 * Короткий вид ошибки для баннера: «spawn C:\\...\\winws.exe EACCES» →
 * «spawn winws.exe EACCES». Полный текст остаётся в system.log.
 */
export function shortenServiceError(message: string): string {
  return message.replace(/(spawn\s+)(?:[A-Za-z]:\\|\\\\)[^\r\n]*?([^\\/\s]+\.exe)/, '$1$2')
}

/**
 * Человеческая подсказка к типовым ошибкам запуска сервисов.
 * Возвращает ключ перевода, чтобы страницы не дублировали регулярки.
 */

export function serviceErrorHint(message?: string | null): TKey | null {
  if (!message) return null
  if (/EACCES|EPERM|access is denied|access denied|отказано в доступе|权限/i.test(message)) {
    return 'service.adminRequired'
  }
  if (/ENOENT|not found|no such file|не найден|找不到/i.test(message)) {
    return 'service.binaryMissing'
  }
  if (/EADDRINUSE|address already in use|порт.*занят|端口.*占用/i.test(message)) {
    return 'service.portBusy'
  }
  return null
}
