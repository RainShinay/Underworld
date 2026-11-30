import http from 'node:http'
import crypto from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { mkdirSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'

const scryptAsync = promisify(crypto.scrypt)
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const VERSION = '1.0.0'
const TERMS_VERSION = '1.0'
const CONSENT_VERSION = '2026-11-29'
const MAX_BODY = 64 * 1024
const SESSION_DAYS = 30
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const EVENT_RE = /^[a-z][a-z0-9._-]{1,63}$/
const INSTALL_RE = /^[A-Za-z0-9-]{16,64}$/
const PII_KEYS = new Set([
  'email', 'password', 'token', 'key', 'license', 'secret', 'path', 'host', 'hostname',
  'url', 'domain', 'username', 'name', 'ip', 'address', 'phone', 'card', 'ssid', 'proxy'
])

function envInt(name, fallback) {
  const value = Number(process.env[name])
  return Number.isFinite(value) && value > 0 ? value : fallback
}

const config = {
  port: envInt('PORT', 8787),
  host: process.env.HOST || '127.0.0.1',
  dbPath: resolve(ROOT, process.env.DB_PATH || './data/underworld.db'),
  origins: (process.env.SITE_ORIGIN || '')
    .split(',')
    .map((origin) => origin.trim().replace(/\/$/, ''))
    .filter(Boolean),
  adminToken: process.env.ADMIN_TOKEN || '',
  privateKeyPath: process.env.LICENSE_PRIVATE_KEY_PATH || '',
  retentionDays: envInt('TELEMETRY_RETENTION_DAYS', 90)
}

mkdirSync(dirname(config.dbPath), { recursive: true })
const db = new DatabaseSync(config.dbPath)
db.exec('PRAGMA journal_mode = WAL')
db.exec('PRAGMA foreign_keys = ON')
db.exec('PRAGMA busy_timeout = 5000')
db.exec(
  'CREATE TABLE IF NOT EXISTS accounts (' +
  'id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE COLLATE NOCASE, name TEXT NOT NULL DEFAULT \'\', ' +
  'password_hash TEXT NOT NULL, password_salt TEXT NOT NULL, plan TEXT NOT NULL DEFAULT \'free\', ' +
  'plan_expires_at TEXT, terms_version TEXT NOT NULL, consent_version TEXT NOT NULL, ' +
  'consent_at TEXT NOT NULL, created_at TEXT NOT NULL);' +
  'CREATE TABLE IF NOT EXISTS sessions (' +
  'token_hash TEXT PRIMARY KEY, account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, ' +
  'created_at TEXT NOT NULL, expires_at TEXT NOT NULL, last_seen_at TEXT NOT NULL);' +
  'CREATE INDEX IF NOT EXISTS idx_sessions_account ON sessions(account_id);' +
  'CREATE INDEX IF NOT EXISTS idx_sessions_expiry ON sessions(expires_at);' +
  'CREATE TABLE IF NOT EXISTS telemetry_events (' +
  'id INTEGER PRIMARY KEY AUTOINCREMENT, install_id TEXT NOT NULL, event TEXT NOT NULL, ' +
  'app_version TEXT NOT NULL, os TEXT NOT NULL, arch TEXT NOT NULL, locale TEXT NOT NULL, ' +
  'props TEXT NOT NULL DEFAULT \'{}\', consent_version TEXT NOT NULL, created_at TEXT NOT NULL);' +
  'CREATE INDEX IF NOT EXISTS idx_telemetry_created ON telemetry_events(created_at);' +
  'CREATE INDEX IF NOT EXISTS idx_telemetry_install ON telemetry_events(install_id);' +
  'CREATE INDEX IF NOT EXISTS idx_telemetry_event ON telemetry_events(event);'
)

const q = {
  accountByEmail: db.prepare('SELECT * FROM accounts WHERE email = ?'),
  accountById: db.prepare('SELECT * FROM accounts WHERE id = ?'),
  insertAccount: db.prepare(
    'INSERT INTO accounts (id, email, name, password_hash, password_salt, terms_version, consent_version, consent_at, created_at) ' +
    'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
  ),
  updateName: db.prepare('UPDATE accounts SET name = ? WHERE id = ?'),
  updatePassword: db.prepare('UPDATE accounts SET password_hash = ?, password_salt = ? WHERE id = ?'),
  deleteAccount: db.prepare('DELETE FROM accounts WHERE id = ?'),
  insertSession: db.prepare(
    'INSERT INTO sessions (token_hash, account_id, created_at, expires_at, last_seen_at) VALUES (?, ?, ?, ?, ?)'
  ),
  sessionByHash: db.prepare('SELECT * FROM sessions WHERE token_hash = ?'),
  touchSession: db.prepare('UPDATE sessions SET last_seen_at = ? WHERE token_hash = ?'),
  deleteSession: db.prepare('DELETE FROM sessions WHERE token_hash = ?'),
  deleteOtherSessions: db.prepare('DELETE FROM sessions WHERE account_id = ? AND token_hash != ?'),
  sessionsByAccount: db.prepare(
    'SELECT token_hash, created_at, expires_at, last_seen_at FROM sessions ' +
    'WHERE account_id = ? AND expires_at > ? ORDER BY last_seen_at DESC'
  ),
  deleteSessionForAccount: db.prepare('DELETE FROM sessions WHERE token_hash = ? AND account_id = ?'),
  deleteExpiredSessions: db.prepare('DELETE FROM sessions WHERE expires_at <= ?'),
  insertEvent: db.prepare(
    'INSERT INTO telemetry_events (install_id, event, app_version, os, arch, locale, props, consent_version, created_at) ' +
    'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
  ),
  accountCount: db.prepare('SELECT COUNT(*) AS c FROM accounts'),
  newAccounts: db.prepare('SELECT COUNT(*) AS c FROM accounts WHERE created_at >= ?'),
  activeSessions: db.prepare('SELECT COUNT(*) AS c FROM sessions WHERE expires_at > ?'),
  installCount: db.prepare('SELECT COUNT(DISTINCT install_id) AS c FROM telemetry_events WHERE created_at >= ?'),
  eventCount: db.prepare('SELECT COUNT(*) AS c FROM telemetry_events WHERE created_at >= ?'),
  daily: db.prepare(
    'SELECT substr(created_at, 1, 10) AS day, COUNT(DISTINCT install_id) AS installs, COUNT(*) AS events ' +
    'FROM telemetry_events WHERE created_at >= ? GROUP BY day ORDER BY day'
  ),
  topEvents: db.prepare(
    'SELECT event, COUNT(*) AS count FROM telemetry_events WHERE created_at >= ? ' +
    'GROUP BY event ORDER BY count DESC LIMIT 12'
  ),
  versions: db.prepare(
    'SELECT app_version AS version, COUNT(*) AS count FROM telemetry_events WHERE created_at >= ? ' +
    'GROUP BY app_version ORDER BY count DESC LIMIT 12'
  ),
  platforms: db.prepare(
    'SELECT os, arch, COUNT(*) AS count FROM telemetry_events WHERE created_at >= ? ' +
    'GROUP BY os, arch ORDER BY count DESC'
  )
}

let privateKey = null
if (config.privateKeyPath) {
  try {
    privateKey = crypto.createPrivateKey(readFileSync(resolve(ROOT, config.privateKeyPath)))
    if (privateKey.asymmetricKeyType !== 'ed25519') throw new Error('not Ed25519')
  } catch (error) {
    console.error('[license] cannot load private key:', error.message)
    privateKey = null
  }
}

class HttpError extends Error {
  constructor(status, code, message) {
    super(message)
    this.status = status
    this.code = code
  }
}

function send(res, status, payload, extra = {}) {
  const body = payload === undefined ? '' : JSON.stringify(payload)
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(body),
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'no-referrer',
    ...extra
  })
  res.end(body)
}

