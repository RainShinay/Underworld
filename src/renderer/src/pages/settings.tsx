import React, { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import {
  getAppConfig, patchAppConfig, getAppVersion, appQuit, appRelaunch,
  exportConfig, importConfig, exportLogs, setAutoLaunch
} from '@renderer/utils/ipc'
import { toast } from 'sonner'
import { Download, Upload, FileText, RefreshCw, X, Palette } from 'lucide-react'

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
      if (key === 'autoLaunch') {
        await setAutoLaunch(value)
      }
    } catch (e) { toast.error(`${e}`) }
  }

  const handleExportConfig = async (): Promise<void> => {
    try {
      const path = await exportConfig()
      if (path) toast.success(`Конфигурация сохранена: ${path}`)
    } catch (e) { toast.error(`Ошибка экспорта: ${e}`) }
  }

  const handleImportConfig = async (): Promise<void> => {
    try {
      const ok = await importConfig()
      if (ok) {
        toast.success('Конфигурация импортирована')
        const cfg = await getAppConfig()
        setConfig(cfg)
      }
    } catch (e) { toast.error(`Ошибка импорта: ${e}`) }
  }

  const handleExportLogs = async (): Promise<void> => {
    try {
      const path = await exportLogs()
      if (path) toast.success(`Логи сохранены: ${path}`)
    } catch (e) { toast.error(`Ошибка экспорта логов: ${e}`) }
  }

  const handleBackgroundChange = async (patch: Partial<BackgroundConfig>): Promise<void> => {
    try {
      const currentBg = config?.background ?? { type: 'gradient' as const }
      const newBg = { ...currentBg, ...patch }
      await patchAppConfig({ background: newBg } as Partial<AppConfig>)
      setConfig((prev) => prev ? { ...prev, background: newBg } : prev)
    } catch (e) { toast.error(`${e}`) }
  }

  return (
    <div className="p-8 max-w-3xl mx-auto">
      <motion.h1
        className="text-xl font-bold mb-1"
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
      >
        Настройки
      </motion.h1>
      <motion.p
        className="text-neutral-400 text-sm mb-6"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.1 }}
      >
        Underworld v{version}
      </motion.p>

      <div className="space-y-4">
        <motion.div
          className="glass rounded-xl p-6"
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15 }}
        >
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
              <span className="text-sm text-neutral-300">Автозапуск при входе в систему</span>
              <input
                type="checkbox"
                checked={config?.autoLaunch ?? false}
                onChange={(e) => handleToggle('autoLaunch', e.target.checked)}
                className="w-4 h-4"
              />
            </label>
            <label className="flex items-center justify-between">
              <span className="text-sm text-neutral-300">Скрывать в трей при закрытии</span>
              <input
                type="checkbox"
                checked={!(config?.disableTray ?? false)}
                onChange={(e) => handleToggle('disableTray', !e.target.checked)}
                className="w-4 h-4"
              />
            </label>
          </div>
        </motion.div>

        <motion.div
          className="glass rounded-xl p-6"
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
        >
          <div className="flex items-center gap-2 mb-4">
            <Palette size={14} className="text-neutral-400" />
            <h3 className="text-sm font-semibold">Фон</h3>
          </div>
          <div className="space-y-4">
            <div>
              <label className="text-sm text-neutral-300 mb-2 block">Тип фона</label>
              <select
                value={config?.background?.type ?? 'gradient'}
                onChange={(e) => handleBackgroundChange({ type: e.target.value as BackgroundConfig['type'] })}
                className="w-full bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-neutral-500"
              >
                <option value="solid">Сплошной цвет</option>
                <option value="gradient">Градиент</option>
                <option value="image">Изображение / GIF</option>
              </select>
            </div>

            {config?.background?.type === 'image' && (
              <div>
                <label className="text-sm text-neutral-300 mb-2 block">URL изображения</label>
                <input
                  type="text"
                  value={config?.background?.imageUrl ?? ''}
                  onChange={(e) => handleBackgroundChange({ imageUrl: e.target.value })}
                  placeholder="https://example.com/bg.jpg или путь к файлу"
                  className="w-full bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-neutral-500 font-mono"
                />
              </div>
            )}

            {config?.background?.type === 'gradient' && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-sm text-neutral-300 mb-1 block">Цвет 1</label>
                  <input
                    type="color"
                    value={config?.background?.gradientFrom ?? '#0a0a0a'}
                    onChange={(e) => handleBackgroundChange({ gradientFrom: e.target.value })}
                    className="w-full h-8 rounded cursor-pointer bg-transparent"
                  />
                </div>
                <div>
                  <label className="text-sm text-neutral-300 mb-1 block">Цвет 2</label>
                  <input
                    type="color"
                    value={config?.background?.gradientTo ?? '#1a1a2e'}
                    onChange={(e) => handleBackgroundChange({ gradientTo: e.target.value })}
                    className="w-full h-8 rounded cursor-pointer bg-transparent"
                  />
                </div>
              </div>
            )}

            {config?.background?.type === 'solid' && (
              <div>
                <label className="text-sm text-neutral-300 mb-1 block">Цвет</label>
                <input
                  type="color"
                  value={config?.background?.color ?? '#0a0a0a'}
                  onChange={(e) => handleBackgroundChange({ color: e.target.value })}
                  className="w-full h-8 rounded cursor-pointer bg-transparent"
                />
              </div>
            )}

            <div>
              <label className="text-sm text-neutral-300 mb-1 block">
                Прозрачность фона: {Math.round((config?.background?.opacity ?? 1) * 100)}%
              </label>
              <input
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={config?.background?.opacity ?? 1}
                onChange={(e) => handleBackgroundChange({ opacity: parseFloat(e.target.value) })}
                className="w-full accent-white"
              />
            </div>

            <label className="flex items-center justify-between">
              <span className="text-sm text-neutral-300">Glassmorphism-эффект</span>
              <input
                type="checkbox"
                checked={config?.background?.glassmorphism ?? true}
                onChange={(e) => handleBackgroundChange({ glassmorphism: e.target.checked })}
                className="w-4 h-4"
              />
            </label>
          </div>
        </motion.div>

        <motion.div
          className="glass rounded-xl p-6"
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.25 }}
        >
          <h3 className="text-sm font-semibold mb-4">Данные</h3>
          <div className="flex flex-wrap gap-3">
            <button
              onClick={handleExportConfig}
              className="px-4 py-2 bg-neutral-700 text-white rounded-lg text-sm hover:bg-neutral-600 cursor-pointer transition-all duration-200 flex items-center gap-2"
            >
              <Download size={14} />
              Экспорт конфига
            </button>
            <button
              onClick={handleImportConfig}
              className="px-4 py-2 bg-neutral-700 text-white rounded-lg text-sm hover:bg-neutral-600 cursor-pointer transition-all duration-200 flex items-center gap-2"
            >
              <Upload size={14} />
              Импорт конфига
            </button>
            <button
              onClick={handleExportLogs}
              className="px-4 py-2 bg-neutral-700 text-white rounded-lg text-sm hover:bg-neutral-600 cursor-pointer transition-all duration-200 flex items-center gap-2"
            >
              <FileText size={14} />
              Экспорт логов
            </button>
          </div>
        </motion.div>

        <motion.div
          className="glass rounded-xl p-6"
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.35 }}
        >
          <h3 className="text-sm font-semibold mb-4">Приложение</h3>
          <div className="flex gap-3">
            <button
              onClick={() => appRelaunch()}
              className="px-4 py-2 bg-neutral-700 text-white rounded-lg text-sm hover:bg-neutral-600 cursor-pointer transition-all duration-200 flex items-center gap-2"
            >
              <RefreshCw size={14} />
              Перезапуск
            </button>
            <button
              onClick={() => appQuit()}
              className="px-4 py-2 bg-red-600 text-white rounded-lg text-sm hover:bg-red-700 cursor-pointer transition-all duration-200 flex items-center gap-2"
            >
              <X size={14} />
              Выход
            </button>
          </div>
        </motion.div>
      </div>
    </div>
  )
}

export default SettingsPage