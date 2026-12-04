import { create } from 'zustand'
import { telemetryEvent, telemetrySet, telemetryStatus } from '@renderer/utils/ipc'

/**
 * Первый запуск: один раз показываем, что за события уходят, и просим
 * разрешение. Раньше согласие собиралось галочкой в Аккаунте — это легко
 * пропустить, а нативное окно Windows выглядело как системное требование.
 *
 * Ответ хранится в конфиге (telemetryPromptVersion), поэтому отказ тоже
 * не всплывает при каждом старте; новая версия согласия спросит снова.
 * Отключить статистику можно в любой момент в Аккаунте.
 */
export const TELEMETRY_CONSENT_VERSION = '2026-11-29'
export const PRIVACY_URL = 'https://underworld-nu.vercel.app/privacy.html'

interface PrivacyConsentState {
  open: boolean
  /** Сервер настроен: если нет, согласие сохраняется, но отправлять некуда. */
  available: boolean
  acceptedVersion?: string
}

export const usePrivacyConsentStore = create<PrivacyConsentState>(() => ({
  open: false,
  available: false
}))

let resolvePending: ((allowed: boolean) => void) | null = null
let autoCheck: Promise<void> | null = null

const loadStatus = async (): Promise<TelemetryStatus | null> => {
  try {
    const status = await telemetryStatus()
    usePrivacyConsentStore.setState({
      available: status.available,
      acceptedVersion: status.acceptedVersion
    })
    return status
  } catch {
    // Без статуса экран не показываем: молчаливое согласие недопустимо.
    return null
  }
}

/** Пользователь ещё не отвечал на текущую версию экрана приватности. */
const needsAnswer = (status: TelemetryStatus): boolean =>
  status.consentVersion !== status.acceptedVersion &&
  status.consentVersion !== status.promptVersion

/** Вызывается после заставки: показать экран, только если ответа ещё нет. */
export const maybePromptPrivacyConsent = async (): Promise<void> => {
  if (autoCheck) return autoCheck
  autoCheck = (async () => {
    const status = await loadStatus()
    if (!status || !needsAnswer(status)) return
    if (usePrivacyConsentStore.getState().open) return
    usePrivacyConsentStore.setState({ open: true })
  })()
  try {
    await autoCheck
  } finally {
    autoCheck = null
  }
}

/**
 * Включение из Аккаунта. Если эта версия уже принята — включаем сразу,
 * иначе открываем тот же экран и ждём ответа.
 */
export const requestTelemetryConsent = async (): Promise<boolean> => {
  const status = await loadStatus()
  if (!status) return false
  if (status.acceptedVersion === status.consentVersion) {
    try {
      await telemetrySet(true, status.consentVersion)
      return true
    } catch {
      return false
    }
  }
  usePrivacyConsentStore.setState({ open: true })
  return new Promise<boolean>((resolve) => {
    resolvePending = resolve
  })
}

/** Ответ пользователя: разрешить или отказаться. Отказ тоже запоминается. */
export const answerPrivacyConsent = async (allow: boolean): Promise<void> => {
  const resolve = resolvePending
  resolvePending = null
  try {
    await telemetrySet(allow, TELEMETRY_CONSENT_VERSION)
  } catch (e) {
    resolve?.(false)
    throw e
  }
  usePrivacyConsentStore.setState({
    open: false,
    acceptedVersion: allow ? TELEMETRY_CONSENT_VERSION : undefined
  })
  if (allow) {
    void telemetryEvent('feature.use', { feature: 'telemetry.enable' }).catch(() => void 0)
  }
  resolve?.(allow)
}