function fail(res, error) {
  if (error instanceof HttpError) {
    return send(res, error.status, { error: { code: error.code, message: error.message } })
  }
  console.error('[server] unhandled:', error)
  return send(res, 500, { error: { code: 'INTERNAL', message: 'Internal server error' } })
}

function applyCors(req, res) {
  const origin = req.headers.origin
  if (origin && config.origins.includes(origin)) {
    res.setHeader('access-control-allow-origin', origin)
    res.setHeader('vary', 'Origin')
    res.setHeader('access-control-allow-methods', 'GET,POST,PATCH,DELETE,OPTIONS')
    res.setHeader('access-control-allow-headers', 'content-type,authorization')
    res.setHeader('access-control-max-age', '600')
  }
  if (req.method === 'OPTIONS') {
    res.writeHead(204)
    res.end()
    return true
  }
  return false
}

async function readJson(req) {
  const type = String(req.headers['content-type'] || '')
  if (!type.includes('application/json')) {
    throw new HttpError(415, 'JSON_REQUIRED', 'Content-Type must be application/json')
  }
  return new Promise((resolve, reject) => {
    let size = 0
    const chunks = []
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > MAX_BODY) {
        reject(new HttpError(413, 'BODY_TOO_LARGE', 'Request body is too large'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      if (!chunks.length) return reject(new HttpError(400, 'EMPTY_BODY', 'Request body is required'))
      try {
        const value = JSON.parse(Buffer.concat(chunks).toString('utf8'))
        if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('not an object')
        resolve(value)
      } catch {
        reject(new HttpError(400, 'INVALID_JSON', 'Body must be a JSON object'))
      }
    })
    req.on('error', reject)
  })
}

