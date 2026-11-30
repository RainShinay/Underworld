import { BrowserWindow, dialog } from 'electron'
import { basename } from 'node:path'
import { statSync } from 'node:fs'
import {
  BACKGROUND_EXTENSIONS,
  IMAGE_EXTENSIONS,
  VIDEO_EXTENSIONS,
  allowMediaPath,
  mediaKindForPath
} from './media-protocol'
import { mt } from '../utils/i18n'

export interface PickedBackgroundFile {
  /** Абсолютный путь к выбранному файлу. */
  path: string
  kind: 'image' | 'video'
  name: string
  size: number
}

/**
 * Проводник для фона. Путь руками не вводится: пользователь выбирает файл
 * (картинку, GIF или видео), а приложение получает уже готовый абсолютный путь.
 */
export async function pickBackgroundFile(): Promise<PickedBackgroundFile | null> {
  const win = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0]
  const options: Electron.OpenDialogOptions = {
    title: mt('dialog.pickBackground'),
    buttonLabel: mt('dialog.pickBackgroundButton'),
    properties: ['openFile'],
    filters: [
      { name: mt('dialog.mediaFiles'), extensions: BACKGROUND_EXTENSIONS },
      { name: mt('dialog.mediaImages'), extensions: IMAGE_EXTENSIONS },
      { name: mt('dialog.mediaVideos'), extensions: VIDEO_EXTENSIONS },
      { name: mt('dialog.allFiles'), extensions: ['*'] }
    ]
  }

  const result = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options)
  if (result.canceled || !result.filePaths.length) return null

  const file = result.filePaths[0]
  const kind = mediaKindForPath(file)
  if (!kind) throw new Error(mt('dialog.mediaUnsupported'))

  const info = statSync(file)
  if (!info.isFile()) throw new Error(mt('dialog.mediaUnsupported'))
  // Файл сразу попадает в белый список протокола: превью показывается до того,
  // как конфиг успеет записаться на диск.
  allowMediaPath(file)

  return { path: file, kind, name: basename(file), size: info.size }
}
