import { createCipheriv, createDecipheriv, randomBytes, scrypt } from 'crypto'

/**
 * Формат шифрованного бэкапа профилей.
 *
 * Файл — обычный JSON, чтобы владелец мог открыть его блокнотом и увидеть
 * только метаданные. Настройки, подписки и лицензия лежат в зашифрованном
 * payload: без пароля восстановить их нельзя. Пароль не сохраняется и не
 * попадает в журнал.
 *
 * Ключ: scrypt (N=32768, r=8, p=1, salt 16 байт).
 * Шифр: AES-256-GCM с AAD из метаданных конверта.
 */

export const PROFILE_BACKUP_FORMAT = 'underworld-backup'
export const PROFILE_BACKUP_VERSION = 1
export const PROFILE_BACKUP_EXTENSION = '.uwbackup'
export const MAX_PROFILE_BACKUP_BYTES = 16 * 1024 * 1024
export const MAX_PROFILE_BACKUP_PAYLOAD_BYTES = 12 * 1024 * 1024
export const MIN_PROFILE_BACKUP_PASSWORD = 8
export const MAX_PROFILE_BACKUP_PASSWORD = 256

const KDF_N = 32768
const KDF_R = 8
const KDF_P = 1
const KDF_KEY_BYTES = 32
const KDF_MAXMEM = 64 * 1024 * 1024
const SALT_BYTES = 16
const IV_BYTES = 12
const TAG_BYTES = 16

const MAX_ACCOUNTS = 100
const MAX_ACCOUNT_SUBSCRIPTIONS = 250
const MAX_LIBRARY_SUBSCRIPTIONS = 1000
const MAX_TEMPLATES = 100
const MAX_TEMPLATE_IDS = 64
const MAX_NODES_PER_SUBSCRIPTION = 5000
const MAX_TOTAL_NODES = 30000
const MAX_RULES = 500
const MAX_ID = 100
const MAX_NAME = 300
const MAX_NOTE = 2000
const MAX_URL = 65536
const MAX_SERVER = 300
const MAX_GROUP = 200
const MAX_DETAIL = 2000
const MAX_DATE = 64
const MAX_APP_VERSION = 40
const MAX_OPTIONS = 262144
const MAX_JSON_DEPTH = 16

const NODE_TYPES = new Set<SubNodeType>([
  'vless', 'vmess', 'trojan', 'ss', 'hysteria2', 'tuic', 'wireguard', 'http', 'socks5'
])
const EXPORT_FORMATS = new Set<SubExportFormat>(['clash', 'singbox', 'uri'])

export type ProfileBackupErrorCode =
  | 'BACKUP_BAD_PASSWORD'
  | 'BACKUP_INVALID'
  | 'BACKUP_TOO_LARGE'
  | 'BACKUP_WEAK_PASSWORD'
  | 'BACKUP_MALFORMED'
  | 'BACKUP_BUSY'

export class ProfileBackupError extends Error {
  readonly code: ProfileBackupErrorCode

  constructor(code: ProfileBackupErrorCode, message: string = code) {
    super(message)
    this.name = 'ProfileBackupError'
    this.code = code
  }
}

export interface ProfileBackupPayload {
  version: 1
  createdAt: string
  appVersion: string
  config: AppConfig
  store: SubStore
}

export interface ProfileBackupStats {
  accounts: number
  subscriptions: number
  templates: number
  nodes: number
  hasLicense: boolean
}

interface ProfileBackupEnvelope {
  format: typeof PROFILE_BACKUP_FORMAT
  version: 1
  createdAt: string
  appVersion: string
  kdf: { name: 'scrypt'; N: number; r: number; p: number; salt: string }
  cipher: { name: 'aes-256-gcm'; iv: string; tag: string }
  payload: string
}

function invalid(): never {
  throw new ProfileBackupError('BACKUP_INVALID')
}

function malformed(): never {
  throw new ProfileBackupError('BACKUP_MALFORMED')
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function hasUnsafeKey(key: string): boolean {
  return key === '__proto__' || key === 'constructor' || key === 'prototype'
}

function assertSafeObject(value: Record<string, unknown>): void {
  for (const key of Object.keys(value)) {
    if (hasUnsafeKey(key)) invalid()
  }
}

function readString(value: unknown, max: number, field: string, allowEmpty = true): string {
  if (typeof value !== 'string') invalid()
  if (value.length > max) invalid()
  if (!allowEmpty && value.length === 0) invalid()
  void field
  return value
}

function optionalString(value: unknown, max: number): string | undefined {
  if (value === undefined || value === null) return undefined
  return readString(value, max, 'optional')
}

function readNumber(value: unknown, min: number, max: number, fallback = 0): number {
  if (value === undefined || value === null) return fallback
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) invalid()
  return value
}

