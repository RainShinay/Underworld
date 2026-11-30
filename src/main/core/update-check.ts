import { checkTgwsUpdate } from './tgws-updater'
import { checkZapretUpdate } from './zapret-updater'
import { checkWarpUpdate } from './warp-updater'
import { notify } from './notifications'
import { existsSync, readFileSync, writeFileSync } from 'fs'
import path from 'path'
import { appLog } from '../utils/app-logger'
import { dataDir } from '../utils/dirs'
import { mt } from '../utils/i18n'

/**
 * Фоновая проверка обновлений компонентов при старте (autoCheckUpdate).
 * Использует те же кэши, что и страницы сервисов: повторные запуски в течение
 * 12 часов не ходят в сеть, поэтому старт не замедляется.
 * Уведомляем только об установимых обновлениях — тег, который пользователь
 * скрыл (dismissed), повторно не всплывает.
 */
const NOTIFIED_FILE = 'auto-update-notified.json'

/** Уже показанные уведомления: не повторяем один и тот же тег при каждом запуске. */
function loadNotified(): Set<string> {
  try {
    const file = path.join(dataDir(), NOTIFIED_FILE)
    if (!existsSync(file)) return new Set()
    const parsed = JSON.parse(readFileSync(file, 'utf8')) as unknown
    return Array.isArray(parsed) ? new Set(parsed.filter((v): v is string => typeof v === 'string')) : new Set()
  } catch {
    return new Set()
  }
}

function saveNotified(values: Set<string>): void {
  try {
    writeFileSync(path.join(dataDir(), NOTIFIED_FILE), JSON.stringify([...values]), 'utf8')
  } catch (e) {
    appLog('warn', `[auto-update] не удалось сохранить список уведомлений: ${e}`)
  }
}

export async function autoCheckComponentUpdates(): Promise<void> {
  const checks = [
    checkTgwsUpdate(false).then((info) => ({ name: 'TG WS Proxy', info })),
    checkZapretUpdate(false).then((info) => ({ name: 'Zapret', info })),
    checkWarpUpdate(false).then((info) => ({ name: 'WARP', info }))
  ]
  const results = await Promise.allSettled(checks)
  const available: string[] = []
  for (const result of results) {
    if (result.status !== 'fulfilled') continue
    const { name, info } = result.value
    if (info.hasUpdate && info.latest && info.assetUrl && !info.dismissed) {
      available.push(`${name} ${info.latest}`)
    }
  }
  if (available.length === 0) {
    appLog('info', '[auto-update] проверка завершена: обновлений нет')
    return
  }
  // Один и тот же тег не должен всплывать при каждом запуске: уведомляем
  // только о тех обновлениях, о которых ещё не сообщали.
  const notified = loadNotified()
  const fresh = available.filter((entry) => !notified.has(entry))
  if (fresh.length === 0) {
    appLog('info', `[auto-update] обновления уже показаны: ${available.join(', ')}`)
    return
  }
  notify(mt('notify.updatesTitle'), mt('notify.updatesBody', { list: fresh.join(', ') }))
  for (const entry of fresh) notified.add(entry)
  saveNotified(notified)
  appLog('info', `[auto-update] доступны обновления: ${fresh.join(', ')}`)
}
