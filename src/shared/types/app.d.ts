interface BackgroundConfig {
  type: 'solid' | 'gradient' | 'image' | 'animated'
  color?: string
  gradientFrom?: string
  gradientTo?: string
  imageUrl?: string
  opacity?: number
  glassmorphism?: boolean
  glassOpacity?: number
}

interface AppConfig {
  configVersion?: number
  lastBuildId?: string

  // Appearance & locale
  appTheme: AppTheme
  background?: BackgroundConfig
  disableTray?: boolean
  autoLaunch?: boolean
  silentStart?: boolean
  language?: 'en-US' | 'ru-RU'
  uiScale?: number

  // Updates
  autoCheckUpdate: boolean
  dismissedAppUpdateTag?: string

  // Logs
  maxLogDays: number

  // GPU
  disableGPU: boolean

  // Feature-specific sub-configs
  tgws?: TgwsConfig
  zapret?: ZapretConfig
  warp?: WarpConfig
  hosts?: HostsConfig
}

interface TgwsConfig {
  enabled: boolean
  autoStart?: boolean
  host: string
  port: number
  secret: string
  dcIp?: string[]
  bufKb?: number
  poolSize?: number
  verbose?: boolean
  cfproxy?: boolean
  cfproxyPriority?: boolean
  cfproxyUserDomain?: string
  fakeTlsDomain?: string
  binaryPath?: string
  installedVersion?: string
  dismissedUpdateTag?: string
}

interface ZapretConfig {
  enabled: boolean
  autoStart?: boolean
  activeStrategy?: string
  gameFilter?: boolean
  ipsetMode?: 'none' | 'loaded' | 'any'
  bundlePath?: string
  useService?: boolean
  applyHosts?: boolean
  hostsDomains?: string[]
  installedVersion?: string
  dismissedUpdateTag?: string
  selectedProfiles?: ServiceProfileId[]
}

interface WarpConfig {
  enabled: boolean
  autoStart?: boolean
  bind: string
  endpoint?: string
  key?: string
  mode: 'direct' | 'gool' | 'cfon'
  country?: string
  scanRtt?: string
  dns?: string
  installedVersion?: string
  dismissedUpdateTag?: string
}

interface HostsConfig {
  enabled: boolean
  domains: string[]
  autoUpdate?: boolean
}

type CoreStatusState = 'stopped' | 'starting' | 'running' | 'stopping' | 'error'

interface CoreStatus {
  state: CoreStatusState
  pid?: number
  startedAt?: number
  lastError?: string
}

interface DiagResult {
  name: string
  status: 'ok' | 'warn' | 'fail'
  detail: string
}

interface DiagnosticsReport {
  binaries: DiagResult[]
  dns: DiagResult[]
  connectivity: DiagResult[]
  system: DiagResult[]
}

// ---- Strategy Tester types (from Slipgate)
interface StrategyTestResult {
  passed: boolean
  okCount: number
  totalCount: number
  score: number
  tested: true
}

interface StrategyTestReport {
  ranAt: number
  durationMs: number
  bundleVersion?: string
  results: Record<string, StrategyTestResult>
  bestStrategy?: string
}

// ---- IP List types (from Slipgate)
interface CuratedIpSet {
  id: string
  name: string
  description: string
  cidrs: string[]
}

interface IpListSnapshot {
  total: number
  preview: string[]
  hasBackup: boolean
  filePath: string
}

interface IpListPatch {
  setIds?: string[]
  customCidrs?: string[]
  replace?: boolean
}

// ---- Service Profiles (pre-configured access restoration)
type ServiceProfileId =
  | 'youtube'
  | 'discord'
  | 'spotify'
  | 'instagram'
  | 'twitter'
  | 'facebook'
  | 'twitch'
  | 'netflix'
  | 'tiktok'
  | 'telegram'
  | 'steam'
  | 'cloudflare'

interface ServiceProfile {
  id: ServiceProfileId
  name: string
  icon: string
  description: string
  domains: string[]
  ipRanges: string[]
  hostsMode?: 'block' | 'redirect'
  defaultIp?: string
}

interface ServiceProfileStatus {
  profileId: ServiceProfileId
  enabled: boolean
  hostsApplied: boolean
  ipListApplied: boolean
}

interface ServiceHealthResult {
  profileId: ServiceProfileId
  status: 'ok' | 'slow' | 'fail' | 'unknown'
  latencyMs: number | null
  checkedAt: number
}