function optionalNumber(value: unknown, min: number, max: number): number | undefined {
  if (value === undefined || value === null) return undefined
  return readNumber(value, min, max)
}

function readBoolean(value: unknown, fallback = false): boolean {
  if (typeof value === 'boolean') return value
  if (value === undefined || value === null) return fallback
  invalid()
}

function readDate(value: unknown): string {
  const text = readString(value, MAX_DATE, 'date', false)
  if (Number.isNaN(new Date(text).getTime())) invalid()
  return text
}

function readArray(value: unknown, max: number): unknown[] {
  if (value === undefined || value === null) return []
  if (!Array.isArray(value)) invalid()
  if (value.length > max) invalid()
  return value
}

/**
 * Не пропускает в конфиг унаследованные поля и слишком глубокие структуры.
 * JSON.parse создаёт обычные объекты, но ключ __proto__ остаётся собственным
 * свойством и при неаккуратном слиянии может отравить прототип.
 */
function cloneJson(value: unknown, depth = 0): unknown {
  if (depth > MAX_JSON_DEPTH) invalid()
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return value
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) invalid()
    return value
  }
  if (Array.isArray(value)) {
    if (value.length > 10000) invalid()
    return value.map((item) => cloneJson(item, depth + 1))
  }
  if (isRecord(value)) {
    assertSafeObject(value)
    const entries = Object.entries(value)
    if (entries.length > 10000) invalid()
    const copy: Record<string, unknown> = {}
    for (const [key, item] of entries) {
      if (hasUnsafeKey(key)) invalid()
      copy[key] = cloneJson(item, depth + 1)
    }
    return copy
  }
  invalid()
}

function cleanUserInfo(value: unknown): SubUserInfo | undefined {
  if (value === undefined || value === null) return undefined
  if (!isRecord(value)) invalid()
  assertSafeObject(value)
  const info: SubUserInfo = {}
  const upload = optionalNumber(value.upload, 0, 1e18)
  const download = optionalNumber(value.download, 0, 1e18)
  const total = optionalNumber(value.total, 0, 1e18)
  const expire = optionalNumber(value.expire, 0, 1e18)
  if (upload !== undefined) info.upload = upload
  if (download !== undefined) info.download = download
  if (total !== undefined) info.total = total
  if (expire !== undefined) info.expire = expire
  return info
}

function cleanNode(value: unknown): SubNode {
  if (!isRecord(value)) invalid()
  assertSafeObject(value)
  const type = readString(value.type, 32, 'type', false)
  if (!NODE_TYPES.has(type as SubNodeType)) invalid()
  const node: SubNode = {
    id: readString(value.id, MAX_ID, 'id', false),
    name: readString(value.name, MAX_NAME, 'name'),
    type: type as SubNodeType,
    url: readString(value.url, MAX_URL, 'url')
  }
  const server = optionalString(value.server, MAX_SERVER)
  const group = optionalString(value.group, MAX_GROUP)
  const providerUrl = optionalString(value.providerUrl, MAX_URL)
  const port = optionalNumber(value.port, 1, 65535)
  if (server !== undefined) node.server = server
  if (group !== undefined) node.group = group
  if (providerUrl !== undefined) node.providerUrl = providerUrl
  if (port !== undefined) node.port = port
  return node
}

function cleanNodes(value: unknown): SubNode[] {
  const items = readArray(value, MAX_NODES_PER_SUBSCRIPTION)
  return items.map(cleanNode)
}

