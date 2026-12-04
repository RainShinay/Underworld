import { readFile, writeFile, rename, copyFile, unlink } from 'fs/promises'
import { BrowserWindow } from 'electron'
import { appConfigPath } from '../utils/dirs'
import { parseYaml, stringifyYaml } from '../utils/yaml'
import { deepMerge } from '../utils/merge'
import { defaultConfig, CONFIG_VERSION } from '../utils/template'
import { randomBytes } from 'crypto'
import { readFileSync, existsSync } from 'fs'
import { isThemePreset } from '../../shared/theme-presets'
import { refreshMediaAllowlist } from '../core/media-protocol'
import { DEFAULT_API_URL } from '../core/api-config'

let appConfig: AppConfig | undefined
let writePromise: Promise<void> = Promise.resolve()

function isValidConfig(c: unknown): c is AppConfig {
  return !!c && typeof c === 'object' && 'appTheme' in (c as object)
}

async function safeWriteConfig(content: string): Promise<void> {
  const configPath = appConfigPath()
  const tmpPath = `${configPath}.tmp`
  const backupPath = `${configPath}.backup`
  try {
    await writeFile(tmpPath, content, 'utf-8')
    if (existsSync(configPath)) {
      await copyFile(configPath, backupPath)
    }
    if (existsSync(tmpPath)) {
      await rename(tmpPath, configPath)
    }
  } catch (e) {
    if (existsSync(tmpPath)) {
      try { await unlink(tmpPath) } catch { /* noop */ }
    }
    throw e
  }
}

export async function getAppConfig(force = false): Promise<AppConfig> {
  if (force || !appConfig) {
    try {
      const data = await readFile(appConfigPath(), 'utf-8')
      const parsed = parseYaml<AppConfig>(data)
      if (!parsed || !isValidConfig(parsed)) {
        const backup = await readFile(`${appConfigPath()}.backup`, 'utf-8')
        appConfig = parseYaml<AppConfig>(backup)
      } else {
        appConfig = parsed
      }
    } catch {
      appConfig = defaultConfig
    }
  }
  if (!appConfig || typeof appConfig !== 'object') appConfig = defaultConfig

  const persistedVersion: number = typeof appConfig.configVersion === 'number'
    ? appConfig.configVersion
    : 0

  const persistedBuildId = typeof appConfig.lastBuildId === 'string'
    ? appConfig.lastBuildId
    : ''

  appConfig = deepMerge(defaultConfig, appConfig) as AppConfig

  // Старые сборки писали в конфиг нерабочий api.underworld.com. Это не выбор
  // пользователя, а устаревший дефолт: возвращаем актуальный адрес API.
  try {
    const legacyApi = new URL(String(appConfig.cloudApiUrl || '').trim()).hostname
    if (legacyApi === 'api.underworld.com') {
      appConfig = { ...appConfig, cloudApiUrl: DEFAULT_API_URL }
      await safeWriteConfig(stringifyYaml(appConfig))
    }
  } catch { /* пустой или уже корректный адрес */ }

  if ((appConfig.appTheme as string) !== 'light' && (appConfig.appTheme as string) !== 'dark') {
    appConfig = { ...appConfig, appTheme: 'dark' }
  }

  if (!isThemePreset(appConfig.themePreset)) {
    appConfig = { ...appConfig, themePreset: 'graphite' }
  }

  if (appConfig.motionLevel !== 'full' && appConfig.motionLevel !== 'reduced') {
    appConfig = { ...appConfig, motionLevel: 'full' }
  }

  if (typeof appConfig.motionOverride !== 'boolean') {
    appConfig = { ...appConfig, motionOverride: false }
  }

  // Per-build reset
  if (persistedBuildId !== __BUILD_ID__) {
    appConfig = {
      ...appConfig,
      lastBuildId: __BUILD_ID__,
      autoLaunch: false,
      silentStart: false,
      disableTray: false,
      tgws: {
        ...(appConfig.tgws ?? defaultConfig.tgws!),
        enabled: false,
        autoStart: false,
        secret: randomBytes(16).toString('hex')
      },
      zapret: {
        ...(appConfig.zapret ?? defaultConfig.zapret!),
        enabled: false,
        autoStart: false,
        activeStrategy: undefined
      },
      warp: {
        ...(appConfig.warp ?? defaultConfig.warp!),
        enabled: false,
        autoStart: false
      },
      hosts: {
        ...(appConfig.hosts ?? defaultConfig.hosts!),
        enabled: false
      }
    }
    try {
      await safeWriteConfig(stringifyYaml(appConfig))
    } catch { /* noop */ }
  }

  // Config version migration
  if (persistedVersion < CONFIG_VERSION) {
    appConfig = {
      ...appConfig,
      configVersion: CONFIG_VERSION,
      background: {
        ...(appConfig.background ?? defaultConfig.background!),
        type: 'animated'
      },
      autoLaunch: false,
      silentStart: false,
      disableTray: false,
      tgws: {
        ...(appConfig.tgws ?? defaultConfig.tgws!),
        enabled: false,
        autoStart: false,
        secret: randomBytes(16).toString('hex')
      },
      zapret: {
        ...(appConfig.zapret ?? defaultConfig.zapret!),
        enabled: false,
        autoStart: false,
        activeStrategy: undefined
      },
      warp: {
        ...(appConfig.warp ?? defaultConfig.warp!),
        enabled: false,
        autoStart: false
      },
      hosts: {
        ...(appConfig.hosts ?? defaultConfig.hosts!),
        enabled: false
      }
    }
    try {
      await safeWriteConfig(stringifyYaml(appConfig))
    } catch { /* noop */ }
  }

  return appConfig
}

