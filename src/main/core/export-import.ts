import { dialog, BrowserWindow } from 'electron'
import { readFile, writeFile } from 'fs/promises'
import { logDir } from '../utils/dirs'
import { getAppConfig } from '../config'
import { buildConfigExport } from './config-export-format'
import { appLog } from '../utils/app-logger'
import { mt } from '../utils/i18n'
import { join } from 'path'
import { readdir } from 'fs/promises'

export async function exportConfig(): Promise<string | null> {
  const win = BrowserWindow.getAllWindows()[0]
  if (!win) return null

  const result = await dialog.showSaveDialog(win, {
    title: mt('dialog.exportConfig'),
    defaultPath: 'underworld-config.json',
    filters: [{ name: 'JSON', extensions: ['json'] }]
  })

  if (result.canceled || !result.filePath) return null

  try {
    const config = await getAppConfig()
    const exportData = buildConfigExport(config)
    await writeFile(result.filePath, JSON.stringify(exportData, null, 2), 'utf-8')
    appLog('info', `Конфигурация экспортирована: ${result.filePath}`)
    return result.filePath
  } catch (e) {
    appLog('error', `Ошибка экспорта конфигурации: ${e}`)
    throw e
  }
}

export async function exportLogs(): Promise<string | null> {
  const win = BrowserWindow.getAllWindows()[0]
  if (!win) return null

  const result = await dialog.showSaveDialog(win, {
    title: mt('dialog.exportLogs'),
    defaultPath: 'underworld-logs.txt',
    filters: [{ name: 'Text', extensions: ['txt'] }]
  })

  if (result.canceled || !result.filePath) return null

  try {
    const dir = logDir()
    const files = await readdir(dir)
    let content = ''
    for (const file of files.sort()) {
      if (file.endsWith('.log')) {
        const data = await readFile(join(dir, file), 'utf-8')
        content += `=== ${file} ===\n${data}\n\n`
      }
    }
    if (!content) content = mt('err.noLogs')
    await writeFile(result.filePath, content, 'utf-8')
    appLog('info', `Логи экспортированы: ${result.filePath}`)
    return result.filePath
  } catch (e) {
    appLog('error', `Ошибка экспорта логов: ${e}`)
    throw e
  }
}