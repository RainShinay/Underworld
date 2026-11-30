import { randomBytes } from 'crypto'

export const CONFIG_VERSION = 2

export const defaultConfig: AppConfig = {
  configVersion: CONFIG_VERSION,
  appTheme: 'dark',
  themePreset: 'graphite',
  motionLevel: 'full',
  motionOverride: false,
  background: {
    type: 'animated',
    gradientFrom: '#0a0a0a',
    gradientTo: '#161616',
    opacity: 1,
    glassmorphism: true,
    glassOpacity: 0.6
  },
  disableTray: false,
  autoLaunch: false,
  silentStart: false,
  language: 'ru-RU',
  uiScale: 1,
  backgroundAnimated: true,
  sidebarAutoHide: false,
  neonStyle: 'line',
  opaqueButtons: false,
  cloudApiUrl: '',
  telemetryEnabled: false,
  telemetryConsentVersion: undefined,
  telemetryPromptVersion: undefined,
  telemetryInstallId: undefined,
  autoCheckUpdate: true,
  maxLogDays: 7,
  disableGPU: false,
  tgws: {
    enabled: false,
    autoStart: false,
    host: '127.0.0.1',
    port: 1443,
    secret: randomBytes(16).toString('hex'),
    dcIp: [],
    bufKb: 256,
    poolSize: 4,
    verbose: false,
    cfproxy: true,
    cfproxyPriority: true,
    cfproxyUserDomain: '',
    fakeTlsDomain: ''
  },
  zapret: {
    enabled: false,
    autoStart: false,
    activeStrategy: undefined,
    gameFilter: false,
    ipsetMode: 'loaded',
    useService: false,
    applyHosts: false,
    hostsDomains: []
  },
  warp: {
    enabled: false,
    autoStart: false,
    bind: '127.0.0.1:1080',
    endpoint: '',
    key: '',
    mode: 'direct',
    country: 'AT',
    scanRtt: '1s',
    dns: '1.1.1.1'
  },
  hosts: {
    enabled: false,
    domains: [],
    autoUpdate: false
  },
  license: {
    plan: 'free'
  }
}