function cleanSubscription(value: unknown): SubSubscription {
  if (!isRecord(value)) invalid()
  assertSafeObject(value)
  const sub: SubSubscription = {
    id: readString(value.id, MAX_ID, 'id', false),
    name: readString(value.name, MAX_NAME, 'name'),
    url: readString(value.url, MAX_URL, 'url'),
    nodeCount: Math.round(readNumber(value.nodeCount, 0, 1e8, 0)),
    nodes: cleanNodes(value.nodes)
  }
  const updatedAt = optionalString(value.updatedAt, MAX_DATE)
  const error = optionalString(value.error, MAX_DETAIL)
  const userInfo = cleanUserInfo(value.userInfo)
  const updateIntervalHours = optionalNumber(value.updateIntervalHours, 0, 87600)
  const webPageUrl = optionalString(value.webPageUrl, MAX_URL)
  if (updatedAt !== undefined) sub.updatedAt = updatedAt
  if (error !== undefined) sub.error = error
  if (userInfo !== undefined) sub.userInfo = userInfo
  if (updateIntervalHours !== undefined) sub.updateIntervalHours = updateIntervalHours
  if (webPageUrl !== undefined) sub.webPageUrl = webPageUrl
  return sub
}

function cleanAccount(value: unknown): SubAccount {
  if (!isRecord(value)) invalid()
  assertSafeObject(value)
  const account: SubAccount = {
    id: readString(value.id, MAX_ID, 'id', false),
    name: readString(value.name, MAX_NAME, 'name'),
    subscriptions: readArray(value.subscriptions, MAX_ACCOUNT_SUBSCRIPTIONS).map(cleanSubscription),
    templateIds: readArray(value.templateIds, MAX_TEMPLATE_IDS).map((item) => readString(item, MAX_ID, 'templateId', false)),
    createdAt: readDate(value.createdAt)
  }
  const note = optionalString(value.note, MAX_NOTE)
  if (note !== undefined) account.note = note
  if (value.includeWarp !== undefined) account.includeWarp = readBoolean(value.includeWarp)
  if (value.active !== undefined) account.active = readBoolean(value.active)
  if (value.preferredFormat !== undefined) {
    const format = readString(value.preferredFormat, 16, 'preferredFormat', false)
    if (!EXPORT_FORMATS.has(format as SubExportFormat)) invalid()
    account.preferredFormat = format as SubExportFormat
  }
  return account
}

function cleanTemplate(value: unknown): SubTemplate {
  if (!isRecord(value)) invalid()
  assertSafeObject(value)
  const template: SubTemplate = {
    id: readString(value.id, MAX_ID, 'id', false),
    name: readString(value.name, MAX_NAME, 'name', false),
    description: readString(value.description, MAX_DETAIL, 'description'),
    proxyGroup: readString(value.proxyGroup, MAX_GROUP, 'proxyGroup', false),
    rules: readArray(value.rules, MAX_RULES).map((item) => readString(item, MAX_DETAIL, 'rule'))
  }
  const extraOptions = optionalString(value.extraOptions, MAX_OPTIONS)
  if (extraOptions !== undefined) template.extraOptions = extraOptions
  if (value.tun !== undefined) template.tun = readBoolean(value.tun)
  if (value.sniffer !== undefined) template.sniffer = readBoolean(value.sniffer)
  if (value.builtin !== undefined) template.builtin = readBoolean(value.builtin)
  return template
}

function cleanStore(value: unknown): SubStore {
  if (!isRecord(value)) invalid()
  assertSafeObject(value)
  const accounts = readArray(value.accounts, MAX_ACCOUNTS).map(cleanAccount)
  const templates = readArray(value.templates, MAX_TEMPLATES).map(cleanTemplate)
  const library = readArray(value.library, MAX_LIBRARY_SUBSCRIPTIONS).map(cleanSubscription)

  const accountIds = new Set<string>()
  for (const account of accounts) {
    if (accountIds.has(account.id)) invalid()
    accountIds.add(account.id)
  }
  const templateIds = new Set<string>()
  for (const template of templates) {
    if (templateIds.has(template.id)) invalid()
    templateIds.add(template.id)
  }

  let nodes = 0
  for (const account of accounts) {
    for (const sub of account.subscriptions) nodes += sub.nodes.length
  }
  for (const sub of library) nodes += sub.nodes.length
  if (nodes > MAX_TOTAL_NODES) invalid()

  return { accounts, templates, library }
}

function cleanConfig(value: unknown): AppConfig {
  if (!isRecord(value)) invalid()
  const config = cloneJson(value)
  if (!isRecord(config)) invalid()
  if (config.appTheme !== 'light' && config.appTheme !== 'dark') invalid()
  const encoded = JSON.stringify(config)
  if (Buffer.byteLength(encoded, 'utf8') > MAX_PROFILE_BACKUP_PAYLOAD_BYTES) invalid()
  return config as unknown as AppConfig
}

