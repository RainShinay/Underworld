import { Notification } from 'electron'
import { appLog } from '../utils/app-logger'
import { mt } from '../utils/i18n'
import { buildAccentIcon } from '../utils/accent-icon'
import { getCurrentAccent } from '../utils/current-accent'

export function notify(title: string, body: string, onClick?: () => void): void {
  try {
    if (Notification.isSupported()) {
      // Системный toast использует тот же фирменный контур, что и трей,
      // окрашенный в активный акцент. ОС может заменить иконку на иконку
      // приложения, но в поддерживаемом режиме цвет совпадает с темой.
      const n = new Notification({
        title,
        body,
        icon: buildAccentIcon(getCurrentAccent(), 64)
      })
      if (onClick) n.on('click', onClick)
      n.show()
    }
  } catch {
    // Fallback: just log
  }
  appLog('info', `[notification] ${title}: ${body}`)
}

export function notifyError(title: string, body: string): void {
  notify(`⚠ ${title}`, body)
}

export function notifyServiceError(service: string, error: string): void {
  notifyError(mt('notify.error', { service }), error)
}

export function notifyServiceStarted(service: string): void {
  notify(mt('notify.startedTitle', { service }), mt('notify.startedBody'))
}

export function notifyServiceStopped(service: string): void {
  notify(mt('notify.stoppedTitle', { service }), mt('notify.stoppedBody'))
}