export async function patchAppConfig(patch: Partial<AppConfig>): Promise<void> {
  const previous = writePromise
  writePromise = (async () => {
    await previous
    appConfig = deepMerge(appConfig ?? defaultConfig, patch)
    // Свой файл важнее старого imageUrl: не держим в конфиге оба пути.
    // Если файл убрали, пустые ключи тоже не храним — иначе в YAML остаются null.
    if (appConfig.background) {
      if (appConfig.background.mediaPath) {
        delete appConfig.background.imageUrl
      } else {
        delete appConfig.background.mediaPath
        delete appConfig.background.mediaKind
      }
    }
    // Свои обои отдаются по схеме uw-media только из белого списка: после
    // каждого изменения конфига список пересобирается, старые пути отпадают.
    refreshMediaAllowlist(appConfig.background)
    await safeWriteConfig(stringifyYaml(appConfig))
    for (const w of BrowserWindow.getAllWindows()) {
      if (!w.isDestroyed()) {
        w.webContents.send('config:updated', appConfig)
      }
    }
  })()
  await writePromise
}

/**
 * Заменяет конфиг целиком, а не сливает его с текущим. Нужно для точек
 * восстановления: при слиянии удалённые в снимке ключи остались бы снаружи.
 *
 * Версия конфига и build id всегда берутся текущие — иначе следующий запуск
 * принял бы восстановленный старый снимок за миграцию и сбросил сервисы.
 */
export async function replaceAppConfig(next: AppConfig): Promise<void> {
  const previous = writePromise
  writePromise = (async () => {
    await previous
    let merged = deepMerge(defaultConfig, next) as AppConfig
    merged = { ...merged, configVersion: CONFIG_VERSION, lastBuildId: __BUILD_ID__ }
    if ((merged.appTheme as string) !== 'light' && (merged.appTheme as string) !== 'dark') {
      merged = { ...merged, appTheme: 'dark' }
    }
    if (!isThemePreset(merged.themePreset)) {
      merged = { ...merged, themePreset: 'graphite' }
    }
    if (merged.motionLevel !== 'full' && merged.motionLevel !== 'reduced') {
      merged = { ...merged, motionLevel: 'full' }
    }
    if (typeof merged.motionOverride !== 'boolean') {
      merged = { ...merged, motionOverride: false }
    }
    if (merged.background) {
      if (merged.background.mediaPath) {
        delete merged.background.imageUrl
      } else {
        delete merged.background.mediaPath
        delete merged.background.mediaKind
      }
    }
    appConfig = merged
    refreshMediaAllowlist(appConfig.background)
    await safeWriteConfig(stringifyYaml(appConfig))
    for (const w of BrowserWindow.getAllWindows()) {
      if (!w.isDestroyed()) {
        w.webContents.send('config:updated', appConfig)
      }
    }
  })()
  await writePromise
}

export function getAppConfigSync(): AppConfig {
  try {
    const raw = readFileSync(appConfigPath(), 'utf-8')
    const data = parseYaml<AppConfig>(raw)
    if (data && typeof data === 'object') return deepMerge(defaultConfig, data) as AppConfig
    return defaultConfig
  } catch {
    return defaultConfig
  }
}