function normalizeEmail(value) {
  if (typeof value !== 'string') throw new HttpError(400, 'INVALID_EMAIL', 'Email is required')
  const email = value.trim().toLowerCase()
  if (email.length < 5 || email.length > 254 || !EMAIL_RE.test(email)) {
    throw new HttpError(400, 'INVALID_EMAIL', 'Enter a valid email address')
  }
  return email
}

function normalizePassword(value) {
  if (typeof value !== 'string') throw new HttpError(400, 'INVALID_PASSWORD', 'Password is required')
  if (value.length < 10 || value.length > 200) {
    throw new HttpError(400, 'WEAK_PASSWORD', 'Password must be 10-200 characters')
  }
  return value
}

function normalizeName(value) {
  if (value === undefined || value === null) return ''
  if (typeof value !== 'string') throw new HttpError(400, 'INVALID_NAME', 'Name must be a string')
  return value.trim().replace(/\s+/g, ' ').slice(0, 60)
}

function sha256(value) {
  return crypto.createHash('sha256').update(value).digest('hex')
}

function nowIso() {
  return new Date().toISOString()
}

function publicAccount(row) {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    plan: row.plan,
    planExpiresAt: row.plan_expires_at,
    createdAt: row.created_at
  }
}

async function createSession(accountId) {
  const token = crypto.randomBytes(32).toString('base64url')
  const now = nowIso()
  const expires = new Date(Date.now() + SESSION_DAYS * 864e5).toISOString()
  q.insertSession.run(sha256(token), accountId, now, expires, now)
  return { token, expiresAt: expires }
}

async function requireAccount(req) {
  const header = String(req.headers.authorization || '')
  if (!header.startsWith('Bearer ')) throw new HttpError(401, 'AUTH_REQUIRED', 'Authorization required')
  const token = header.slice(7).trim()
  if (token.length < 20 || token.length > 200) throw new HttpError(401, 'INVALID_SESSION', 'Invalid session')
  const hash = sha256(token)
  const session = q.sessionByHash.get(hash)
  if (!session) throw new HttpError(401, 'INVALID_SESSION', 'Session is not valid')
  if (new Date(session.expires_at).getTime() <= Date.now()) {
    q.deleteSession.run(hash)
    throw new HttpError(401, 'SESSION_EXPIRED', 'Session expired')
  }
  const account = q.accountById.get(session.account_id)
  if (!account) throw new HttpError(401, 'INVALID_SESSION', 'Account no longer exists')
  q.touchSession.run(nowIso(), hash)
  return { account, tokenHash: hash }
}

function requireAdmin(req) {
  if (!config.adminToken) throw new HttpError(503, 'ADMIN_DISABLED', 'Admin API is disabled')
  const header = String(req.headers.authorization || '')
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : ''
  const a = Buffer.from(token)
  const b = Buffer.from(config.adminToken)
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    throw new HttpError(401, 'ADMIN_REQUIRED', 'Admin authorization required')
  }
}

// Rate limiting lives in memory. IP addresses are never written to the database.
const buckets = new Map()
function rateLimit(req, scope, limit, windowMs) {
  const ip = String(req.socket.remoteAddress || 'unknown')
  const key = scope + ':' + ip
  const now = Date.now()
  let bucket = buckets.get(key)
  if (!bucket || bucket.resetAt <= now) {
    bucket = { count: 0, resetAt: now + windowMs }
    buckets.set(key, bucket)
  }
  bucket.count += 1
  if (bucket.count > limit) {
    const retry = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000))
    throw new HttpError(429, 'RATE_LIMITED', 'Too many requests, retry in ' + retry + 's')
  }
}
setInterval(() => {
  const now = Date.now()
  for (const [key, bucket] of buckets) if (bucket.resetAt <= now) buckets.delete(key)
}, 60000).unref()

