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

// ---- Автообновление приложения
export type AppUpdateStatus =
  | 'unsupported'
  | 'idle'
  | 'checking'
  | 'available'
  | 'downloading'
  | 'downloaded'
  | 'installing'
  | 'error'

export interface AppUpdateState {
  status: AppUpdateStatus
  currentVersion: string
  latestVersion?: string
  releaseName?: string
  releaseNotes?: string
  releaseDate?: string
  percent?: number
  bytesPerSecond?: number
  transferred?: number
  total?: number
  message?: string
  manual: boolean
  upToDate: boolean
  lastCheckedAt?: string
}

export const appUpdateState = (): Promise<AppUpdateState> => invoke('appUpdate:getState')
export const appUpdateCheck = (manual = true): Promise<AppUpdateState> => invoke('appUpdate:check', manual)
export const appUpdateInstall = (): Promise<void> => invoke('appUpdate:install')

/** Подписка на прогресс скачивания. Возвращает функцию отписки. */
export const onAppUpdateState = (callback: (state: AppUpdateState) => void): (() => void) => {
  const listener = (_event: unknown, state: AppUpdateState): void => callback(state)
  window.electron.ipcRenderer.on('app-update:state', listener)
  return () => window.electron.ipcRenderer.removeListener('app-update:state', listener)
}
/** Масштаб интерфейса окна (0.8–1.4). Возвращает применённое значение. */
export const setUiZoom = (scale: number): Promise<number> => invoke('app:setZoom', scale)

export interface PickedBackgroundFile {
  path: string
  kind: BackgroundMediaKind
  name: string
  size: number
}

/** Проводник для своих обоев: картинка, GIF или видео. null — отменили выбор. */
export const pickBackgroundFile = (): Promise<PickedBackgroundFile | null> => invoke('background:pickFile')

export interface BinaryStatus {
  name: string
  path: string
  installed: boolean
}

/** Наличие бинарников сервисов — проверяется без сети и без запуска. */
export const binariesStatus = (): Promise<BinaryStatus[]> => invoke('app:binaries')

// ---- TG WS Proxy
export const tgwsStatus = (): Promise<CoreStatus> => invoke('tgws:status')
export const tgwsStart = (): Promise<void> => invoke('tgws:start')
export const tgwsStop = (): Promise<void> => invoke('tgws:stop')
export const tgwsRestart = (): Promise<void> => invoke('tgws:restart')
export const tgwsGetLink = (): Promise<string> => invoke('tgws:getLink')
export const tgwsProbePort = (): Promise<{ ok: boolean; host: string; port: number }> =>
  invoke('tgws:probePort')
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
export const zapretInstallFromFile = (): Promise<{ strategies: number; installedVersion?: string } | null> =>
  invoke('zapret:installFromFile')
export const zapretDismissUpdate = (tag: string): Promise<void> =>
  invoke('zapret:dismissUpdate', tag)

// ---- WARP
export const warpStatus = (): Promise<CoreStatus> => invoke('warp:status')
export const warpStart = (): Promise<void> => invoke('warp:start')
export const warpStop = (): Promise<void> => invoke('warp:stop')
export const warpRestart = (): Promise<void> => invoke('warp:restart')
export const warpScan = (): Promise<string[]> => invoke('warp:scan')
/** Проверка реального выхода: IP, colo и признак WARP через SOCKS5. */
export const warpTest = (): Promise<WarpTestResult> => invoke('warp:test')
/** Pro: подобрать самый быстрый endpoint. Право проверяется в main. */
export const warpAutoEndpoint = (): Promise<string> => invoke('warp:autoEndpoint')
export const licenseStatus = (): Promise<LicenseStatus> => invoke('license:status')
export const licenseActivate = (key: string): Promise<LicenseStatus> => invoke('license:activate', key)
export const licenseDeactivate = (): Promise<LicenseStatus> => invoke('license:deactivate')

// ---- Underworld Cloud (аккаунты) --------------------------------------------
export const gamesCatalog = (): Promise<CloudGameCatalog> => invoke('games:catalog')
export const gamesPing = (gameId: string): Promise<CloudGamePing> => invoke('games:ping', gameId)
export const gamesPingLocal = (host: string, port: number): Promise<LocalGamePing> =>
  invoke('games:pingLocal', host, port)