export function validateProfileBackupPayload(value: unknown): ProfileBackupPayload {
  // Runtime-конфиг содержит необязательные поля со значением undefined, а в
  // JSON их нет. Сначала приводим вход к JSON-виду: так сборка локального
  // бэкапа не падает на здоровом состоянии, а undefined не попадает в файл.
  let normalized: unknown
  try {
    normalized = JSON.parse(JSON.stringify(value))
  } catch {
    invalid()
  }
  if (!isRecord(normalized)) invalid()
  assertSafeObject(normalized)
  if (normalized.version !== PROFILE_BACKUP_VERSION) invalid()
  const createdAt = readDate(normalized.createdAt)
  const appVersion = readString(normalized.appVersion, MAX_APP_VERSION, 'appVersion')
  return {
    version: 1,
    createdAt,
    appVersion,
    config: cleanConfig(normalized.config),
    store: cleanStore(normalized.store)
  }
}

export function profileBackupStats(payload: ProfileBackupPayload): ProfileBackupStats {
  let subscriptions = payload.store.library.length
  let nodes = 0
  for (const account of payload.store.accounts) {
    subscriptions += account.subscriptions.length
    for (const sub of account.subscriptions) nodes += sub.nodes.length
  }
  for (const sub of payload.store.library) nodes += sub.nodes.length
  return {
    accounts: payload.store.accounts.length,
    subscriptions,
    templates: payload.store.templates.length,
    nodes,
    hasLicense: Boolean(payload.config.license?.key)
  }
}

export function assertProfileBackupPassword(password: unknown): string {
  if (typeof password !== 'string') {
    throw new ProfileBackupError('BACKUP_WEAK_PASSWORD')
  }
  const length = Array.from(password).length
  if (length < MIN_PROFILE_BACKUP_PASSWORD) {
    throw new ProfileBackupError('BACKUP_WEAK_PASSWORD')
  }
  if (Buffer.byteLength(password, 'utf8') > MAX_PROFILE_BACKUP_PASSWORD) {
    throw new ProfileBackupError('BACKUP_WEAK_PASSWORD')
  }
  return password
}

function deriveKey(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, KDF_KEY_BYTES, { N: KDF_N, r: KDF_R, p: KDF_P, maxmem: KDF_MAXMEM }, (error, key) => {
      if (error) {
        reject(new ProfileBackupError('BACKUP_INVALID'))
        return
      }
      resolve(key)
    })
  })
}

function aadFor(createdAt: string, appVersion: string): Buffer {
  return Buffer.from(PROFILE_BACKUP_FORMAT + ':' + PROFILE_BACKUP_VERSION + ':' + createdAt + ':' + appVersion, 'utf8')
}

function encodeBase64(value: Buffer): string {
  return value.toString('base64')
}

function decodeBase64(value: unknown, expectedBytes?: number): Buffer {
  if (typeof value !== 'string' || value.length === 0 || value.length % 4 !== 0) malformed()
  if (value.length > Math.ceil((MAX_PROFILE_BACKUP_BYTES * 4) / 3) + 4) {
    throw new ProfileBackupError('BACKUP_TOO_LARGE')
  }
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(value)) malformed()
  const buffer = Buffer.from(value, 'base64')
  if (buffer.toString('base64') !== value) malformed()
  if (expectedBytes !== undefined && buffer.length !== expectedBytes) malformed()
  return buffer
}