function validateTelemetry(body) {
  if (typeof body.installId !== 'string' || !INSTALL_RE.test(body.installId)) {
    throw new HttpError(400, 'INVALID_INSTALL_ID', 'installId is invalid')
  }
  if (typeof body.consentVersion !== 'string' || body.consentVersion !== CONSENT_VERSION) {
    throw new HttpError(400, 'CONSENT_VERSION', 'Unsupported consent version')
  }
  if (!Array.isArray(body.events) || body.events.length < 1 || body.events.length > 20) {
    throw new HttpError(400, 'INVALID_EVENTS', 'events must contain 1-20 items')
  }
  const events = body.events.map((event) => {
    if (!event || typeof event !== 'object' || Array.isArray(event)) {
      throw new HttpError(400, 'INVALID_EVENT', 'Each event must be an object')
    }
    if (typeof event.name !== 'string' || !EVENT_RE.test(event.name)) {
      throw new HttpError(400, 'INVALID_EVENT_NAME', 'Event name is invalid')
    }
    const appVersion = typeof event.appVersion === 'string' ? event.appVersion.slice(0, 32) : 'unknown'
    const os = ['windows', 'macos', 'linux'].includes(event.os) ? event.os : 'other'
    const arch = ['x64', 'arm64'].includes(event.arch) ? event.arch : 'other'
    const locale = typeof event.locale === 'string' ? event.locale.slice(0, 12) : 'unknown'
    const props = {}
    if (event.props !== undefined) {
      if (!event.props || typeof event.props !== 'object' || Array.isArray(event.props)) {
        throw new HttpError(400, 'INVALID_PROPS', 'props must be an object')
      }
      const entries = Object.entries(event.props)
      if (entries.length > 20) throw new HttpError(400, 'TOO_MANY_PROPS', 'props has too many keys')
      for (const [key, value] of entries) {
        const k = key.toLowerCase()
        if (PII_KEYS.has(k) || k.includes('email') || k.includes('password') || k.includes('token')) {
          throw new HttpError(400, 'PII_REJECTED', 'props contains a disallowed field')
        }
        if (typeof value === 'string') props[key] = value.slice(0, 200)
        else if (typeof value === 'number' && Number.isFinite(value)) props[key] = value
        else if (typeof value === 'boolean') props[key] = value
        else throw new HttpError(400, 'INVALID_PROP_VALUE', 'props values must be strings, numbers or booleans')
      }
    }
    return { name: event.name, appVersion, os, arch, locale, props: JSON.stringify(props) }
  })
  return { installId: body.installId, events }
}

