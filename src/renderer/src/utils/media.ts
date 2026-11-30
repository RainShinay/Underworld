/**
 * Абсолютный путь к своему фону → URL для страницы.
 *
 * Файл отдаёт главный процесс по схеме `uw-media:` (см.
 * src/main/core/media-protocol.ts): только так картинка или видео с диска
 * открываются и в собранном приложении, и в dev-режиме на http://localhost.
 */
const VIDEO_PATH = /\.(mp4|m4v|webm|ogv|mov)(?:[?#].*)?$/i

export const isVideoPath = (file: string): boolean => VIDEO_PATH.test(file)

/** Локальный путь (Windows, UNC или POSIX), а не URL. */
export const isLocalPath = (value: string): boolean =>
  /^[a-z]:[\\/]/i.test(value) || value.startsWith('\\\\') || value.startsWith('/')

/** Тип фона: сохранённый в конфиге или вычисленный по расширению. */
export const mediaKindOf = (file: string, kind?: BackgroundMediaKind): BackgroundMediaKind =>
  kind ?? (isVideoPath(file) ? 'video' : 'image')

/** Ссылка для <img>/<video>/CSS: внешние URL не трогаем, пути уходят в uw-media. */
export const mediaUrl = (value?: string): string => {
  if (!value) return ''
  if (/^(uw-media:|data:|https?:|file:|blob:)/i.test(value)) return value
  if (isLocalPath(value)) return `uw-media://local/?path=${encodeURIComponent(value)}`
  return value
}

/** Имя файла без папок — для подписи в настройках. */
export const mediaName = (value: string): string => value.split(/[\\/]/).pop() || value
