import React, { useEffect, useState } from 'react'
import { getAppConfig, patchAppConfig, getAppVersion, appQuit, appRelaunch } from '@renderer/utils/ipc'
import { toast } from 'sonner'

const SettingsPage: React.FC = () => {
  const [config, setConfig] = useState<AppConfig | null>(null)
  const [version, setVersion] = useState('')

  useEffect(() => {
    getAppConfig().then(setConfig).catch(() => void 0)
    getAppVersion().then(setVersion).catch(() => void 0)
  }, [])

  const handleToggle = async (key: keyof AppConfig, value: boolean): Promise<void> => {
    try {
      await patchAppConfig({ [key]: value } as Partial<AppConfig>)
      setConfig((prev) => prev ? { ...prev, [key]: value } : prev)
    } catch (e) { toast.error(`${e}`) }
  }

  return (
    <div className="p-8 max-w-3xl mx-auto">
      <h1 className="text-xl font-bold mb-1">Настройки</h1>
      <p className="text-neutral-400 text-sm mb-6">Underworld v{version}</p>

      <div className="space-y-4">
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-6">
          <h3 className="text-sm font-semibold mb-4">Общие</h3>
          <div className="space-y-3">
            <label className="flex items-center justify-between">
              <span className="text-sm text-neutral-300">Автопроверка обновлений</span>
              <input
                type="checkbox"
                checked={config?.autoCheckUpdate ?? false}
                onChange={(e) => handleToggle('autoCheckUpdate', e.target.checked)}
                className="w-4 h-4"
              />
            </label>
            <label className="flex items-center justify-between">
              <span className="text-sm text-neutral-300">Автозапуск при входе</span>
              <input
                type="checkbox"
                checked={config?.autoLaunch ?? false}
                onChange={(e) => handleToggle('autoLaunch', e.target.checked)}
                className="w-4 h-4"
              />
            </label>
          </div>
        </div>

        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-6">
          <h3 className="text-sm font-semibold mb-4">Приложение</h3>
          <div className="flex gap-3">
            <button
              onClick={() => appRelaunch()}
              className="px-4 py-2 bg-neutral-700 text-white rounded-lg text-sm hover:bg-neutral-600 cursor-pointer"
            >
              Перезапуск
            </button>
            <button
              onClick={() => appQuit()}
              className="px-4 py-2 bg-red-600 text-white rounded-lg text-sm hover:bg-red-700 cursor-pointer"
            >
              Выход
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

export default SettingsPage