async function route(req, res) {
  const url = new URL(req.url || '/', 'http://localhost')
  const path = url.pathname.replace(/\/+$/, '') || '/'
  const method = req.method || 'GET'

  if (path === '/api/health' && method === 'GET') {
    return send(res, 200, { ok: true, service: 'underworld-api', version: VERSION, uptime: Math.round(process.uptime()) })
  }

  if (path === '/api/auth/register' && method === 'POST') {
    rateLimit(req, 'register', 5, 15 * 60000)
    const body = await readJson(req)
    const email = normalizeEmail(body.email)
    const password = normalizePassword(body.password)
    const name = normalizeName(body.name)
    if (body.acceptTerms !== true) throw new HttpError(400, 'TERMS_REQUIRED', 'Terms must be accepted')
    if (q.accountByEmail.get(email)) throw new HttpError(409, 'EMAIL_TAKEN', 'Account with this email already exists')
    const salt = crypto.randomBytes(16).toString('hex')
    const hash = (await scryptAsync(password, salt, 64)).toString('hex')
    const id = crypto.randomUUID()
    const now = nowIso()
    q.insertAccount.run(id, email, name, hash, salt, TERMS_VERSION, CONSENT_VERSION, now, now)
    const session = await createSession(id)
    return send(res, 201, { account: publicAccount(q.accountById.get(id)), ...session })
  }

  if (path === '/api/auth/login' && method === 'POST') {
    rateLimit(req, 'login', 12, 15 * 60000)
    const body = await readJson(req)
    const email = normalizeEmail(body.email)
    const password = normalizePassword(body.password)
    const account = q.accountByEmail.get(email)
    if (!account) throw new HttpError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect')
    const expected = Buffer.from(account.password_hash, 'hex')
    const actual = await scryptAsync(password, account.password_salt, 64)
    if (expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) {
      throw new HttpError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect')
    }
    q.deleteExpiredSessions.run(nowIso())
    const session = await createSession(account.id)
    return send(res, 200, { account: publicAccount(account), ...session })
  }

  if (path === '/api/auth/me' && method === 'GET') {
    const { account } = await requireAccount(req)
    return send(res, 200, { account: publicAccount(account) })
  }

  if (path === '/api/auth/logout' && method === 'POST') {
    const { tokenHash } = await requireAccount(req)
    q.deleteSession.run(tokenHash)
    return send(res, 200, { ok: true })
  }

  if (path === '/api/auth/sessions' && method === 'GET') {
    const { account, tokenHash } = await requireAccount(req)
    const rows = q.sessionsByAccount.all(account.id, nowIso())
    return send(res, 200, {
      sessions: rows.map((row) => ({
        id: row.token_hash,
        createdAt: row.created_at,
        lastSeenAt: row.last_seen_at,
        expiresAt: row.expires_at,
        current: row.token_hash === tokenHash
      }))
    })
  }

  if (path === '/api/auth/sessions' && method === 'DELETE') {
    const { account, tokenHash } = await requireAccount(req)
    const result = q.deleteOtherSessions.run(account.id, tokenHash)
    return send(res, 200, { ok: true, removed: Number(result.changes || 0) })
  }

  const sessionMatch = /^\/api\/auth\/sessions\/([a-f0-9]{64})$/.exec(path)
  if (sessionMatch && method === 'DELETE') {
    const { account, tokenHash } = await requireAccount(req)
    const target = sessionMatch[1]
    if (target === tokenHash) throw new HttpError(400, 'CURRENT_SESSION', 'Current session cannot be revoked here')
    const result = q.deleteSessionForAccount.run(target, account.id)
    if (!Number(result.changes || 0)) throw new HttpError(404, 'SESSION_NOT_FOUND', 'Session not found')
    return send(res, 200, { ok: true })
  }

  if (path === '/api/auth/profile' && method === 'PATCH') {
    const { account } = await requireAccount(req)
    const body = await readJson(req)
    const name = normalizeName(body.name)
    q.updateName.run(name, account.id)
    return send(res, 200, { account: publicAccount(q.accountById.get(account.id)) })
  }

  if (path === '/api/auth/password' && method === 'POST') {
    rateLimit(req, 'password', 6, 15 * 60000)
    const { account, tokenHash } = await requireAccount(req)
    const body = await readJson(req)
    const currentPassword = normalizePassword(body.currentPassword)
    const newPassword = normalizePassword(body.newPassword)
    const expected = Buffer.from(account.password_hash, 'hex')
    const actual = await scryptAsync(currentPassword, account.password_salt, 64)
    if (expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) {
      throw new HttpError(401, 'INVALID_CREDENTIALS', 'Current password is incorrect')
    }
    if (currentPassword === newPassword) throw new HttpError(400, 'SAME_PASSWORD', 'New password must be different')
    const salt = crypto.randomBytes(16).toString('hex')
    const hash = (await scryptAsync(newPassword, salt, 64)).toString('hex')
    q.updatePassword.run(hash, salt, account.id)
    q.deleteOtherSessions.run(account.id, tokenHash)
    return send(res, 200, { ok: true })
  }

  if (path === '/api/auth/account' && method === 'DELETE') {
    const { account } = await requireAccount(req)
    const body = await readJson(req)
    const password = normalizePassword(body.password)
    const expected = Buffer.from(account.password_hash, 'hex')
    const actual = await scryptAsync(password, account.password_salt, 64)
    if (expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) {
      throw new HttpError(401, 'INVALID_CREDENTIALS', 'Password is incorrect')
    }
    q.deleteAccount.run(account.id)
    return send(res, 200, { ok: true })
  }

  if (path === '/api/telemetry' && method === 'POST') {
    rateLimit(req, 'telemetry', 120, 60000)
    const body = await readJson(req)
    const { installId, events } = validateTelemetry(body)
    const now = nowIso()
    db.exec('BEGIN')
    try {
      for (const event of events) {
        q.insertEvent.run(
          installId, event.name, event.appVersion, event.os, event.arch,
          event.locale, event.props, CONSENT_VERSION, now
        )
      }
      db.exec('COMMIT')
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
    return send(res, 202, { accepted: events.length, consentVersion: CONSENT_VERSION })
  }

  if (path === '/api/telemetry/consent' && method === 'GET') {
    return send(res, 200, {
      version: CONSENT_VERSION,
      fields: ['installId', 'event', 'appVersion', 'os', 'arch', 'locale', 'props', 'createdAt'],
      forbidden: ['email', 'license', 'config', 'hosts', 'traffic', 'ip']
    })
  }

  if (path === '/api/admin/stats' && method === 'GET') {
    requireAdmin(req)
    const since30 = new Date(Date.now() - 30 * 864e5).toISOString()
    const since7 = new Date(Date.now() - 7 * 864e5).toISOString()
    const since24 = new Date(Date.now() - 864e5).toISOString()
    return send(res, 200, {
      generatedAt: nowIso(),
      accounts: {
        total: q.accountCount.get().c,
        new7d: q.newAccounts.get(since7).c,
        activeSessions: q.activeSessions.get(nowIso()).c
      },
      telemetry: {
        installs30d: q.installCount.get(since30).c,
        events24h: q.eventCount.get(since24).c,
        daily: q.daily.all(since30),
        topEvents: q.topEvents.all(since30),
        versions: q.versions.all(since30),
        platforms: q.platforms.all(since30)
      }
    })
  }

  if (path === '/api/admin/licenses' && method === 'POST') {
    requireAdmin(req)
    if (!privateKey) throw new HttpError(503, 'LICENSE_KEY_MISSING', 'LICENSE_PRIVATE_KEY_PATH is not configured')
    const body = await readJson(req)
    const email = normalizeEmail(body.email)
    const days = Number(body.days)
    if (!Number.isFinite(days) || days < 1 || days > 3650) {
      throw new HttpError(400, 'INVALID_DAYS', 'days must be between 1 and 3650')
    }
    const features = Array.isArray(body.features)
      ? body.features.filter((f) => typeof f === 'string' && /^[a-z0-9-]{2,40}$/.test(f)).slice(0, 12)
      : ['warp-auto', 'diagnostics-export', 'early']
    const payload = {
      v: 1,
      plan: 'pro',
      email,
      issuedAt: Date.now(),
      expiresAt: Date.now() + days * 864e5,
      features
    }
    const raw = Buffer.from(JSON.stringify(payload))
    const signature = crypto.sign(null, raw, privateKey)
    const key = 'UW1.' + raw.toString('base64url') + '.' + signature.toString('base64url')
    return send(res, 201, { key, payload })
  }

  if (path === '/api/admin/retention' && method === 'POST') {
    requireAdmin(req)
    const cutoff = new Date(Date.now() - config.retentionDays * 864e5).toISOString()
    const info = db.prepare('DELETE FROM telemetry_events WHERE created_at < ?').run(cutoff)
    return send(res, 200, { deleted: Number(info.changes), cutoff, retentionDays: config.retentionDays })
  }

  throw new HttpError(404, 'NOT_FOUND', 'Route not found')
}

const server = http.createServer(async (req, res) => {
  const started = Date.now()
  try {
    if (applyCors(req, res)) return
    await route(req, res)
  } catch (error) {
    fail(res, error)
  } finally {
    const url = (req.url || '/').split('?')[0]
    console.log(req.method, url, res.statusCode, (Date.now() - started) + 'ms')
  }
})

server.listen(config.port, config.host, () => {
  console.log('[underworld-api] v' + VERSION + ' listening on http://' + config.host + ':' + config.port)
  console.log('[underworld-api] db:', config.dbPath)
  if (!config.adminToken) console.warn('[underworld-api] ADMIN_TOKEN is empty - admin API disabled')
  if (!privateKey) console.warn('[underworld-api] license signing disabled - set LICENSE_PRIVATE_KEY_PATH')
  try {
    q.deleteExpiredSessions.run(nowIso())
    const cutoff = new Date(Date.now() - config.retentionDays * 864e5).toISOString()
    const info = db.prepare('DELETE FROM telemetry_events WHERE created_at < ?').run(cutoff)
    if (Number(info.changes) > 0) console.log('[underworld-api] retention removed', info.changes, 'events')
  } catch (error) {
    console.error('[underworld-api] cleanup failed:', error.message)
  }
})

function shutdown(signal) {
  console.log('[underworld-api]', signal, '- shutting down')
  server.close(() => {
    try { db.close() } catch {}
    process.exit(0)
  })
  setTimeout(() => process.exit(1), 5000).unref()
}
process.on('SIGINT', () => shutdown('SIGINT'))
process.on('SIGTERM', () => shutdown('SIGTERM'))
