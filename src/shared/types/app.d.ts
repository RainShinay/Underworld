type BackgroundMediaKind = 'image' | 'video'

interface BackgroundMediaEntry {
  /** Абсолютный путь к файлу, выбранному в проводнике. */
  path: string
  kind: BackgroundMediaKind
  /** Когда файл добавили (мс): история идёт от новых к старым. */
  addedAt: number
}

interface BackgroundConfig {
  type: 'solid' | 'gradient' | 'image' | 'animated'
  color?: string
  gradientFrom?: string
  gradientTo?: string
  /** Внешняя ссылка или data:URL из старых версий. */
  imageUrl?: string
  /** Свой фон: картинка, GIF или видео с диска (абсолютный путь). */
  mediaPath?: string
  mediaKind?: BackgroundMediaKind
  /** Недавно выбранные файлы, новые первыми; не больше 8. */
  mediaHistory?: BackgroundMediaEntry[]
  opacity?: number
}

interface AppConfig {
  configVersion?: number
  lastBuildId?: string

  // Appearance & locale
  appTheme: AppTheme
  /** Пресет оформления (акцент, подложка, атмосфера). */
  themePreset?: AppThemePreset
  /** Уровень анимаций интерфейса и фона. */
  motionLevel?: MotionLevel
  /** Пользователь явно подтвердил полную анимацию вопреки prefers-reduced-motion. */
  motionOverride?: boolean
  background?: BackgroundConfig
  disableTray?: boolean
  autoLaunch?: boolean
  silentStart?: boolean
  language?: 'en-US' | 'ru-RU' | 'zh-CN'
  uiScale?: number
  // Анимация фона: дрейфующий туман и взвесь в толще воды.
  /** Сайдбар прячется за стрелку-язычок, пока курсор не у края. */
  sidebarAutoHide?: boolean
  /** Характер неоновой обводки: выключена, тонкая, двойная или пульсирующая. */
  neonStyle?: NeonStyle
  /** Кнопки с плотной подложкой вместо полупрозрачной. */
  opaqueButtons?: boolean
  /** Базовый URL API аккаунтов и анонимной статистики. Пусто — облако отключено. */
  cloudApiUrl?: string
  /** Анонимная статистика: выключена по умолчанию. */
  telemetryEnabled?: boolean
  /** Версия согласия, которую подтвердил пользователь. */
  telemetryConsentVersion?: string
  /** Версия экрана приватности, на который пользователь уже ответил (да или нет). */
  telemetryPromptVersion?: string
  /** Случайный идентификатор установки, не связанный с аккаунтом. */
  telemetryInstallId?: string

  // ---- Подписки и аккаунты ----
  // Профили аккаунтов и шаблоны подписок живут в отдельном файле
  // (data/subscriptions.json), а не в основном конфиге: они крупные и
  // редко меняются, поэтому не стоят в горячем пути конфига.
  activeProfileId?: string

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
  license?: LicenseConfig
  licenseDeviceId?: string
}

