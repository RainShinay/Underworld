import { app } from 'electron'
import { appLog } from '../utils/app-logger'

export function setAutoLaunch(enabled: boolean): void {
  try {
    app.setLoginItemSettings({
      openAtLogin: enabled,
      openAsHidden: true,
      path: process.execPath,
      args: []
    })
    appLog('info', `Автозапуск ${enabled ? 'включён' : 'выключен'}`)
  } catch (e) {
    appLog('error', `Ошибка настройки автозапуска: ${e}`)
  }
}

export function getAutoLaunchEnabled(): boolean {
  try {
    return app.getLoginItemSettings().openAtLogin
  } catch {
    return false
  }
}