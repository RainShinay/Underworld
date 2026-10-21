interface IpcResult<T> {
  ok: boolean
  value?: T
  message?: string
}

async function invoke<T>(channel: string, ...args: unknown[]): Promise<T> {
  const res = (await window.electron.ipcRenderer.invoke(channel, ...args)) as IpcResult<T>
  if (!res || !res.ok) {
    throw new Error(res?.message ?? `IPC ${channel} failed`)
  }
  return res.value as T
}

// ---- App config
export const getAppConfig = (): Promise<AppConfig> => invoke('app:getConfig')
export const patchAppConfig = (patch: Partial<AppConfig>): Promise<void> =>
  invoke('app:patchConfig', patch)
export const getAppVersion = (): Promise<string> => invoke('app:version')

// ---- TG WS Proxy
export const tgwsStatus = (): Promise<CoreStatus> => invoke('tgws:status')
export const tgwsStart = (): Promise<void> => invoke('tgws:start')
export const tgwsStop = (): Promise<void> => invoke('tgws:stop')
export const tgwsRestart = (): Promise<void> => invoke('tgws:restart')
export const tgwsGetLink = (): Promise<string> => invoke('tgws:getLink')
export const tgwsCheckUpdate = (force = false): Promise<TgwsUpdateInfo> =>
  invoke('tgws:checkUpdate', force)
export const tgwsInstallUpdate = (url: string, expectedVersion?: string): Promise<{ installedVersion?: string; sizeBytes: number }> =>
  invoke('tgws:installUpdate', url, expectedVersion)
export const tgwsDismissUpdate = (tag: string): Promise<void> =>
  invoke('tgws:dismissUpdate', tag)

// ---- Zapret
export const zapretStatus = (): Promise<CoreStatus> => invoke('zapret:status')
export const zapretListStrategies = (): Promise<{ file: string; title: string; description: string }[]> =>
  invoke('zapret:listStrategies')
export const zapretStart = (): Promise<void> => invoke('zapret:start')
export const zapretStop = (): Promise<void> => invoke('zapret:stop')
export const zapretRestart = (): Promise<void> => invoke('zapret:restart')
export const zapretCheckUpdate = (force = false): Promise<ZapretUpdateInfo> =>
  invoke('zapret:checkUpdate', force)
export const zapretInstallUpdate = (url: string, expectedVersion?: string): Promise<{ strategies: number; installedVersion?: string }> =>
  invoke('zapret:installUpdate', url, expectedVersion)
export const zapretDismissUpdate = (tag: string): Promise<void> =>
  invoke('zapret:dismissUpdate', tag)

// ---- WARP
export const warpStatus = (): Promise<CoreStatus> => invoke('warp:status')
export const warpStart = (): Promise<void> => invoke('warp:start')
export const warpStop = (): Promise<void> => invoke('warp:stop')
export const warpRestart = (): Promise<void> => invoke('warp:restart')
export const warpScan = (): Promise<string[]> => invoke('warp:scan')
export const warpCheckUpdate = (force = false): Promise<WarpUpdateInfo> =>
  invoke('warp:checkUpdate', force)
export const warpInstallUpdate = (url: string, expectedVersion?: string): Promise<{ installedVersion?: string; sizeBytes: number }> =>
  invoke('warp:installUpdate', url, expectedVersion)
export const warpDismissUpdate = (tag: string): Promise<void> =>
  invoke('warp:dismissUpdate', tag)

// ---- Hosts
export const hostsStatus = (): Promise<{ active: boolean; entries: string[]; backupExists: boolean }> =>
  invoke('hosts:status')
export const hostsApply = (entries: string[]): Promise<void> => invoke('hosts:apply', entries)
export const hostsRemove = (): Promise<void> => invoke('hosts:remove')
export const hostsRestore = (): Promise<void> => invoke('hosts:restore')
export const hostsGenerate = (domains: string[], ip?: string): Promise<string[]> =>
  invoke('hosts:generate', domains, ip)

// ---- App control
export const appQuit = (): Promise<void> => invoke('app:quit')
export const appRelaunch = (): Promise<void> => invoke('app:relaunch')

// ---- Update info types
export interface TgwsUpdateInfo {
  installed?: string
  latest?: string
  hasUpdate: boolean
  assetName?: string
  assetUrl?: string
  assetSize?: number
  releaseUrl?: string
  publishedAt?: string
  dismissed?: boolean
}
export interface ZapretUpdateInfo {
  installed?: string
  latest?: string
  hasUpdate: boolean
  assetName?: string
  assetUrl?: string
  assetSize?: number
  releaseUrl?: string
  publishedAt?: string
  dismissed?: boolean
}
export interface WarpUpdateInfo {
  installed?: string
  latest?: string
  hasUpdate: boolean
  assetName?: string
  assetUrl?: string
  assetSize?: number
  releaseUrl?: string
  publishedAt?: string
  dismissed?: boolean
}