export const cloudStatus = (force = false): Promise<CloudStatus> => invoke('cloud:status', force)
export const cloudRegister = (input: { email: string; password: string; name?: string; acceptTerms: boolean }): Promise<CloudStatus> =>
  invoke('cloud:register', input)
export const cloudLogin = (input: { email: string; password: string }): Promise<CloudStatus> =>
  invoke('cloud:login', input)
export const cloudLogout = (): Promise<CloudStatus> => invoke('cloud:logout')
export const cloudUpdateProfile = (name: string): Promise<CloudStatus> => invoke('cloud:updateProfile', name)
export const cloudDelete = (password: string): Promise<CloudStatus> => invoke('cloud:delete', password)
export const cloudSetEndpoint = (endpoint: string): Promise<CloudStatus> => invoke('cloud:setEndpoint', endpoint)
export const cloudChangePassword = (currentPassword: string, newPassword: string): Promise<void> =>
  invoke('cloud:changePassword', currentPassword, newPassword)
export const cloudOverview = (): Promise<CloudAccountOverview> => invoke('cloud:overview')
export const cloudDiagnostics = (): Promise<CloudDiagnosticsHistory> => invoke('cloud:diagnostics')
export const cloudDiagnosticsUpload = (consent: boolean): Promise<CloudDiagnosticsUploadResult> =>
  invoke('cloud:diagnosticsUpload', consent)
export const cloudProfileBackups = (): Promise<CloudProfileBackupHistory> => invoke('cloud:profileBackups')
export const cloudProfileBackupsUpload = (consent: boolean, password: string): Promise<CloudProfileBackupUploadResult> =>
  invoke('cloud:profileBackupsUpload', consent, password)
export const cloudProfileBackupsDownload = (id: string): Promise<{ path: string; bytes: number } | null> =>
  invoke('cloud:profileBackupsDownload', id)
export const cloudProfileBackupsInspect = (id: string, password: string): Promise<ProfileBackupPreview> =>
  invoke('cloud:profileBackupsInspect', id, password)
export const cloudProfileBackupsDelete = (id: string): Promise<number> => invoke('cloud:profileBackupsDelete', id)
export const cloudProfileBackupsClear = (): Promise<number> => invoke('cloud:profileBackupsClear')
export const cloudDiagnosticsDelete = (id: string): Promise<number> => invoke('cloud:diagnosticsDelete', id)
export const cloudDiagnosticsClear = (): Promise<number> => invoke('cloud:diagnosticsClear')
export const cloudSessions = (): Promise<CloudSession[]> => invoke('cloud:sessions')
export const cloudRevokeSession = (id: string): Promise<void> => invoke('cloud:revokeSession', id)
export const cloudRevokeOtherSessions = (): Promise<number> => invoke('cloud:revokeOtherSessions')
export const cloudLicenses = (): Promise<CloudLicense[]> => invoke('cloud:licenses')
export const cloudClaimLicense = (key: string): Promise<CloudLicense> => invoke('cloud:claimLicense', key)
export const cloudUpdateDevice = (
  licenseId: string,
  deviceId: number,
  action: 'release' | 'block' | 'unblock'
): Promise<CloudLicense> => invoke('cloud:updateDevice', licenseId, deviceId, action)

// ---- Анонимная статистика ---------------------------------------------------
export const telemetryStatus = (): Promise<TelemetryStatus> => invoke('telemetry:status')
export const telemetrySet = (enabled: boolean, version?: string): Promise<TelemetryStatus> =>
  invoke('telemetry:set', enabled, version)
export const telemetryEvent = (name: string, props?: Record<string, unknown>): Promise<void> =>
  invoke('telemetry:event', name, props)
export const openExternal = (url: string): Promise<void> => invoke('shell:openExternal', url)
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

// ---- Strategy Tester
export const zapretRunTests = (): Promise<StrategyTestReport> => invoke('zapret:runTests')
export const zapretGetTestResults = (): Promise<StrategyTestReport | null> => invoke('zapret:getTestResults')
export const zapretIsTestRunning = (): Promise<boolean> => invoke('zapret:isTestRunning')

