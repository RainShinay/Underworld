import { useEffect, useRef } from 'react'
import { useT } from '@renderer/i18n'
import { toast } from 'sonner'
import { useTgwsStore } from '@renderer/store/tgws-store'
import { useZapretStore } from '@renderer/store/zapret-store'
import { useWarpStore } from '@renderer/store/warp-store'

/**
 * Уведомления о смене состояния сервисов.
 *
 * Раньше запуск и остановка проходили молча: пользователь видел только
 * изменившийся цвет карточки. Здесь переходы running/stopped/error
 * превращаются в тосты, а первые 1.5 с после старта игнорируются —
 * статусы в этот момент просто доезжают из главного процесса.
 */
const ServiceToasts: React.FC = () => {
  const tgws = useTgwsStore((s) => s.status)
  const zapret = useZapretStore((s) => s.status)
  const warp = useWarpStore((s) => s.status)
  const t = useT()
  const armed = useRef(false)
  const prev = useRef<Record<string, string> | null>(null)

  useEffect(() => {
    const id = window.setTimeout(() => { armed.current = true }, 1500)
    return () => window.clearTimeout(id)
  }, [])

  useEffect(() => {
    const current: Record<string, { name: string; state: string; error?: string }> = {
      tgws: { name: 'TG WS', state: tgws.state, error: tgws.lastError },
      zapret: { name: 'Zapret', state: zapret.state, error: zapret.lastError },
      warp: { name: 'WARP', state: warp.state, error: warp.lastError }
    }
    const snapshot = Object.fromEntries(Object.entries(current).map(([k, v]) => [k, v.state]))
    if (prev.current === null || !armed.current) {
      prev.current = snapshot
      return
    }
    for (const [key, svc] of Object.entries(current)) {
      const before = prev.current[key]
      if (before === svc.state) continue
      if (svc.state === 'running') toast.success(t('toast.serviceStarted', { name: svc.name }))
      else if (svc.state === 'stopped' && before !== 'stopped') toast(t('toast.serviceStopped', { name: svc.name }))
      else if (svc.state === 'error') {
        toast.error(t('toast.serviceError', { name: svc.name }), { description: svc.error ?? undefined })
      }
    }
    prev.current = snapshot
  }, [tgws, zapret, warp, t])

  return null
}

export default ServiceToasts