interface LicenseConfig {
  key?: string
  plan?: 'free' | 'pro'
  keyId?: string
  email?: string
  validUntil?: number
  features?: string[]
  activations?: number
  maxActivations?: number
  activatedAt?: number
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

interface DiagnosticsHistoryMeta {
  id: string
  createdAt: string
  appVersion: string
  tookMs: number | null
  total: number
  counts: { ok: number; warn: number; fail: number }
  issues: string[]
}

interface ProfileBackupStats {
  accounts: number
  subscriptions: number
  templates: number
  nodes: number
  hasLicense: boolean
}

interface ProfileBackupCreateResult extends ProfileBackupStats {
  path: string
  bytes: number
  createdAt: string
}

interface ProfileBackupPreview extends ProfileBackupStats {
  token: string
  fileName: string
  createdAt: string
  appVersion: string
  expiresAt: string
}

interface ProfileBackupApplyResult extends ProfileBackupStats {
  restored: true
  needsRelaunch: true
}

interface ConfigImportChange {
  path: string
  kind: 'added' | 'removed' | 'changed'
  type: 'string' | 'number' | 'boolean' | 'array' | 'object' | 'null'
}

interface ConfigImportPreview {
  token: string
  fileName: string
  createdAt: string
  expiresAt: string
  version?: number
  exportedAt?: string
  changes: ConfigImportChange[]
  changeCount: number
  truncated: boolean
  ignoredKeys: string[]
  sections: string[]
  hasLicense: boolean
}

interface ConfigImportApplyResult {
  restored: true
  needsRelaunch: true
  changeCount: number
}

interface CloudAccount {
  id: string
  email: string
  name: string
  plan: 'free' | 'pro'
  planExpiresAt?: string | null
  createdAt: string
}

interface CloudSession {
  /** SHA-256 хэш токена; сам токен в renderer не попадает. */
  id: string
  createdAt: string
  lastSeenAt: string
  expiresAt: string
  current: boolean
}

interface CloudStatus {
  configured: boolean
  endpoint: string
  connected: boolean
 /** Публичный API доступен; настраивать адрес вручную не нужно. */
 apiOnline?: boolean
 apiLatencyMs?: number
 apiVersion?: string
  /** ОС умеет шифровать токен сессии через safeStorage. */
  persisted?: boolean
  account?: CloudAccount
  error?: string
}

interface CloudDevice {
  id: number
  label: string
  activatedAt: string
  lastSeenAt: string
  deactivatedAt?: string
  blockedAt?: string
  blockedReason?: string
  active: boolean
}

interface CloudSubscription {
 /** 'free' | 'pro' */
 plan?: 'free' | 'pro'
 status?: 'active' | 'free' | 'expired'
 /** 'license' | 'trial' | 'free' */
 source?: string
 expiresAt?: string | null
 seats?: number
 features?: string[]
}

interface CloudAccountOverview {
 account: CloudAccount
 subscription: CloudSubscription
 licenses: CloudLicense[]
}

interface CloudLicense {
  id: string
  prefix: string
  last4: string
  productId: string
  termDays: number
  maxActivations: number
  activations: number
  features: string[]
  note?: string
  status: 'active' | 'expired' | 'revoked'
  issuedAt: string
  expiresAt: string
  devices: CloudDevice[]
}

interface CloudGame {
 id: string
 name: string
 genre: string
 accent: string
 /** Публичный адрес сервиса игры: по нему меряется RTT с этого ПК. */
 probe?: { host: string; port: number }
}

interface CloudGameRoute {
 id: string
 label: string
 status: string
 note?: string
}

interface CloudGameCatalog {
 games: CloudGame[]
 routes: CloudGameRoute[]
 note: string
}

interface LocalGamePing {
 host: string
 port: number
 reachable: boolean
 latencyMs: number | null
 jitterMs: number | null
 samples: Array<number | null>
 measuredAt: string
}

interface CloudGamePing {
 gameId: string
 reachable: boolean
 latencyMs: number | null
 jitterMs: number | null
 samples: Array<number | null>
 target: string
 measuredAt: string
}

interface CloudDiagnosticsRun {
  id: string
  appVersion: string
  createdAt: string
  tookMs: number | null
  total: number
  counts: { ok: number; warn: number; fail: number }
  issues: string[]
  receivedAt: string
}

interface CloudDiagnosticsHistory {
  runs: CloudDiagnosticsRun[]
  retentionDays: number
  limit: number
}

interface CloudDiagnosticsUploadResult extends CloudDiagnosticsHistory {
  accepted: number
  skippedStale: number
  skippedInvalid: number
}

interface CloudProfileBackupMeta {
  id: string
  appVersion: string
  createdAt: string
  bytes: number
  receivedAt: string
}

interface CloudProfileBackupHistory {
  backups: CloudProfileBackupMeta[]
  retentionDays: number
  limit: number
  maxBytes: number
}

interface CloudProfileBackupUploadResult extends CloudProfileBackupHistory {
  backup: CloudProfileBackupMeta
}

interface CloudProfileBackupDownload extends CloudProfileBackupMeta {
  /** Непрозрачный конверт AES-256-GCM; расшифровывается только локально. */
  envelope: string
}

interface TelemetryStatus {
  enabled: boolean
  available: boolean
  consentVersion: string
  acceptedVersion?: string
  promptVersion?: string
  installId?: string
  queued: number
  lastSentAt?: number
}

interface LicenseStatus {
  active: boolean
  plan: 'free' | 'pro'
  keyId?: string
  email?: string
  validUntil?: number
  features: string[]
  activations?: number
  maxActivations?: number
  online?: boolean
  error?: string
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

// ---- WARP test result
interface WarpTestResult {
  ok: boolean
  ip?: string
  warp?: string
  colo?: string
  /** Страна выхода (loc из cdn-cgi/trace) — фактическая, а не выбранная. */
  loc?: string
  latencyMs?: number
  error?: string
}

// ---- Подписки и аккаунты ----
/**
 * Тип узла подписки. Поддерживается всё, что умеет читать Mihomo/Clash/Sing-box:
 * исходные ссылки (vless://, vmess://, trojan://, ss://, hysteria2://…)
 * плюс готовые Clash-провайдеры.
 */
type SubNodeType =
  | 'vless'
  | 'vmess'
  | 'trojan'
  | 'ss'
  | 'hysteria2'
  | 'tuic'
  | 'wireguard'
  | 'http'
  | 'socks5'

type SubExportFormat = 'clash' | 'singbox' | 'uri'

/** Данные трафика и срока действия из заголовка `subscription-userinfo`. */
interface SubUserInfo {
  upload?: number
  download?: number
  total?: number
  expire?: number
}

/** Один узел внутри подписки. */
interface SubNode {
  id: string
  name: string
  type: SubNodeType
  /** Исходная ссылка (vless://…, ss://…). */
  url: string
  server?: string
  port?: number
  /** Группа в YAML-провайдере. */
  group?: string
  /** Для Clash-провайдеров — URL, из которого тянуть ноды. */
  providerUrl?: string
}

/** Шаблон подписки — переиспользуемая заготовка с правилами роутинга. */
interface SubTemplate {
  id: string
  name: string
  description: string
  /** Имя группы, в которую попадают ноды. */
  proxyGroup: string
  /** Правила роутинга в формате Clash (`DOMAIN-SUFFIX,youtube.com,PROXY`). */
  rules: string[]
  /** Дополнительные параметры, которые попадут в итоговый YAML. */
  extraOptions?: string
  /** Включить блок TUN для системного перехвата трафика. */
  tun?: boolean
  /** Включить TLS/HTTP sniffer. */
  sniffer?: boolean
  /** Шаблон включён по умолчанию. */
  builtin?: boolean
}

/** Аккаунт — набор подписок и шаблонов для одного пользователя/конфига. */
interface SubAccount {
  id: string
  name: string
  /** Необязательная заметка или тег профиля. */
  note?: string
  /** Подписи, добавленные в этот аккаунт. */
  subscriptions: SubSubscription[]
  /** Идентификаторы шаблонов, которые применяются к этому аккаунту. */
  templateIds: string[]
  /** Добавлять локальный WARP SOCKS5 (127.0.0.1:1080) как узел/резерв в конфиг. */
  includeWarp?: boolean
  /** Предпочитаемый формат сборки. */
  preferredFormat?: SubExportFormat
  /** Дата создания (ISO). */
  createdAt: string
  /** Аккаунт выбран в сайдбаре. */
  active?: boolean
}

/** Подписка — список нод, полученный из внешнего источника. */
interface SubSubscription {
  id: string
  name: string
  /** URL, откуда тянуть ноды (пусто — ручной список). */
  url: string
  /** Количество нод после последнего обновления. */
  nodeCount: number
  /** Дата последнего обновления (ISO). */
  updatedAt?: string
  /** Ошибка последнего обновления. */
  error?: string
  /** Информация о трафике/сроке из заголовка subscription-userinfo. */
  userInfo?: SubUserInfo
  /** Интервал автообновления из заголовка profile-update-interval (часы). */
  updateIntervalHours?: number
  /** Ссылка на панель/сайт провайдера из profile-web-page-url. */
  webPageUrl?: string
  /** Ноды, разобранные вручную из ссылки. */
  nodes: SubNode[]
}

/** Готовый конфиг, собранный из шаблона + подписок. */
interface SubRenderResult {
  /** Текст конфига (YAML / JSON / URI-список). */
  yaml: string
  /** Формат вывода. */
  format?: SubExportFormat
  /** Сколько нод попало в конфиг. */
  nodeCount: number
  /** Предупреждения (например, не удалось разобрать ссылку). */
  warnings: string[]
}

/** Файл, в котором хранятся аккаунты, шаблоны и подписки. */
interface SubStore {
  accounts: SubAccount[]
  templates: SubTemplate[]
  /** Глобальный список подписок, доступных для добавления в аккаунт. */
  library: SubSubscription[]
}