// ---- IP List Manager
export const zapretGetCuratedSets = (): Promise<CuratedIpSet[]> => invoke('zapret:getCuratedSets')
export const zapretGetIpListSnapshot = (): Promise<IpListSnapshot> => invoke('zapret:getIpListSnapshot')
export const zapretApplyIpListPatch = (patch: IpListPatch): Promise<IpListSnapshot> => invoke('zapret:applyIpListPatch', patch)
export const zapretClearIpList = (): Promise<IpListSnapshot> => invoke('zapret:clearIpList')
export const zapretRestoreIpListBackup = (): Promise<IpListSnapshot> => invoke('zapret:restoreIpListBackup')

// ---- Service Profiles
export const zapretGetServiceProfiles = (): Promise<ServiceProfile[]> => invoke('zapret:getServiceProfiles')
export const zapretGetServiceProfile = (id: ServiceProfileId): Promise<ServiceProfile | undefined> => invoke('zapret:getServiceProfile', id)
export const zapretGetDomainsForProfiles = (ids: ServiceProfileId[]): Promise<string[]> => invoke('zapret:getDomainsForProfiles', ids)
export const zapretGetIpRangesForProfiles = (ids: ServiceProfileId[]): Promise<string[]> => invoke('zapret:getIpRangesForProfiles', ids)
export const zapretCheckServiceHealth = (ids?: ServiceProfileId[]): Promise<ServiceHealthResult[]> => invoke('zapret:checkServiceHealth', ids)

// ---- Elevation
export const isAdmin = (): Promise<boolean> => invoke('app:isAdmin')

// ---- Subscriptions & accounts
export const subsGetStore = (): Promise<SubStore> => invoke('subs:getStore')
export const subsCreateAccount = (name: string): Promise<SubAccount> =>
  invoke('subs:createAccount', name)
export const subsDeleteAccount = (id: string): Promise<boolean> =>
  invoke('subs:deleteAccount', id)
export const subsSelectAccount = (id: string): Promise<boolean> =>
  invoke('subs:selectAccount', id)
export const subsRenameAccount = (id: string, name: string): Promise<boolean> =>
  invoke('subs:renameAccount', id, name)
export const subsToggleTemplate = (accountId: string, templateId: string): Promise<boolean> =>
  invoke('subs:toggleTemplate', accountId, templateId)
export const subsAddSubscription = (
  accountId: string,
  name: string,
  url: string,
  links = ''
): Promise<SubSubscription | null> =>
  invoke('subs:addSubscription', accountId, name, url, links)
export const subsRemoveSubscription = (accountId: string, subId: string): Promise<boolean> =>
  invoke('subs:removeSubscription', accountId, subId)
export const subsRefreshSubscription = (
  accountId: string,
  subId: string
): Promise<{ ok: boolean; message?: string; nodeCount?: number }> =>
  invoke('subs:refreshSubscription', accountId, subId)
export const subsRenderAccount = (accountId: string): Promise<SubRenderResult | null> =>
  invoke('subs:renderAccount', accountId)
export const subsCreateTemplate = (
  name: string,
  description: string,
  rules: string[]
): Promise<SubTemplate> => invoke('subs:createTemplate', name, description, rules)
export const subsDeleteTemplate = (id: string): Promise<boolean> =>
  invoke('subs:deleteTemplate', id)

// ---- Diagnostics
export const runDiagnostics = (): Promise<DiagnosticsReport> => invoke('diagnostics:run')
/** Pro: сохранить отчёт в JSON через диалог. */
export const exportDiagnostics = (report: DiagnosticsReport): Promise<string | null> => invoke('diagnostics:export', report)
/** Локальная история: только метаданные, сами отчёты — по запросу. */
export const diagnosticsHistory = (): Promise<DiagnosticsHistoryMeta[]> => invoke('diagnostics:history')
export const diagnosticsHistoryGet = (id: string): Promise<DiagnosticsReport | null> => invoke('diagnostics:historyGet', id)
export const diagnosticsHistoryClear = (): Promise<number> => invoke('diagnostics:historyClear')

