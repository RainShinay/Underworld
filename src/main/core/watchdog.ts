import { getTgwsStatus, startTgws } from './tgws'
import { getZapretStatus, startZapret } from './zapret'
import { getWarpStatus, startWarp } from './warp'
import { appLog } from '../utils/app-logger'
import { getAppConfig } from '../config'

let watchdogInterval: ReturnType<typeof setInterval> | null = null
let restarting = false

async function checkAndRestart(): Promise<void> {
  if (restarting) return

  const cfg = await getAppConfig()
  const checks: { name: string; status: CoreStatus; enabled: boolean; start: () => Promise<void> }[] = [
    { name: 'TG WS Proxy', status: getTgwsStatus(), enabled: cfg.tgws?.enabled ?? false, start: startTgws },
    { name: 'Zapret', status: getZapretStatus(), enabled: cfg.zapret?.enabled ?? false, start: startZapret },
    { name: 'WARP', status: getWarpStatus(), enabled: cfg.warp?.enabled ?? false, start: startWarp }
  ]

  for (const svc of checks) {
    if (svc.enabled && svc.status.state === 'error') {
      restarting = true
      appLog('warn', `[watchdog] ${svc.name} в состоянии ошибки, попытка перезапуска…`)
      try {
        await svc.start()
        appLog('info', `[watchdog] ${svc.name} перезапущен успешно`)
      } catch (e) {
        appLog('error', `[watchdog] Не удалось перезапустить ${svc.name}: ${e}`)
      }
      restarting = false
      // Wait before checking next to avoid race conditions
      await new Promise((r) => setTimeout(r, 2000))
    }
  }
}

export function startWatchdog(): void {
  if (watchdogInterval) return
  // Check every 30 seconds
  watchdogInterval = setInterval(() => {
    checkAndRestart().catch((e) => {
      appLog('error', `[watchdog] Ошибка проверки: ${e}`)
    })
  }, 30000)
  appLog('info', 'Watchdog запущен (интервал 30с)')
}

export function stopWatchdog(): void {
  if (watchdogInterval) {
    clearInterval(watchdogInterval)
    watchdogInterval = null
    appLog('info', 'Watchdog остановлен')
  }
}