function parseEnvelope(raw: string): ProfileBackupEnvelope {
  if (typeof raw !== 'string') malformed()
  if (Buffer.byteLength(raw, 'utf8') > MAX_PROFILE_BACKUP_BYTES) {
    throw new ProfileBackupError('BACKUP_TOO_LARGE')
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    malformed()
  }
  if (!isRecord(parsed)) malformed()
  assertSafeObject(parsed)
  if (parsed.format !== PROFILE_BACKUP_FORMAT || parsed.version !== PROFILE_BACKUP_VERSION) malformed()
  const createdAt = readDate(parsed.createdAt)
  const appVersion = readString(parsed.appVersion, MAX_APP_VERSION, 'appVersion')
  if (!isRecord(parsed.kdf) || !isRecord(parsed.cipher)) malformed()
  assertSafeObject(parsed.kdf)
  assertSafeObject(parsed.cipher)
  if (parsed.kdf.name !== 'scrypt' || parsed.kdf.N !== KDF_N || parsed.kdf.r !== KDF_R || parsed.kdf.p !== KDF_P) malformed()
  if (parsed.cipher.name !== 'aes-256-gcm') malformed()
  const salt = decodeBase64(parsed.kdf.salt, SALT_BYTES)
  const iv = decodeBase64(parsed.cipher.iv, IV_BYTES)
  const tag = decodeBase64(parsed.cipher.tag, TAG_BYTES)
  const payloadBuffer = decodeBase64(parsed.payload)
  if (payloadBuffer.length > MAX_PROFILE_BACKUP_PAYLOAD_BYTES) {
    throw new ProfileBackupError('BACKUP_TOO_LARGE')
  }
  return {
    format: PROFILE_BACKUP_FORMAT,
    version: 1,
    createdAt,
    appVersion,
    kdf: { name: 'scrypt', N: KDF_N, r: KDF_R, p: KDF_P, salt: encodeBase64(salt) },
    cipher: { name: 'aes-256-gcm', iv: encodeBase64(iv), tag: encodeBase64(tag) },
    payload: encodeBase64(payloadBuffer)
  }
}

export async function encodeProfileBackup(payload: ProfileBackupPayload, password: unknown): Promise<string> {
  const passphrase = assertProfileBackupPassword(password)
  const clean = validateProfileBackupPayload(payload)
  const salt = randomBytes(SALT_BYTES)
  const iv = randomBytes(IV_BYTES)
  const key = await deriveKey(passphrase, salt)
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  cipher.setAAD(aadFor(clean.createdAt, clean.appVersion))
  const data = Buffer.from(JSON.stringify(clean), 'utf8')
  if (data.length > MAX_PROFILE_BACKUP_PAYLOAD_BYTES) {
    throw new ProfileBackupError('BACKUP_TOO_LARGE')
  }
  const encrypted = Buffer.concat([cipher.update(data), cipher.final()])
  const tag = cipher.getAuthTag()
  const envelope: ProfileBackupEnvelope = {
    format: PROFILE_BACKUP_FORMAT,
    version: 1,
    createdAt: clean.createdAt,
    appVersion: clean.appVersion,
    kdf: { name: 'scrypt', N: KDF_N, r: KDF_R, p: KDF_P, salt: encodeBase64(salt) },
    cipher: { name: 'aes-256-gcm', iv: encodeBase64(iv), tag: encodeBase64(tag) },
    payload: encodeBase64(encrypted)
  }
  const raw = JSON.stringify(envelope, null, 2)
  if (Buffer.byteLength(raw, 'utf8') > MAX_PROFILE_BACKUP_BYTES) {
    throw new ProfileBackupError('BACKUP_TOO_LARGE')
  }
  return raw
}

export async function decodeProfileBackup(raw: string, password: unknown): Promise<ProfileBackupPayload> {
  const passphrase = assertProfileBackupPassword(password)
  const envelope = parseEnvelope(raw)
  const key = await deriveKey(passphrase, decodeBase64(envelope.kdf.salt, SALT_BYTES))
  let decrypted: Buffer
  try {
    const decipher = createDecipheriv('aes-256-gcm', key, decodeBase64(envelope.cipher.iv, IV_BYTES))
    decipher.setAAD(aadFor(envelope.createdAt, envelope.appVersion))
    decipher.setAuthTag(decodeBase64(envelope.cipher.tag, TAG_BYTES))
    decrypted = Buffer.concat([decipher.update(decodeBase64(envelope.payload)), decipher.final()])
  } catch {
    throw new ProfileBackupError('BACKUP_BAD_PASSWORD')
  }
  if (decrypted.length > MAX_PROFILE_BACKUP_PAYLOAD_BYTES) {
    throw new ProfileBackupError('BACKUP_TOO_LARGE')
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(decrypted.toString('utf8'))
  } catch {
    throw new ProfileBackupError('BACKUP_INVALID')
  }
  const payload = validateProfileBackupPayload(parsed)
  if (payload.createdAt !== envelope.createdAt || payload.appVersion !== envelope.appVersion) {
    throw new ProfileBackupError('BACKUP_INVALID')
  }
  return payload
}

/** Дата и версия из конверта без расшифровки: только метаданные, без секретов. */
export function profileBackupEnvelopeInfo(raw: string): { createdAt: string; appVersion: string } {
  const envelope = parseEnvelope(raw)
  return { createdAt: envelope.createdAt, appVersion: envelope.appVersion }
}