// ---- Encrypted profile backup (Pro)
export const profileBackupCreate = (password: string): Promise<ProfileBackupCreateResult | null> =>
  invoke('backup:create', password)
export const profileBackupInspect = (password: string): Promise<ProfileBackupPreview | null> =>
  invoke('backup:inspect', password)
export const profileBackupApply = (token: string): Promise<ProfileBackupApplyResult> =>
  invoke('backup:apply', token)
export const profileBackupCancel = (token: string): Promise<boolean> =>
  invoke('backup:cancel', token)

// ---- Network tools (бесплатно)
export interface PortCheckResult { ok: boolean; host: string; port: number; ip?: string; latencyMs?: number; error?: string }
export interface TraceHop { n: number; ip?: string; latencyMs?: number; raw: string }
export interface TraceResult { ok: boolean; host: string; hops: TraceHop[]; error?: string }
export type DnsRecordType = 'A' | 'AAAA' | 'CNAME' | 'MX' | 'TXT' | 'NS'
export interface DnsLookupResult { ok: boolean; name: string; type: DnsRecordType; server: string; latencyMs: number; records: string[]; error?: string }
export interface ExitInfo { ok: boolean; ip?: string; loc?: string; colo?: string; warp?: string; tls?: string; latencyMs?: number; error?: string }
export interface NetInterfaceInfo { name: string; address: string; family: 'IPv4' | 'IPv6'; mac: string; cidr?: string }
export interface SpeedResult { ok: boolean; mbps?: number; bytes?: number; latencyMs?: number; error?: string }
export const netCheckPort = (host: string, port: number): Promise<PortCheckResult> => invoke('net:checkPort', host, port)
export const netTrace = (host: string): Promise<TraceResult> => invoke('net:trace', host)
export const netDns = (name: string, type: DnsRecordType, server: string): Promise<DnsLookupResult> => invoke('net:dns', name, type, server)
export const netExitInfo = (): Promise<ExitInfo> => invoke('net:exit')
export const netInterfaces = (): Promise<NetInterfaceInfo[]> => invoke('net:interfaces')
export const netSpeedTest = (): Promise<SpeedResult> => invoke('net:speed')

// ---- Export / Import
export const exportConfig = (): Promise<string | null> => invoke('config:export')
export const inspectConfigImport = (): Promise<ConfigImportPreview | null> =>
  invoke('config:importInspect')
export const applyConfigImport = (token: string): Promise<ConfigImportApplyResult> =>
  invoke('config:importApply', token)
export const cancelConfigImport = (token: string): Promise<boolean> =>
  invoke('config:importCancel', token)
export const exportLogs = (): Promise<string | null> => invoke('logs:export')

// ---- Config snapshots (local restore points)
export type ConfigSnapshotReason = 'manual' | 'before-import' | 'before-bulk' | 'before-restore'
export interface ConfigSnapshotMeta {
  id: string
  createdAt: string
  reason: ConfigSnapshotReason
  label?: string
  appVersion: string
  themePreset?: string
  language?: string
  enabledServices: string[]
}
export const configSnapshotsList = (): Promise<ConfigSnapshotMeta[]> => invoke('snapshots:list')
export const configSnapshotCreate = (reason: 'manual' | 'before-bulk' = 'manual'): Promise<ConfigSnapshotMeta> =>
  invoke('snapshots:create', reason)
export const configSnapshotDelete = (id: string): Promise<boolean> => invoke('snapshots:delete', id)
export const configSnapshotRestore = (id: string): Promise<{ restored: true; needsRelaunch: true }> =>
  invoke('snapshots:restore', id)

// ---- Auto-launch
export const setAutoLaunch = (enabled: boolean): Promise<void> => invoke('autolaunch:set', enabled)
export const getAutoLaunchEnabled = (): Promise<boolean> => invoke('autolaunch:get')

// ---- Notifications
export const sendNotification = (title: string, body: string): Promise<void> =>
  invoke('notify:send', title, body)

// ---- App control
export const appQuit = (): Promise<void> => invoke('app:quit')
export const appRelaunch = (): Promise<void> => invoke('app:relaunch')

// ---- Update info types
export interface TgwsUpdateInfo {
  error?: string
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
  error?: string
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
  error?: string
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