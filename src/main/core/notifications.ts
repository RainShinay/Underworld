import { Notification } from 'electron'
import { appLog } from '../utils/app-logger'

export function notify(title: string, body: string): void {
  try {
    if (Notification.isSupported()) {
      const n = new Notification({ title, body })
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
  notifyError(`${service} — ошибка`, error)
}

export function notifyServiceStarted(service: string): void {
  notify(`${service} запущен`, 'Сервис успешно запущен')
}

export function notifyServiceStopped(service: string): void {
  notify(`${service} остановлен`, 'Сервис остановлен')
}