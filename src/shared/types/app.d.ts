interface BackgroundConfig {
  type: 'solid' | 'gradient' | 'image'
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