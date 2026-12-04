import http from 'node:http'
import crypto from 'node:crypto'
import net from 'node:net'
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { createStorage } from './storage.mjs'

const scryptAsync = promisify(crypto.scrypt)
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const SITE_ROOT = [
  process.env.UNDERWORLD_SITE_ROOT,
  resolve(ROOT, '..', 'site'),
  resolve(ROOT, '..', '..', 'Underworld-site'),
].find((candidate) => candidate && existsSync(candidate)) || ''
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
  databaseUrl: String(process.env.SUPABASE_DB_URL || process.env.DATABASE_URL || '').trim(),
  dbSchema: String(process.env.SUPABASE_DB_SCHEMA || 'underworld').trim(),
  dbAutoMigrate: process.env.SUPABASE_AUTO_MIGRATE !== '0',
  dbSsl: process.env.SUPABASE_DB_SSL !== '0',
  dbPoolSize: envInt('DB_POOL_SIZE', 10),
  origins: (process.env.SITE_ORIGIN || '')
    .split(',')
    .map((origin) => origin.trim().replace(/\/$/, ''))
    .filter(Boolean),
  adminToken: process.env.ADMIN_TOKEN || '',
  telegramSupport: (() => {
    const handle = String(process.env.TELEGRAM_SUPPORT || '').trim().replace(/^@/, '')
    return /^[A-Za-z0-9_]{5,32}$/.test(handle) ? handle : ''
  })(),
  publicSiteUrl: String(process.env.PUBLIC_SITE_URL || '').trim().replace(/\/$/, ''),
 emailFrom: String(process.env.EMAIL_FROM || 'Underworld <no-reply@underworld.app>').trim(),
 resendKey: String(process.env.RESEND_API_KEY || '').trim(),
 emailCodePepper: String(process.env.EMAIL_CODE_PEPPER || '').trim(),
 // Одноразовые коды в ответе API допустимы только локально: на Vercel и в
 // production-сборке флаг игнорируется, даже если переменную забыли убрать.
 authDevCodes: process.env.AUTH_DEV_CODES === '1' && process.env.NODE_ENV !== 'production' && process.env.VERCEL !== '1',
  privateKeyPath: process.env.LICENSE_PRIVATE_KEY_PATH || '',
 // Vercel: PEM передаём через секретную переменную, без файла в бандле.
 privateKey: process.env.LICENSE_PRIVATE_KEY || '',
  keyPepper: process.env.LICENSE_KEY_PEPPER || '',
  retentionDays: envInt('TELEMETRY_RETENTION_DAYS', 90),
  diagnosticsRetentionDays: Math.min(365, envInt('DIAGNOSTICS_RETENTION_DAYS', 180)),
  profileBackupRetentionDays: Math.min(365, envInt('PROFILE_BACKUP_RETENTION_DAYS', 90)),
  licenseRetentionDays: envInt('LICENSE_RETENTION_DAYS', 365),
  auditRetentionDays: envInt('ADMIN_AUDIT_RETENTION_DAYS', 730),
  trustProxy: process.env.TRUST_PROXY === '1'
}

if (!config.databaseUrl) mkdirSync(dirname(config.dbPath), { recursive: true })
const db = await createStorage(config)
if (db.kind === 'sqlite') {
await db.exec('PRAGMA journal_mode = WAL')
await db.exec('PRAGMA foreign_keys = ON')
await db.exec('PRAGMA busy_timeout = 5000')
await db.exec(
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
  'CREATE INDEX IF NOT EXISTS idx_telemetry_event ON telemetry_events(event);' +
  'CREATE TABLE IF NOT EXISTS products (' +
  'id TEXT PRIMARY KEY, name TEXT NOT NULL, term_days INTEGER NOT NULL, ' +
  'max_activations INTEGER NOT NULL, price_rub INTEGER NOT NULL, ' +
  'features TEXT NOT NULL DEFAULT \'[]\', active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL);' +
  'CREATE TABLE IF NOT EXISTS license_keys (' +
  'id TEXT PRIMARY KEY, key_hash TEXT NOT NULL UNIQUE, prefix TEXT NOT NULL, last4 TEXT NOT NULL, ' +
  'product_id TEXT REFERENCES products(id), term_days INTEGER NOT NULL, max_activations INTEGER NOT NULL, ' +
  'features TEXT NOT NULL DEFAULT \'[]\', email TEXT, note TEXT, status TEXT NOT NULL DEFAULT \'active\', ' +
  'issued_at TEXT NOT NULL, expires_at TEXT NOT NULL, revoked_at TEXT, revoked_reason TEXT, ' +
  'created_by TEXT NOT NULL, order_id TEXT);' +
  'CREATE INDEX IF NOT EXISTS idx_keys_issued ON license_keys(issued_at);' +
  'CREATE INDEX IF NOT EXISTS idx_keys_email ON license_keys(email);' +
  'CREATE TABLE IF NOT EXISTS license_activations (' +
  'id INTEGER PRIMARY KEY AUTOINCREMENT, key_id TEXT NOT NULL REFERENCES license_keys(id) ON DELETE CASCADE, ' +
  'device_hash TEXT NOT NULL, device_label TEXT, activated_at TEXT NOT NULL, last_seen_at TEXT NOT NULL, ' +
  'deactivated_at TEXT, UNIQUE(key_id, device_hash));' +
  'CREATE INDEX IF NOT EXISTS idx_activations_key ON license_activations(key_id);' +
  'CREATE TABLE IF NOT EXISTS license_events (' +
  'id INTEGER PRIMARY KEY AUTOINCREMENT, key_id TEXT REFERENCES license_keys(id) ON DELETE CASCADE, ' +
  'action TEXT NOT NULL, actor TEXT NOT NULL, detail TEXT, created_at TEXT NOT NULL);' +
  'CREATE INDEX IF NOT EXISTS idx_license_events_key ON license_events(key_id);' +
  'CREATE TABLE IF NOT EXISTS admin_audit (' +
  'id INTEGER PRIMARY KEY AUTOINCREMENT, actor TEXT NOT NULL, action TEXT NOT NULL, target TEXT, ' +
  'detail TEXT, ip_hash TEXT, created_at TEXT NOT NULL);' +
  'CREATE INDEX IF NOT EXISTS idx_audit_created ON admin_audit(created_at);' +
 'CREATE TABLE IF NOT EXISTS rate_limits (' +
 'bucket TEXT NOT NULL, window_start INTEGER NOT NULL, count INTEGER NOT NULL, ' +
 'PRIMARY KEY (bucket, window_start));' +
 'CREATE INDEX IF NOT EXISTS idx_rate_limits_window ON rate_limits(window_start);' +
  'CREATE TABLE IF NOT EXISTS orders (' +
  'id TEXT PRIMARY KEY, product_id TEXT REFERENCES products(id), telegram TEXT, email TEXT, ' +
  'amount_rub INTEGER NOT NULL, status TEXT NOT NULL, note TEXT, admin_note TEXT, ' +
  'license_key_id TEXT REFERENCES license_keys(id) ON DELETE SET NULL, ' +
  'created_at TEXT NOT NULL, updated_at TEXT NOT NULL, paid_at TEXT, issued_at TEXT);' +
  'CREATE INDEX IF NOT EXISTS idx_orders_created ON orders(created_at);' +
  'CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);' +
  'CREATE INDEX IF NOT EXISTS idx_orders_telegram ON orders(telegram);'
)
await db.exec(
 'CREATE TABLE IF NOT EXISTS email_codes (' +
 'id TEXT PRIMARY KEY, email TEXT NOT NULL, code_hash TEXT NOT NULL, ' +
 'attempts INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, expires_at TEXT NOT NULL, ' +
 'consumed_at TEXT);' +
 'CREATE INDEX IF NOT EXISTS idx_email_codes_email ON email_codes(email, created_at);' +
 'CREATE TABLE IF NOT EXISTS device_authorizations (' +
 'id TEXT PRIMARY KEY, device_code_hash TEXT NOT NULL UNIQUE, user_code TEXT NOT NULL UNIQUE, ' +
 'device_id TEXT, device_label TEXT, status TEXT NOT NULL DEFAULT \'pending\', ' +
 'account_id TEXT REFERENCES accounts(id) ON DELETE CASCADE, created_at TEXT NOT NULL, ' +
 'expires_at TEXT NOT NULL, approved_at TEXT, consumed_at TEXT);' +
 'CREATE INDEX IF NOT EXISTS idx_device_auth_expiry ON device_authorizations(expires_at);' +
  'CREATE TABLE IF NOT EXISTS diagnostics_runs (' +
  'account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, id TEXT NOT NULL, ' +
  'app_version TEXT NOT NULL, created_at TEXT NOT NULL, took_ms INTEGER, total INTEGER NOT NULL, ' +
  'ok_count INTEGER NOT NULL, warn_count INTEGER NOT NULL, fail_count INTEGER NOT NULL, ' +
  'issues TEXT NOT NULL DEFAULT \'[]\', received_at TEXT NOT NULL, ' +
  'PRIMARY KEY(account_id, id));' +
  'CREATE INDEX IF NOT EXISTS idx_diagnostics_runs_account ON diagnostics_runs(account_id, created_at);' +
  'CREATE TABLE IF NOT EXISTS profile_backups (' +
  'account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, id TEXT NOT NULL, ' +
  'app_version TEXT NOT NULL, created_at TEXT NOT NULL, bytes INTEGER NOT NULL, ' +
  'envelope TEXT NOT NULL, received_at TEXT NOT NULL, ' +
  'PRIMARY KEY(account_id, id));' +
  'CREATE INDEX IF NOT EXISTS idx_profile_backups_account ON profile_backups(account_id, created_at);'
)
}

async function ensureColumn(table, column, definition) {
 const columns = await db.prepare('PRAGMA table_info(' + table + ')').all()
 if (!columns.some((item) => item.name === column)) {
 await db.exec('ALTER TABLE ' + table + ' ADD COLUMN ' + column + ' ' + definition)
 }
}
if (db.kind === 'sqlite') {
await ensureColumn('license_keys', 'account_id', 'TEXT REFERENCES accounts(id) ON DELETE SET NULL')
await ensureColumn('license_activations', 'blocked_at', 'TEXT')
await ensureColumn('license_activations', 'blocked_reason', 'TEXT')
await ensureColumn('accounts', 'telemetry_opt_in', 'INTEGER NOT NULL DEFAULT 0')
await ensureColumn('accounts', 'telemetry_updated_at', 'TEXT')
await ensureColumn('accounts', 'trial_started_at', 'TEXT')
await ensureColumn('sessions', 'client_label', 'TEXT')
await db.exec('CREATE INDEX IF NOT EXISTS idx_keys_account ON license_keys(account_id)')
await db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_keys_order_unique ON license_keys(order_id) WHERE order_id IS NOT NULL')
}

// Возможности тарифа. Коды стабильны: их читают Android, сайт и будущий
// Windows-клиент. Лейблы живут на клиентах, чтобы API оставался языконезависимым.
const FREE_FEATURES = [
 'core', 'warp', 'zapret', 'telegram-ws', 'diagnostics-basic', 'games-catalog'
]
const PRO_FEATURES = [
 ...FREE_FEATURES, 'warp-auto', 'diagnostics-export', 'profiles-sync',
 'diagnostics-history', 'games-route', 'games-ping', 'multi-device',
 'priority-support', 'early-access'
]

// Публичный каталог — матрица «срок × устройства». Это не 15 отдельных
// лендингов, а один набор SKU, который админка показывает как сетку.
const PRODUCT_SEED = [
  // Шаг цены за дополнительное устройство: 100 / 200 / 300 / 500 ₽.
  [1, 30, 299], [2, 30, 399], [3, 30, 499], [4, 30, 599], [5, 30, 699],
  [1, 90, 749], [2, 90, 949], [3, 90, 1149], [4, 90, 1349], [5, 90, 1549],
  [1, 365, 2490], [2, 365, 2790], [3, 365, 3090], [4, 365, 3390], [5, 365, 3690],
  [1, 3650, 5990], [2, 3650, 6490], [3, 3650, 6990], [4, 3650, 7490], [5, 3650, 7990]
]
const TERM_LABEL = new Map([[30, '30 дней'], [60, '60 дней'], [90, '90 дней'], [365, '365 дней'], [3650, '10 лет']])
const seedProduct = db.prepare(
  'INSERT INTO products (id, name, term_days, max_activations, price_rub, features, active, created_at) ' +
  'VALUES (?, ?, ?, ?, ?, ?, 1, ?) ' +
  'ON CONFLICT(id) DO UPDATE SET name = excluded.name, term_days = excluded.term_days, ' +
  'max_activations = excluded.max_activations, price_rub = excluded.price_rub, ' +
  'features = excluded.features, active = 1'
)
for (const [devices, days, price] of PRODUCT_SEED) {
  const id = 'pro-' + days + '-' + devices
  seedProduct.run(
    id,
    'Pro · ' + TERM_LABEL.get(days) + ' · ' + devices + (devices === 1 ? ' устройство' : ' устройства'),
    days,
    devices,
    price,
    JSON.stringify(PRO_FEATURES),
    nowIso()
  )
}
// 60-дневная линейка больше не продаётся, но старые ключи на неё ссылаются.
await db.prepare("UPDATE products SET active = 0 WHERE term_days NOT IN (30, 90, 365, 3650)").run()

// Каталог для вкладки «Игры». Ping — это TCP RTT до публичного сервиса игры,
// а не до игрового матча. Так мы не притворяемся ExitLag: туннелирование
// маршрутов появится отдельно и будет честно помечено в интерфейсе.
const GAME_CATALOG = [
 { id: 'cs2', name: 'Counter-Strike 2', genre: 'Тактический шутер', probe: { host: 'steamcommunity.com', port: 443 }, accent: '#f3a43b' },
 { id: 'dota2', name: 'Dota 2', genre: 'MOBA', probe: { host: 'steamcommunity.com', port: 443 }, accent: '#d94a3a' },
 { id: 'valorant', name: 'VALORANT', genre: 'Тактический шутер', probe: { host: 'valorant.com', port: 443 }, accent: '#ff4655' },
 { id: 'fortnite', name: 'Fortnite', genre: 'Battle Royale', probe: { host: 'epicgames.com', port: 443 }, accent: '#8b5cf6' },
 { id: 'apex', name: 'Apex Legends', genre: 'Battle Royale', probe: { host: 'ea.com', port: 443 }, accent: '#e14b4b' },
 { id: 'minecraft', name: 'Minecraft', genre: 'Песочница', probe: { host: 'mc.hypixel.net', port: 25565 }, accent: '#63b55b' },
 { id: 'roblox', name: 'Roblox', genre: 'Платформа', probe: { host: 'www.roblox.com', port: 443 }, accent: '#e84a4a' },
 { id: 'gta', name: 'GTA Online', genre: 'Экшен', probe: { host: 'socialclub.rockstargames.com', port: 443 }, accent: '#f0b429' },
 { id: 'tarkov', name: 'Escape from Tarkov', genre: 'Хардкорный шутер', probe: { host: 'www.escapefromtarkov.com', port: 443 }, accent: '#9ca3af' },
 { id: 'warface', name: 'Warface', genre: 'Шутер', probe: { host: 'wf.mail.ru', port: 443 }, accent: '#ef4444' },
 { id: 'lol', name: 'League of Legends', genre: 'MOBA', probe: { host: 'www.leagueoflegends.com', port: 443 }, accent: '#0bc6e3' },
 { id: 'pubg', name: 'PUBG: BATTLEGROUNDS', genre: 'Battle Royale', probe: { host: 'www.pubg.com', port: 443 }, accent: '#f2a900' },
 { id: 'overwatch', name: 'Overwatch 2', genre: 'Шутер', probe: { host: 'overwatch.blizzard.com', port: 443 }, accent: '#f99e1a' },
 { id: 'cod', name: 'Call of Duty', genre: 'Шутер', probe: { host: 'www.callofduty.com', port: 443 }, accent: '#b8b8b8' },
 { id: 'r6', name: 'Rainbow Six Siege', genre: 'Тактический шутер', probe: { host: 'www.ubisoft.com', port: 443 }, accent: '#6f8fa8' },
 { id: 'rust', name: 'Rust', genre: 'Выживание', probe: { host: 'rust.facepunch.com', port: 443 }, accent: '#cd412b' },
 { id: 'wot', name: 'World of Tanks', genre: 'Танковый шутер', probe: { host: 'worldoftanks.com', port: 443 }, accent: '#c9a227' },
 { id: 'destiny2', name: 'Destiny 2', genre: 'Шутер', probe: { host: 'www.bungie.net', port: 443 }, accent: '#66b0e8' },
 { id: 'rocketleague', name: 'Rocket League', genre: 'Спорт', probe: { host: 'www.rocketleague.com', port: 443 }, accent: '#4a90e2' },
 { id: 'dbd', name: 'Dead by Daylight', genre: 'Хоррор', probe: { host: 'deadbydaylight.com', port: 443 }, accent: '#b03a2e' },
 { id: 'helldivers2', name: 'Helldivers 2', genre: 'Кооперативный шутер', probe: { host: 'www.arrowheadgamestudios.com', port: 443 }, accent: '#e5c07b' },
 { id: 'diablo4', name: 'Diablo IV', genre: 'Action RPG', probe: { host: 'diablo4.blizzard.com', port: 443 }, accent: '#8b1e1e' },
 { id: 'wow', name: 'World of Warcraft', genre: 'MMORPG', probe: { host: 'worldofwarcraft.blizzard.com', port: 443 }, accent: '#f0b429' },
 { id: 'ffxiv', name: 'Final Fantasy XIV', genre: 'MMORPG', probe: { host: 'www.finalfantasyxiv.com', port: 443 }, accent: '#b48cff' },
 { id: 'poe2', name: 'Path of Exile 2', genre: 'Action RPG', probe: { host: 'www.pathofexile.com', port: 443 }, accent: '#af7c4f' },
 { id: 'arenabreakout', name: 'Arena Breakout', genre: 'Extraction-шутер', probe: { host: 'www.arenabreakout.com', port: 443 }, accent: '#d4af37' },
 { id: 'crossfire', name: 'CrossFire', genre: 'Шутер', probe: { host: 'crossfire.z8games.com', port: 443 }, accent: '#e74c3c' },
 { id: 'mobilelegends', name: 'Mobile Legends', genre: 'MOBA', probe: { host: 'www.mobilelegends.com', port: 443 }, accent: '#2f80ed' },
 { id: 'freefire', name: 'Free Fire', genre: 'Battle Royale', probe: { host: 'ff.garena.com', port: 443 }, accent: '#ff6b00' },
 { id: 'genshin', name: 'Genshin Impact', genre: 'Action RPG', probe: { host: 'genshin.hoyoverse.com', port: 443 }, accent: '#c9b37e' },
 { id: 'honkai', name: 'Honkai: Star Rail', genre: 'RPG', probe: { host: 'hsr.hoyoverse.com', port: 443 }, accent: '#9ad7f5' },
 { id: 'eafc', name: 'EA Sports FC', genre: 'Спорт', probe: { host: 'www.ea.com', port: 443 }, accent: '#2f7d32' },
 { id: 'bf', name: 'Battlefield', genre: 'Шутер', probe: { host: 'www.battlefield.com', port: 443 }, accent: '#6b7a8f' },
 { id: 'halo', name: 'Halo Infinite', genre: 'Шутер', probe: { host: 'www.halowaypoint.com', port: 443 }, accent: '#6c8cd5' },
 { id: 'splitgate2', name: 'Splitgate 2', genre: 'Шутер', probe: { host: 'www.splitgate.com', port: 443 }, accent: '#00c2a8' },
 { id: 'tf2', name: 'Team Fortress 2', genre: 'Шутер', probe: { host: 'www.teamfortress.com', port: 443 }, accent: '#d9822b' },
 { id: 'amongus', name: 'Among Us', genre: 'Социальная', probe: { host: 'www.innersloth.com', port: 443 }, accent: '#e5484d' },
 { id: 'terraria', name: 'Terraria', genre: 'Песочница', probe: { host: 'terraria.org', port: 443 }, accent: '#55a630' },
 { id: 'stardew', name: 'Stardew Valley', genre: 'Симулятор', probe: { host: 'www.stardewvalley.net', port: 443 }, accent: '#f2c14e' },
 { id: 'warframe', name: 'Warframe', genre: 'Шутер', probe: { host: 'www.warframe.com', port: 443 }, accent: '#d0d0d0' },
 { id: 'warzone', name: 'Call of Duty: Warzone', genre: 'Battle Royale', probe: { host: 'www.callofduty.com', port: 443 }, accent: '#5a9e6f' },
 { id: 'steam', name: 'Steam', genre: 'Платформа', probe: { host: 'store.steampowered.com', port: 443 }, accent: '#66c0f4' }
]

const GAME_ROUTES = [
 { id: 'eu', label: 'Европа', status: 'planned', note: 'Франкфурт · Амстердам' },
 { id: 'ru', label: 'Россия', status: 'planned', note: 'Москва · Санкт-Петербург' },
 { id: 'us', label: 'США', status: 'planned', note: 'Нью-Йорк' }
]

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
    'INSERT INTO sessions (token_hash, account_id, created_at, expires_at, last_seen_at, client_label) VALUES (?, ?, ?, ?, ?, ?)'
  ),
  sessionByHash: db.prepare('SELECT * FROM sessions WHERE token_hash = ?'),
  touchSession: db.prepare('UPDATE sessions SET last_seen_at = ? WHERE token_hash = ?'),
  deleteSession: db.prepare('DELETE FROM sessions WHERE token_hash = ?'),
  deleteOtherSessions: db.prepare('DELETE FROM sessions WHERE account_id = ? AND token_hash != ?'),
  sessionsByAccount: db.prepare(
    'SELECT token_hash, created_at, expires_at, last_seen_at, client_label FROM sessions ' +
    'WHERE account_id = ? AND expires_at > ? ORDER BY last_seen_at DESC'
  ),
  deleteSessionForAccount: db.prepare('DELETE FROM sessions WHERE token_hash = ? AND account_id = ?'),
  deleteExpiredSessions: db.prepare('DELETE FROM sessions WHERE expires_at <= ?'),
 activeLicensesByAccount: db.prepare(
 "SELECT * FROM license_keys WHERE account_id = ? AND status = 'active' AND revoked_at IS NULL AND expires_at > ? ORDER BY expires_at DESC"
 ),
 ordersByEmail: db.prepare('SELECT * FROM orders WHERE email = ? ORDER BY created_at DESC LIMIT 20'),
 updatePrivacy: db.prepare('UPDATE accounts SET telemetry_opt_in = ?, telemetry_updated_at = ? WHERE id = ?'),
 startTrial: db.prepare("UPDATE accounts SET plan = 'pro', plan_expires_at = ?, trial_started_at = ? WHERE id = ?"),
 insertEmailCode: db.prepare(
 'INSERT INTO email_codes (id, email, code_hash, created_at, expires_at) VALUES (?, ?, ?, ?, ?)'
 ),
 latestEmailCode: db.prepare(
 'SELECT * FROM email_codes WHERE email = ? AND consumed_at IS NULL ORDER BY created_at DESC LIMIT 1'
 ),
 countEmailCodesSince: db.prepare('SELECT COUNT(*) AS c FROM email_codes WHERE email = ? AND created_at >= ?'),
 incrementEmailCodeAttempts: db.prepare('UPDATE email_codes SET attempts = attempts + 1 WHERE id = ?'),
 consumeEmailCode: db.prepare('UPDATE email_codes SET consumed_at = ? WHERE id = ? AND consumed_at IS NULL'),
 deleteExpiredEmailCodes: db.prepare('DELETE FROM email_codes WHERE expires_at <= ? OR consumed_at IS NOT NULL'),
 insertDeviceAuth: db.prepare(
 'INSERT INTO device_authorizations (id, device_code_hash, user_code, device_id, device_label, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
 ),
 deviceAuthByHash: db.prepare('SELECT * FROM device_authorizations WHERE device_code_hash = ?'),
 deviceAuthByUserCode: db.prepare('SELECT * FROM device_authorizations WHERE user_code = ? ORDER BY created_at DESC LIMIT 1'),
 approveDeviceAuth: db.prepare(
 "UPDATE device_authorizations SET status = 'approved', account_id = ?, approved_at = ? WHERE id = ? AND status = 'pending'"
 ),
 consumeDeviceAuth: db.prepare(
 "UPDATE device_authorizations SET status = 'consumed', consumed_at = ? WHERE id = ? AND status = 'approved'"
 ),
 denyDeviceAuth: db.prepare(
 "UPDATE device_authorizations SET status = 'denied', consumed_at = ? WHERE id = ? AND status = 'pending'"
 ),
 deleteExpiredDeviceAuth: db.prepare('DELETE FROM device_authorizations WHERE expires_at <= ?'),
  insertEvent: db.prepare(
    'INSERT INTO telemetry_events (install_id, event, app_version, os, arch, locale, props, consent_version, created_at) ' +
    'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
  ),
  insertDiagnosticsRun: db.prepare(
    'INSERT INTO diagnostics_runs (account_id, id, app_version, created_at, took_ms, total, ok_count, warn_count, fail_count, issues, received_at) ' +
    'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(account_id, id) DO NOTHING'
  ),
  diagnosticsRunsByAccount: db.prepare(
    'SELECT * FROM diagnostics_runs WHERE account_id = ? ORDER BY created_at DESC, received_at DESC LIMIT 100'
  ),
  insertProfileBackup: db.prepare(
    'INSERT INTO profile_backups (account_id, id, app_version, created_at, bytes, envelope, received_at) ' +
    'VALUES (?, ?, ?, ?, ?, ?, ?)'
  ),
  profileBackupsByAccount: db.prepare(
    'SELECT id, app_version, created_at, bytes, received_at FROM profile_backups WHERE account_id = ? ' +
    'ORDER BY created_at DESC, received_at DESC LIMIT 5'
  ),
  profileBackupById: db.prepare(
    'SELECT id, app_version, created_at, bytes, received_at, envelope FROM profile_backups WHERE account_id = ? AND id = ?'
  ),
  countProfileBackups: db.prepare('SELECT COUNT(*) AS c FROM profile_backups WHERE account_id = ?'),
  lockProfileBackupOwner: db.prepare('SELECT id FROM accounts WHERE id = ? FOR UPDATE'),
  deleteProfileBackup: db.prepare('DELETE FROM profile_backups WHERE account_id = ? AND id = ?'),
  deleteAllProfileBackups: db.prepare('DELETE FROM profile_backups WHERE account_id = ?'),
  deleteOldProfileBackups: db.prepare('DELETE FROM profile_backups WHERE account_id = ? AND created_at < ?'),
  deleteDiagnosticsRun: db.prepare('DELETE FROM diagnostics_runs WHERE account_id = ? AND id = ?'),
  deleteAllDiagnosticsRuns: db.prepare('DELETE FROM diagnostics_runs WHERE account_id = ?'),
  deleteOldDiagnosticsRuns: db.prepare('DELETE FROM diagnostics_runs WHERE account_id = ? AND created_at < ?'),
  trimDiagnosticsRuns: db.prepare(
    'DELETE FROM diagnostics_runs WHERE account_id = ? AND id NOT IN (' +
    'SELECT id FROM diagnostics_runs WHERE account_id = ? ORDER BY created_at DESC, received_at DESC LIMIT 100)'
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
  ),
  productById: db.prepare('SELECT * FROM products WHERE id = ? AND active = 1'),
  productAnyById: db.prepare('SELECT * FROM products WHERE id = ?'),
  productsActive: db.prepare('SELECT * FROM products WHERE active = 1 ORDER BY term_days, max_activations'),
  productsAll: db.prepare('SELECT * FROM products ORDER BY term_days, max_activations'),
  keyByHash: db.prepare('SELECT * FROM license_keys WHERE key_hash = ?'),
  keyById: db.prepare('SELECT * FROM license_keys WHERE id = ?'),
  keysByAccount: db.prepare(
    'SELECT k.*, (SELECT COUNT(*) FROM license_activations a WHERE a.key_id = k.id AND a.deactivated_at IS NULL) AS activations ' +
    'FROM license_keys k WHERE k.account_id = ? ORDER BY k.issued_at DESC LIMIT 50'
  ),
  keyForAccount: db.prepare('SELECT * FROM license_keys WHERE id = ? AND account_id = ?'),
  claimKey: db.prepare("UPDATE license_keys SET account_id = ? WHERE id = ? AND (account_id IS NULL OR account_id = ?)"),
  activationForAccount: db.prepare(
    'SELECT a.* FROM license_activations a JOIN license_keys k ON k.id = a.key_id ' +
    'WHERE a.id = ? AND k.account_id = ?'
  ),
  deactivateActivationAccount: db.prepare(
    'UPDATE license_activations SET deactivated_at = ? WHERE id = ? AND deactivated_at IS NULL'
  ),
  blockActivationAccount: db.prepare(
    'UPDATE license_activations SET blocked_at = ?, blocked_reason = ?, deactivated_at = COALESCE(deactivated_at, ?) WHERE id = ?'
  ),
  unblockActivationAccount: db.prepare(
    'UPDATE license_activations SET blocked_at = NULL, blocked_reason = NULL WHERE id = ?'
  ),
  insertOrder: db.prepare(
    'INSERT INTO orders (id, product_id, telegram, email, amount_rub, status, note, created_at, updated_at) ' +
    "VALUES (?, ?, ?, ?, ?, 'new', ?, ?, ?)"
  ),
  orderById: db.prepare('SELECT * FROM orders WHERE id = ?'),
  ordersAll: db.prepare('SELECT * FROM orders ORDER BY created_at DESC LIMIT ?'),
  updateOrderStatus: db.prepare('UPDATE orders SET status = ?, updated_at = ?, paid_at = COALESCE(paid_at, ?) WHERE id = ?'),
  fulfillOrder: db.prepare("UPDATE orders SET status = 'fulfilled', license_key_id = ?, issued_at = ?, updated_at = ?, admin_note = COALESCE(?, admin_note) WHERE id = ?"),
  orderCounts: db.prepare('SELECT status, COUNT(*) AS c FROM orders GROUP BY status'),
  insertKey: db.prepare(
    'INSERT INTO license_keys (id, key_hash, prefix, last4, product_id, term_days, max_activations, features, email, note, status, issued_at, expires_at, created_by, order_id) ' +
    'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, \'active\', ?, ?, ?, ?)'
  ),
  keysPage: db.prepare(
    'SELECT k.*, (SELECT COUNT(*) FROM license_activations a WHERE a.key_id = k.id AND a.deactivated_at IS NULL) AS activations ' +
    'FROM license_keys k ORDER BY k.issued_at DESC LIMIT ? OFFSET ?'
  ),
  keysByEmail: db.prepare(
    'SELECT k.*, (SELECT COUNT(*) FROM license_activations a WHERE a.key_id = k.id AND a.deactivated_at IS NULL) AS activations ' +
    'FROM license_keys k WHERE k.email = ? ORDER BY k.issued_at DESC LIMIT ?'
  ),
  keysSearch: db.prepare(
    'SELECT k.*, (SELECT COUNT(*) FROM license_activations a WHERE a.key_id = k.id AND a.deactivated_at IS NULL) AS activations ' +
    'FROM license_keys k WHERE k.prefix LIKE ? OR k.last4 LIKE ? OR k.email LIKE ? OR k.id LIKE ? ' +
    'ORDER BY k.issued_at DESC LIMIT ? OFFSET ?'
  ),
  keyCount: db.prepare('SELECT COUNT(*) AS c FROM license_keys'),
  keyDetail: db.prepare(
    'SELECT k.*, (SELECT COUNT(*) FROM license_activations a WHERE a.key_id = k.id AND a.deactivated_at IS NULL) AS activations ' +
    'FROM license_keys k WHERE k.id = ?'
  ),
  keyActivations: db.prepare(
    'SELECT id, device_label, activated_at, last_seen_at, deactivated_at, blocked_at, blocked_reason FROM license_activations WHERE key_id = ? ORDER BY activated_at DESC'
  ),
  activationByDevice: db.prepare('SELECT * FROM license_activations WHERE key_id = ? AND device_hash = ?'),
  insertActivation: db.prepare(
    'INSERT INTO license_activations (key_id, device_hash, device_label, activated_at, last_seen_at) VALUES (?, ?, ?, ?, ?)'
  ),
  reactivateDevice: db.prepare(
    'UPDATE license_activations SET activated_at = ?, last_seen_at = ?, deactivated_at = NULL, device_label = ? WHERE id = ?'
  ),
  touchActivation: db.prepare('UPDATE license_activations SET last_seen_at = ? WHERE id = ?'),
  deactivateDevice: db.prepare('UPDATE license_activations SET deactivated_at = ? WHERE id = ?'),
  deactivateKeyDevices: db.prepare('UPDATE license_activations SET deactivated_at = ? WHERE key_id = ? AND deactivated_at IS NULL'),
  activeActivationCount: db.prepare(
    'SELECT COUNT(*) AS c FROM license_activations WHERE key_id = ? AND deactivated_at IS NULL'
  ),
  revokeKey: db.prepare('UPDATE license_keys SET status = \'revoked\', revoked_at = ?, revoked_reason = ? WHERE id = ? AND revoked_at IS NULL'),
  extendKey: db.prepare('UPDATE license_keys SET expires_at = ? WHERE id = ?'),
  insertLicenseEvent: db.prepare(
    'INSERT INTO license_events (key_id, action, actor, detail, created_at) VALUES (?, ?, ?, ?, ?)'
  ),
  insertAudit: db.prepare(
    'INSERT INTO admin_audit (actor, action, target, detail, ip_hash, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  ),
  auditPage: db.prepare('SELECT * FROM admin_audit ORDER BY created_at DESC LIMIT ? OFFSET ?'),
  licenseCounts: db.prepare(
    'SELECT COUNT(*) AS total, SUM(CASE WHEN revoked_at IS NOT NULL THEN 1 ELSE 0 END) AS revoked, ' +
    'SUM(CASE WHEN revoked_at IS NULL AND expires_at > ? THEN 1 ELSE 0 END) AS active, ' +
    'SUM(CASE WHEN revoked_at IS NULL AND expires_at > ? AND expires_at <= ? THEN 1 ELSE 0 END) AS expiring ' +
    'FROM license_keys'
  ),
  activationCount: db.prepare('SELECT COUNT(*) AS c FROM license_activations WHERE deactivated_at IS NULL')
}

let privateKey = null
if (config.privateKey || config.privateKeyPath) {
 try {
 const material = config.privateKey || readFileSync(resolve(ROOT, config.privateKeyPath))
 privateKey = crypto.createPrivateKey(material)
    if (privateKey.asymmetricKeyType !== 'ed25519') throw new Error('not Ed25519')
  } catch (error) {
    console.error('[license] cannot load private key:', error.message)
    privateKey = null
  }
}

const KEY_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'
const KEY_ALIASES = new Map([['I', '1'], ['L', '1'], ['O', '0']])
const KEY_RE = /^UW-[0-9A-HJKMNP-TV-Z]{5}-[0-9A-HJKMNP-TV-Z]{5}-[0-9A-HJKMNP-TV-Z]{5}-[0-9A-HJKMNP-TV-Z]{5}$/

function randomKeyBody() {
  let out = ''
  for (let i = 0; i < 19; i++) out += KEY_ALPHABET[crypto.randomInt(0, KEY_ALPHABET.length)]
  let sum = 0
  for (const ch of out) sum += KEY_ALPHABET.indexOf(ch)
  out += KEY_ALPHABET[(32 - (sum % 32)) % 32]
  return out
}

function normalizeKey(value) {
  const compact = String(value || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .split('')
    .map((ch) => KEY_ALIASES.get(ch) || ch)
    .join('')
  if (compact.length !== 22 || !compact.startsWith('UW')) return null
  const body = compact.slice(2)
  if (![...body].every((ch) => KEY_ALPHABET.includes(ch))) return null
  let sum = 0
  for (let i = 0; i < 19; i++) sum += KEY_ALPHABET.indexOf(body[i])
  if (KEY_ALPHABET[(32 - (sum % 32)) % 32] !== body[19]) return null
  const key = 'UW-' + body.match(/.{5}/g).join('-')
  return KEY_RE.test(key) ? key : null
}

function keyHash(key) {
  if (!config.keyPepper) throw new HttpError(503, 'KEY_PEPPER_MISSING', 'LICENSE_KEY_PEPPER is not configured')
  return crypto.createHmac('sha256', config.keyPepper).update(key).digest('hex')
}

function deviceHash(deviceId) {
  return crypto.createHmac('sha256', config.keyPepper || 'device').update('device:' + deviceId).digest('hex')
}

function ipHash(req) {
  const ip = String(req.socket.remoteAddress || 'unknown')
  return crypto.createHmac('sha256', config.keyPepper || 'audit').update(ip).digest('hex').slice(0, 32)
}

async function audit(req, action, target, detail) {
  await q.insertAudit.run('admin', action, target || null, detail ? JSON.stringify(detail) : null, ipHash(req), nowIso())
}

function keyStatus(row) {
  if (row.revoked_at) return 'revoked'
  return Date.parse(row.expires_at) <= Date.now() ? 'expired' : 'active'
}

async function keyView(row, includeActivations = false) {
  const view = {
    id: row.id,
    prefix: row.prefix,
    last4: row.last4,
    productId: row.product_id,
    termDays: row.term_days,
    maxActivations: row.max_activations,
    activations: Number(row.activations || 0),
    features: JSON.parse(row.features || '[]'),
    email: row.email || undefined,
    note: row.note || undefined,
    status: keyStatus(row),
    issuedAt: row.issued_at,
    expiresAt: row.expires_at,
    revokedAt: row.revoked_at || undefined,
    revokedReason: row.revoked_reason || undefined,
    createdAt: row.issued_at,
    createdBy: row.created_by,
    orderId: row.order_id || undefined,
    accountId: row.account_id || undefined
  }
  if (includeActivations) {
    view.devices = (await q.keyActivations.all(row.id)).map((a) => ({
      id: a.id,
      label: a.device_label || 'Устройство',
      activatedAt: a.activated_at,
      lastSeenAt: a.last_seen_at,
      deactivatedAt: a.deactivated_at || undefined,
      blockedAt: a.blocked_at || undefined,
      blockedReason: a.blocked_reason || undefined,
      active: !a.deactivated_at && !a.blocked_at
    }))
  }
  return view
}

function productView(row) {
  return {
    id: row.id,
    name: row.name,
    termDays: row.term_days,
    maxActivations: row.max_activations,
    priceRub: row.price_rub,
    features: JSON.parse(row.features || '[]'),
    active: Boolean(row.active)
  }
}

function normalizeTelegram(value) {
  if (value === undefined || value === null || value === '') return null
  if (typeof value !== 'string') throw new HttpError(400, 'INVALID_TELEGRAM', 'Telegram handle is invalid')
  const handle = value.trim().replace(/^@/, '')
  if (!/^[A-Za-z0-9_]{5,32}$/.test(handle)) throw new HttpError(400, 'INVALID_TELEGRAM', 'Telegram handle is invalid')
  return handle
}

function normalizeOptionalEmail(value) {
  if (value === undefined || value === null || value === '') return null
  return normalizeEmail(value)
}

async function orderView(row) {
  const product = row.product_id ? await q.productAnyById.get(row.product_id) : null
  return {
    id: row.id,
    productId: row.product_id || undefined,
    productName: product ? product.name : undefined,
    amountRub: row.amount_rub,
    status: row.status,
    telegram: row.telegram || undefined,
    email: row.email || undefined,
    note: row.note || undefined,
    adminNote: row.admin_note || undefined,
    licenseKeyId: row.license_key_id || undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    paidAt: row.paid_at || undefined,
    issuedAt: row.issued_at || undefined
  }
}

function telegramOrderUrl(order, product) {
  if (!config.telegramSupport) return undefined
  const text = [
    'Здравствуйте! Хочу купить Underworld Pro.',
    'Заказ: ' + order.id,
    'Тариф: ' + product.name,
    'Цена: ' + product.price_rub + ' ₽',
    'Оплата и выдача ключа — в этом чате.'
  ].join('\n')
  return 'https://t.me/' + config.telegramSupport + '?text=' + encodeURIComponent(text)
}

async function accountLicenseView(row) {
  const view = await keyView(row, true)
  return {
    ...view,
    email: undefined,
    devices: view.devices.map((device) => ({
      ...device,
      active: Boolean(device.active)
    }))
  }
}

async function ownedLicenseOrThrow(accountId, licenseId) {
  if (!/^[A-Za-z0-9-]{8,64}$/.test(String(licenseId || ''))) {
    throw new HttpError(404, 'LICENSE_NOT_FOUND', 'License not found')
  }
  const row = await q.keyForAccount.get(licenseId, accountId)
  if (!row) throw new HttpError(404, 'LICENSE_NOT_FOUND', 'License not found')
  return row
}

async function ownedDeviceOrThrow(accountId, deviceId) {
  const id = Number(deviceId)
  if (!Number.isInteger(id) || id < 1) throw new HttpError(404, 'DEVICE_NOT_FOUND', 'Device not found')
  const row = await q.activationForAccount.get(id, accountId)
  if (!row) throw new HttpError(404, 'DEVICE_NOT_FOUND', 'Device not found')
  return row
}

function signLicense(row) {
  if (!privateKey) throw new HttpError(503, 'LICENSE_KEY_MISSING', 'LICENSE_PRIVATE_KEY_PATH is not configured')
  const features = JSON.parse(row.features || '[]')
  const payload = {
    v: 2,
    plan: 'pro',
    keyId: row.id,
    issuedAt: Date.now(),
    expiresAt: Date.parse(row.expires_at),
    features
  }
  if (row.email) payload.email = row.email
  const raw = Buffer.from(JSON.stringify(payload))
  const signature = crypto.sign(null, raw, privateKey)
  return 'UW2.' + raw.toString('base64url') + '.' + signature.toString('base64url')
}

async function issueKey(input) {
  const days = Number(input.days)
  const maxActivations = Number(input.maxActivations)
  if (!Number.isFinite(days) || days < 1 || days > 3650) {
    throw new HttpError(400, 'INVALID_DAYS', 'days must be between 1 and 3650')
  }
  if (!Number.isFinite(maxActivations) || maxActivations < 1 || maxActivations > 50) {
    throw new HttpError(400, 'INVALID_ACTIVATIONS', 'maxActivations must be between 1 and 50')
  }
  const features = Array.isArray(input.features)
    ? input.features.filter((f) => typeof f === 'string' && /^[a-z0-9-]{2,40}$/.test(f)).slice(0, 12)
    : ['warp-auto', 'diagnostics-export', 'early']
  const email = input.email === undefined || input.email === null || input.email === ''
    ? null
    : normalizeEmail(input.email)
  const note = typeof input.note === 'string' ? input.note.trim().slice(0, 240) : null
  const now = new Date()
  const nowText = now.toISOString()
  const expires = new Date(now.getTime() + days * 864e5).toISOString()
  for (let attempt = 0; attempt < 6; attempt++) {
    const key = normalizeKey('UW-' + randomKeyBody().match(/.{5}/g).join('-'))
    if (!key) continue
    const id = crypto.randomUUID()
    try {
      await q.insertKey.run(
        id, keyHash(key), key.slice(0, 8), key.slice(-4), input.productId || null,
        days, maxActivations, JSON.stringify(features), email, note, nowText, expires,
        input.createdBy || 'admin', input.orderId || null
      )
      return { id, key, nowText, expires, days, maxActivations, features, email, note }
    } catch (error) {
      if (error.code === '23505' || String(error.message || '').includes('UNIQUE') || String(error.message || '').includes('duplicate key')) continue
      throw error
    }
  }
  throw new HttpError(500, 'KEY_COLLISION', 'Could not allocate a unique key')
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

function sendAdminFile(res, file, type) {
  const body = readFileSync(resolve(ROOT, 'public', file))
  res.writeHead(200, {
    'content-type': type + '; charset=utf-8',
    'content-length': body.length,
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    'x-frame-options': 'DENY',
    'referrer-policy': 'no-referrer',
    'content-security-policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'"
  })
  res.end(body)
}

function redirect(res, url) {
 res.writeHead(302, { location: url, 'cache-control': 'no-store' })
 res.end()
}

function sendSiteFile(res, file, type) {
 const target = resolve(SITE_ROOT, file)
 let body
 try {
 body = readFileSync(target)
 } catch (error) {
 if (error && error.code === 'ENOENT') throw new HttpError(404, 'SITE_FILE_NOT_FOUND', 'Site file not found')
 throw error
 }
 res.writeHead(200, {
 'content-type': type + '; charset=utf-8',
 'content-length': body.length,
 'cache-control': 'no-cache',
 'x-content-type-options': 'nosniff',
 'x-frame-options': 'DENY',
 'referrer-policy': 'no-referrer',
 'content-security-policy': "default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; script-src 'self'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'"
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

async function readJson(req, maxBytes = MAX_BODY) {
  const type = String(req.headers['content-type'] || '')
  if (!type.includes('application/json')) {
    throw new HttpError(415, 'JSON_REQUIRED', 'Content-Type must be application/json')
  }
  return new Promise((resolve, reject) => {
    let size = 0
    const chunks = []
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > maxBytes) {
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

async function subscriptionFor(row) {
 const now = Date.now()
 const licenses = await q.activeLicensesByAccount.all(row.id, nowIso())
 let paidUntil = 0
 for (const license of licenses) paidUntil = Math.max(paidUntil, Date.parse(license.expires_at) || 0)
 const trialUntil = row.plan === 'pro' ? Date.parse(row.plan_expires_at || '') || 0 : 0
 const activeUntil = Math.max(paidUntil, trialUntil)
 const active = activeUntil > now
 const source = paidUntil > now ? 'license' : trialUntil > now ? 'trial' : 'free'
 const features = active
 ? [...new Set([...PRO_FEATURES, ...licenses.flatMap((license) => {
 try { return JSON.parse(license.features || '[]') } catch { return [] }
 })])]
 : FREE_FEATURES
 const seats = licenses.length
 ? Math.max(...licenses.map((license) => Number(license.max_activations) || 1))
 : 1
 return {
 plan: active ? 'pro' : 'free',
 status: active ? 'active' : trialUntil > 0 || paidUntil > 0 ? 'expired' : 'free',
 source,
 expiresAt: active ? new Date(activeUntil).toISOString() : null,
 seats,
 features,
 renewsAutomatically: false,
 manageUrl: (config.publicSiteUrl || '') + '/account'
 }
}

async function publicAccount(row) {
 const subscription = await subscriptionFor(row)
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    plan: subscription.plan,
    planExpiresAt: subscription.expiresAt,
 subscription,
 features: subscription.features,
 telemetryOptIn: Boolean(row.telemetry_opt_in),
 trialAvailable: !row.trial_started_at && subscription.status === 'free',
    createdAt: row.created_at
  }
}

function sanitizeLabel(value, fallback = '') {
 if (typeof value !== 'string') return fallback
 return value.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 60) || fallback
}

async function createSession(accountId, clientLabel = '') {
  const token = crypto.randomBytes(32).toString('base64url')
  const now = nowIso()
  const expires = new Date(Date.now() + SESSION_DAYS * 864e5).toISOString()
  await q.insertSession.run(sha256(token), accountId, now, expires, now, sanitizeLabel(clientLabel))
  return { token, expiresAt: expires }
}

function normalizeLoginCode(value) {
 if (typeof value !== 'string') throw new HttpError(400, 'INVALID_CODE', 'Code is required')
 const code = value.replace(/\D/g, '')
 if (code.length !== 6) throw new HttpError(400, 'INVALID_CODE', 'Code must contain 6 digits')
 return code
}

function emailCodeHash(email, code) {
 return sha256(email + ':' + code + ':' + (config.emailCodePepper || config.keyPepper || 'underworld-email'))
}

function normalizeUserCode(value) {
 if (typeof value !== 'string') throw new HttpError(400, 'INVALID_USER_CODE', 'Device code is required')
 const code = value.toUpperCase().replace(/[^A-Z0-9]/g, '')
 if (code.length !== 8) throw new HttpError(400, 'INVALID_USER_CODE', 'Device code must contain 8 characters')
 return code
}

async function newUserCode() {
 const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
 for (let attempt = 0; attempt < 20; attempt += 1) {
 let code = ''
 for (let i = 0; i < 8; i += 1) code += alphabet[crypto.randomInt(0, alphabet.length)]
 if (!(await q.deviceAuthByUserCode.get(code))) return code
 }
 throw new HttpError(503, 'CODE_BUSY', 'Could not allocate a device code')
}

function userCodeLabel(code) {
 return code.slice(0, 4) + '-' + code.slice(4)
}

async function sendLoginEmail(email, code) {
 if (!config.resendKey) return false
 const html = '<div style="background:#050607;color:#f4f7f0;padding:32px;font-family:Arial,sans-serif">' +
 '<div style="max-width:520px;margin:auto;border:1px solid #27302a;border-radius:18px;padding:28px;background:#0b0f0c">' +
 '<p style="margin:0 0 18px;font-size:12px;letter-spacing:.18em;color:#b7ff3c">UNDERWORLD</p>' +
 '<h1 style="margin:0 0 12px;font-size:26px">Код входа</h1>' +
 '<p style="color:#a8b2a9;line-height:1.6">Введите этот код в приложении или личном кабинете. Он действует 10 минут.</p>' +
 '<p style="font:700 34px/1.2 monospace;letter-spacing:.18em;color:#f4f7f0;margin:24px 0">' + code + '</p>' +
 '<p style="color:#6f7a72;font-size:12px">Если вы не запрашивали вход — просто удалите письмо.</p>' +
 '</div></div>'
 try {
 const response = await fetch('https://api.resend.com/emails', {
 method: 'POST',
 headers: { authorization: 'Bearer ' + config.resendKey, 'content-type': 'application/json' },
 body: JSON.stringify({
 from: config.emailFrom,
 to: [email],
 subject: 'Underworld · код входа ' + code,
 text: 'Код входа Underworld: ' + code + '\nОн действует 10 минут. Если вы не запрашивали вход — удалите письмо.',
 html
 }),
 signal: AbortSignal.timeout(9000)
 })
 if (!response.ok) {
 // Ответ Resend может содержать адрес и детали аккаунта — клиенту и в лог
 // отдаём только статус. Факт ошибки не раскрывает, зарегистрирован email или нет.
 console.warn('[underworld-api] email delivery failed with status', response.status)
 return false
 }
 return true
 } catch (error) {
 console.warn('[underworld-api] email delivery failed:', error instanceof Error ? error.name : 'network')
 return false
 }
}


function probeTcp(host, port, timeoutMs = 1100) {
 return new Promise((resolve) => {
 const started = performance.now()
 const socket = net.connect({ host, port })
 let settled = false
 const finish = (value) => {
 if (settled) return
 settled = true
 socket.destroy()
 resolve(value)
 }
 socket.setTimeout(timeoutMs)
 socket.once('connect', () => finish(Math.max(1, Math.round(performance.now() - started))))
 socket.once('timeout', () => finish(null))
 socket.once('error', () => finish(null))
 })
}

async function requireAccount(req) {
  const header = String(req.headers.authorization || '')
  if (!header.startsWith('Bearer ')) throw new HttpError(401, 'AUTH_REQUIRED', 'Authorization required')
  const token = header.slice(7).trim()
  if (token.length < 20 || token.length > 200) throw new HttpError(401, 'INVALID_SESSION', 'Invalid session')
  const hash = sha256(token)
  const session = await q.sessionByHash.get(hash)
  if (!session) throw new HttpError(401, 'INVALID_SESSION', 'Session is not valid')
  if (new Date(session.expires_at).getTime() <= Date.now()) {
    await q.deleteSession.run(hash)
    throw new HttpError(401, 'SESSION_EXPIRED', 'Session expired')
  }
  const account = await q.accountById.get(session.account_id)
  if (!account) throw new HttpError(401, 'INVALID_SESSION', 'Account no longer exists')
  await q.touchSession.run(nowIso(), hash)
  return { account, tokenHash: hash }
}

/** Проверка возможностей тарифа на сервере: UI-гейт не защищает API. */
async function requireFeature(req, feature) {
 const auth = await requireAccount(req)
 const subscription = await subscriptionFor(auth.account)
 if (!subscription.features.includes(feature)) {
 throw new HttpError(403, 'PRO_REQUIRED', 'Pro subscription required for ' + feature)
 }
 return auth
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

// Rate limiting хранится в базе, а не в памяти процесса: на Vercel каждый
// холодный инстанс имел бы собственные счётчики и лимиты обходились бы.
// IP не пишем в открытом виде — только sha256(scope + IP), без сырого адреса.
function clientIp(req) {
 const forwarded = req.headers['x-forwarded-for']
 if (config.trustProxy && typeof forwarded === 'string') {
 const first = forwarded.split(',')[0].trim()
 if (/^[0-9a-fA-F:.]{2,64}$/.test(first)) return first
 }
 return String(req.socket.remoteAddress || 'unknown').slice(0, 64)
}
async function rateLimit(req, scope, limit, windowMs) {
 const ip = clientIp(req)
 const bucket = crypto.createHash('sha256').update(scope + '\0' + ip).digest('hex').slice(0, 32)
 const now = Date.now()
 const windowStart = Math.floor(now / windowMs) * windowMs
 const row = await db.get(
 'INSERT INTO rate_limits (bucket, window_start, count) VALUES (?, ?, 1) ' +
 'ON CONFLICT (bucket, window_start) DO UPDATE SET count = rate_limits.count + 1 ' +
 'RETURNING count',
 [bucket, windowStart]
 )
 const count = Number(row?.count ?? 0)
 if (count > limit) {
 const retry = Math.max(1, Math.ceil((windowStart + windowMs - now) / 1000))
 throw new HttpError(429, 'RATE_LIMITED', 'Too many requests, retry in ' + retry + 's')
 }
 // Старые окна подчищаем редкими вероятностными запросами: отдельный
 // таймер в serverless-режиме не переживёт холодный старт.
 if (Math.random() < 0.005) {
 await db.run('DELETE FROM rate_limits WHERE window_start < ?', [now - 864e5])
 }
}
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

function isRecord(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

const DIAGNOSTICS_BATCH_LIMIT = 20
const DIAGNOSTICS_ISSUE_LIMIT = 12
const DIAGNOSTICS_ISSUE_MAX = 160
const DIAGNOSTICS_MAX_TOTAL = 1000
const DIAGNOSTICS_MAX_TOOK_MS = 5 * 60 * 1000
const DIAGNOSTICS_ID_RE = /^[A-Za-z0-9-]{8,64}$/
const DIAGNOSTICS_ISO_RE = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/
const DIAGNOSTICS_VERSION_RE = /^[A-Za-z0-9._+ -]{1,40}$/
const DIAGNOSTICS_ISSUE_RE = /^[\p{L}\p{N} ._+:/()\-→]{1,160}$/u
const CLOUD_PROFILE_BACKUP_LIMIT = 5
const CLOUD_PROFILE_BACKUP_MAX_BYTES = 768 * 1024
const CLOUD_PROFILE_BACKUP_MAX_PAYLOAD_BYTES = 512 * 1024
const CLOUD_PROFILE_BACKUP_FORMAT = 'underworld-backup'
const CLOUD_PROFILE_BACKUP_PATH_RE = /^\/api\/account\/profile-backups\/([A-Za-z0-9-]{8,64})$/

function diagnosticsInt(value, field, min, max) {
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new HttpError(400, 'INVALID_DIAGNOSTICS_RUN', field + ' is invalid')
  }
  return value
}

function rejectUnknownKeys(value, allowed, code, message) {
  for (const key of Object.keys(value)) {
    if (!allowed.includes(key)) throw new HttpError(400, code, message)
  }
}

function normalizeDiagnosticsIssue(value) {
  if (typeof value !== 'string') throw new HttpError(400, 'INVALID_DIAGNOSTICS_ISSUE', 'Issue labels must be strings')
  const label = value.trim().replace(/\s+/g, ' ')
  if (label.length < 1 || label.length > DIAGNOSTICS_ISSUE_MAX || !DIAGNOSTICS_ISSUE_RE.test(label)) {
    throw new HttpError(400, 'INVALID_DIAGNOSTICS_ISSUE', 'Issue label is invalid')
  }
  return label
}

function validateDiagnosticsUpload(body) {
  rejectUnknownKeys(body, ['consent', 'runs'], 'INVALID_DIAGNOSTICS_UPLOAD', 'Body contains unknown fields')
  if (body.consent !== true) {
    throw new HttpError(400, 'DIAGNOSTICS_CONSENT_REQUIRED', 'Explicit diagnostics-history consent is required')
  }
  if (!Array.isArray(body.runs) || body.runs.length < 1 || body.runs.length > DIAGNOSTICS_BATCH_LIMIT) {
    throw new HttpError(400, 'INVALID_DIAGNOSTICS_RUNS', 'runs must contain 1-' + DIAGNOSTICS_BATCH_LIMIT + ' items')
  }
  const runs = []
  const seen = new Set()
  let stale = 0
  for (const raw of body.runs) {
    if (!isRecord(raw)) throw new HttpError(400, 'INVALID_DIAGNOSTICS_RUN', 'Each run must be an object')
    rejectUnknownKeys(raw, ['id', 'appVersion', 'createdAt', 'tookMs', 'total', 'counts', 'issues'], 'INVALID_DIAGNOSTICS_RUN', 'Run contains unknown fields')
    if (typeof raw.id !== 'string' || !DIAGNOSTICS_ID_RE.test(raw.id)) {
      throw new HttpError(400, 'INVALID_DIAGNOSTICS_ID', 'Run id is invalid')
    }
    if (seen.has(raw.id)) throw new HttpError(400, 'DUPLICATE_DIAGNOSTICS_ID', 'Duplicate run id')
    seen.add(raw.id)
    if (typeof raw.createdAt !== 'string' || !DIAGNOSTICS_ISO_RE.test(raw.createdAt)) {
      throw new HttpError(400, 'INVALID_DIAGNOSTICS_RUN', 'createdAt must be an ISO timestamp')
    }
    const createdAtMs = Date.parse(raw.createdAt)
    if (!Number.isFinite(createdAtMs) || createdAtMs > Date.now() + 5 * 60000) {
      throw new HttpError(400, 'INVALID_DIAGNOSTICS_RUN', 'createdAt is invalid')
    }
    if (Date.now() - createdAtMs > config.diagnosticsRetentionDays * 864e5) {
      stale += 1
      continue
    }
    const appVersion = typeof raw.appVersion === 'string' && DIAGNOSTICS_VERSION_RE.test(raw.appVersion.trim())
      ? raw.appVersion.trim()
      : 'unknown'
    const tookMs = raw.tookMs === undefined || raw.tookMs === null
      ? null
      : diagnosticsInt(raw.tookMs, 'tookMs', 0, DIAGNOSTICS_MAX_TOOK_MS)
    const total = diagnosticsInt(raw.total, 'total', 0, DIAGNOSTICS_MAX_TOTAL)
    if (!isRecord(raw.counts)) throw new HttpError(400, 'INVALID_DIAGNOSTICS_COUNTS', 'counts must be an object')
    rejectUnknownKeys(raw.counts, ['ok', 'warn', 'fail'], 'INVALID_DIAGNOSTICS_COUNTS', 'counts contains unknown fields')
    const ok = diagnosticsInt(raw.counts.ok, 'counts.ok', 0, DIAGNOSTICS_MAX_TOTAL)
    const warn = diagnosticsInt(raw.counts.warn, 'counts.warn', 0, DIAGNOSTICS_MAX_TOTAL)
    const fail = diagnosticsInt(raw.counts.fail, 'counts.fail', 0, DIAGNOSTICS_MAX_TOTAL)
    if (ok + warn + fail !== total) throw new HttpError(400, 'INVALID_DIAGNOSTICS_COUNTS', 'counts must add up to total')
    if (raw.issues !== undefined && !Array.isArray(raw.issues)) {
      throw new HttpError(400, 'INVALID_DIAGNOSTICS_ISSUE', 'issues must be an array')
    }
    const rawIssues = raw.issues || []
    if (rawIssues.length > DIAGNOSTICS_ISSUE_LIMIT) throw new HttpError(400, 'TOO_MANY_DIAGNOSTICS_ISSUES', 'issues has too many items')
    const issues = []
    for (const value of rawIssues) {
      const label = normalizeDiagnosticsIssue(value)
      if (!issues.includes(label)) issues.push(label)
    }
    runs.push({
      id: raw.id,
      appVersion,
      createdAt: new Date(createdAtMs).toISOString(),
      tookMs,
      total,
      ok,
      warn,
      fail,
      issues: JSON.stringify(issues)
    })
  }
  if (!runs.length) throw new HttpError(400, 'DIAGNOSTICS_EMPTY', 'No runs are inside the retention window')
  return { runs, stale }
}

function diagnosticsCutoff() {
  return new Date(Date.now() - config.diagnosticsRetentionDays * 864e5).toISOString()
}

function diagnosticsIssues(value) {
  try {
    const parsed = JSON.parse(String(value || '[]'))
    if (!Array.isArray(parsed)) return []
    return parsed.filter((item) => typeof item === 'string').map((item) => item.slice(0, DIAGNOSTICS_ISSUE_MAX)).slice(0, DIAGNOSTICS_ISSUE_LIMIT)
  } catch {
    return []
  }
}

function diagnosticsRunView(row) {
  return {
    id: row.id,
    appVersion: row.app_version,
    createdAt: row.created_at,
    tookMs: typeof row.took_ms === 'number' ? row.took_ms : null,
    total: Number(row.total) || 0,
    counts: { ok: Number(row.ok_count) || 0, warn: Number(row.warn_count) || 0, fail: Number(row.fail_count) || 0 },
    issues: diagnosticsIssues(row.issues),
    receivedAt: row.received_at
  }
}

async function accountDiagnosticsRuns(accountId) {
  await q.deleteOldDiagnosticsRuns.run(accountId, diagnosticsCutoff())
  return (await q.diagnosticsRunsByAccount.all(accountId)).map(diagnosticsRunView)
}

function profileBackupInvalid(message) {
  return new HttpError(400, 'INVALID_PROFILE_BACKUP', message)
}

function profileBackupBase64(value, field, expectedBytes) {
  if (typeof value !== 'string' || value.length === 0 || value.length > CLOUD_PROFILE_BACKUP_MAX_BYTES) {
    throw profileBackupInvalid(field + ' must be base64 text')
  }
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(value)) throw profileBackupInvalid(field + ' must be base64 text')
  const buffer = Buffer.from(value, 'base64')
  if (buffer.toString('base64') !== value) throw profileBackupInvalid(field + ' must be canonical base64')
  if (expectedBytes !== undefined && buffer.length !== expectedBytes) {
    throw profileBackupInvalid(field + ' has an invalid length')
  }
  return buffer
}

function validateCloudProfileBackupEnvelope(value) {
  if (typeof value !== 'string') throw profileBackupInvalid('envelope must be a string')
  const bytes = Buffer.byteLength(value, 'utf8')
  if (bytes < 1 || bytes > CLOUD_PROFILE_BACKUP_MAX_BYTES) {
    throw new HttpError(413, 'PROFILE_BACKUP_TOO_LARGE', 'Encrypted backup is too large')
  }
  let parsed
  try {
    parsed = JSON.parse(value)
  } catch {
    throw profileBackupInvalid('envelope must be valid JSON')
  }
  if (!isRecord(parsed)) throw profileBackupInvalid('envelope must be an object')
  rejectUnknownKeys(
    parsed,
    ['format', 'version', 'createdAt', 'appVersion', 'kdf', 'cipher', 'payload'],
    'INVALID_PROFILE_BACKUP',
    'Envelope contains unknown fields'
  )
  if (parsed.format !== CLOUD_PROFILE_BACKUP_FORMAT || parsed.version !== 1) {
    throw profileBackupInvalid('unsupported envelope format')
  }
  if (typeof parsed.createdAt !== 'string' || !DIAGNOSTICS_ISO_RE.test(parsed.createdAt)) {
    throw profileBackupInvalid('createdAt must be an ISO timestamp')
  }
  const createdAtMs = Date.parse(parsed.createdAt)
  if (!Number.isFinite(createdAtMs) || createdAtMs > Date.now() + 5 * 60000) {
    throw profileBackupInvalid('createdAt is invalid')
  }
  if (Date.now() - createdAtMs > config.profileBackupRetentionDays * 864e5) {
    throw new HttpError(400, 'PROFILE_BACKUP_EXPIRED', 'Encrypted backup is outside the retention window')
  }
  const appVersion = typeof parsed.appVersion === 'string' ? parsed.appVersion.trim() : ''
  if (!appVersion || !DIAGNOSTICS_VERSION_RE.test(appVersion)) {
    throw profileBackupInvalid('appVersion is invalid')
  }
  if (!isRecord(parsed.kdf)) throw profileBackupInvalid('kdf must be an object')
  rejectUnknownKeys(parsed.kdf, ['name', 'N', 'r', 'p', 'salt'], 'INVALID_PROFILE_BACKUP', 'kdf contains unknown fields')
  if (parsed.kdf.name !== 'scrypt' || parsed.kdf.N !== 32768 || parsed.kdf.r !== 8 || parsed.kdf.p !== 1) {
    throw profileBackupInvalid('unsupported kdf parameters')
  }
  profileBackupBase64(parsed.kdf.salt, 'kdf.salt', 16)
  if (!isRecord(parsed.cipher)) throw profileBackupInvalid('cipher must be an object')
  rejectUnknownKeys(parsed.cipher, ['name', 'iv', 'tag'], 'INVALID_PROFILE_BACKUP', 'cipher contains unknown fields')
  if (parsed.cipher.name !== 'aes-256-gcm') throw profileBackupInvalid('unsupported cipher')
  profileBackupBase64(parsed.cipher.iv, 'cipher.iv', 12)
  profileBackupBase64(parsed.cipher.tag, 'cipher.tag', 16)
  const payload = profileBackupBase64(parsed.payload, 'payload')
  if (payload.length < 1) throw profileBackupInvalid('payload is empty')
  if (payload.length > CLOUD_PROFILE_BACKUP_MAX_PAYLOAD_BYTES) {
    throw new HttpError(413, 'PROFILE_BACKUP_TOO_LARGE', 'Encrypted payload is too large')
  }
  return {
    raw: value,
    bytes,
    createdAt: new Date(createdAtMs).toISOString(),
    appVersion: appVersion.slice(0, 40)
  }
}

function cloudProfileBackupCutoff() {
  return new Date(Date.now() - config.profileBackupRetentionDays * 864e5).toISOString()
}

function cloudProfileBackupView(row) {
  return {
    id: row.id,
    appVersion: row.app_version,
    createdAt: row.created_at,
    bytes: Number(row.bytes) || 0,
    receivedAt: row.received_at
  }
}

async function accountCloudProfileBackups(accountId) {
  await q.deleteOldProfileBackups.run(accountId, cloudProfileBackupCutoff())
  return (await q.profileBackupsByAccount.all(accountId)).map(cloudProfileBackupView)
}

async function route(req, res) {
  const url = new URL(req.url || '/', 'http://localhost')
  const path = url.pathname.replace(/\/+$/, '') || '/'
  const method = req.method || 'GET'

  // ---- Игровая диагностика ---------------------------------------------------
if (path === '/api/games/catalog' && method === 'GET') {
 return send(res, 200, {
 games: GAME_CATALOG.map(({ probe, ...game }) => game),
 routes: GAME_ROUTES,
 note: 'RTT измеряется от API до публичного сервиса игры. Это диагностика маршрута, а не пинг игрового матча.'
 })
}

if (path === '/api/games/ping' && method === 'POST') {
 await rateLimit(req, 'game-ping', 30, 60 * 60000)
 await requireFeature(req, 'games-ping')
 const body = await readJson(req)
 const game = GAME_CATALOG.find((item) => item.id === body.gameId)
 if (!game) throw new HttpError(404, 'GAME_NOT_FOUND', 'Game was not found')
 const samples = await Promise.all([
 probeTcp(game.probe.host, game.probe.port),
 probeTcp(game.probe.host, game.probe.port)
 ])
 const valid = samples.filter((value) => typeof value === 'number' && value > 0)
 if (!valid.length) {
 return send(res, 200, {
 gameId: game.id,
 reachable: false,
 latencyMs: null,
 jitterMs: null,
 samples,
 target: game.probe.host + ':' + game.probe.port,
 measuredAt: nowIso()
 })
 }
 const latency = Math.round(valid.reduce((sum, value) => sum + value, 0) / valid.length)
 const jitter = valid.length > 1 ? Math.abs(valid[0] - valid[1]) : 0
 return send(res, 200, {
 gameId: game.id,
 reachable: true,
 latencyMs: latency,
 jitterMs: jitter,
 samples,
 target: game.probe.host + ':' + game.probe.port,
 measuredAt: nowIso()
 })
}

// GAMES_EXTENSION

if (path === '/api/health' && method === 'GET') {
    return send(res, 200, { ok: true, service: 'underworld-api', version: VERSION, uptime: Math.round(process.uptime()) })
  }

  if (path === '/api/auth/register' && method === 'POST') {
    await rateLimit(req, 'register', 5, 15 * 60000)
    const body = await readJson(req)
    const email = normalizeEmail(body.email)
    const password = normalizePassword(body.password)
    const name = normalizeName(body.name)
    if (body.acceptTerms !== true) throw new HttpError(400, 'TERMS_REQUIRED', 'Terms must be accepted')
    if (await q.accountByEmail.get(email)) throw new HttpError(409, 'EMAIL_TAKEN', 'Account with this email already exists')
    const salt = crypto.randomBytes(16).toString('hex')
    const hash = (await scryptAsync(password, salt, 64)).toString('hex')
    const id = crypto.randomUUID()
    const now = nowIso()
    await q.insertAccount.run(id, email, name, hash, salt, TERMS_VERSION, CONSENT_VERSION, now, now)
    const session = await createSession(id)
    return send(res, 201, { account: await publicAccount(await q.accountById.get(id)), ...session })
  }

  if (path === '/api/auth/login' && method === 'POST') {
    await rateLimit(req, 'login', 12, 15 * 60000)
    const body = await readJson(req)
    const email = normalizeEmail(body.email)
    const password = normalizePassword(body.password)
    const account = await q.accountByEmail.get(email)
    if (!account) throw new HttpError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect')
    const expected = Buffer.from(account.password_hash, 'hex')
    const actual = await scryptAsync(password, account.password_salt, 64)
    if (expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) {
      throw new HttpError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect')
    }
    await q.deleteExpiredSessions.run(nowIso())
    const session = await createSession(account.id, sanitizeLabel(req.headers['user-agent'], 'Браузер'))
    return send(res, 200, { account: await publicAccount(account), ...session })
  }

  // ---- Вход по коду из письма ------------------------------------------------
if (path === '/api/auth/email/start' && method === 'POST') {
 await rateLimit(req, 'email-code-start', 6, 15 * 60000)
 if (!config.resendKey && !config.authDevCodes) {
 throw new HttpError(503, 'EMAIL_NOT_CONFIGURED', 'Email delivery is not configured')
 }
 if (!config.emailCodePepper && !config.authDevCodes) {
 throw new HttpError(503, 'EMAIL_NOT_CONFIGURED', 'EMAIL_CODE_PEPPER is required')
 }
 const body = await readJson(req)
 const email = normalizeEmail(body.email)
 const now = nowIso()
 await q.deleteExpiredEmailCodes.run(now)
 const account = await q.accountByEmail.get(email)
 let devCode = null
 let delivery = 'email'
 if (account) {
 const recent = await q.countEmailCodesSince.get(email, new Date(Date.now() - 15 * 60000).toISOString())
 if (Number(recent.c) >= 3) throw new HttpError(429, 'EMAIL_RATE_LIMIT', 'Too many codes, retry later')
 const code = String(crypto.randomInt(0, 1e6)).padStart(6, '0')
 await q.insertEmailCode.run(
 crypto.randomUUID(), email, emailCodeHash(email, code), now,
 new Date(Date.now() + 10 * 60000).toISOString()
 )
 const sent = await sendLoginEmail(email, code)
 if (!sent) {
 if (!config.authDevCodes) throw new HttpError(503, 'EMAIL_NOT_CONFIGURED', 'Email delivery is not configured')
 devCode = code
 delivery = 'dev'
 }
 }
 return send(res, 200, {
 ok: true,
 expiresIn: 600,
 delivery,
 ...(devCode ? { devCode } : {})
 })
}

if (path === '/api/auth/email/verify' && method === 'POST') {
 await rateLimit(req, 'email-code-verify', 20, 15 * 60000)
 const body = await readJson(req)
 const email = normalizeEmail(body.email)
 const code = normalizeLoginCode(body.code)
 const row = await q.latestEmailCode.get(email)
 if (!row || Date.parse(row.expires_at) <= Date.now()) {
 throw new HttpError(400, 'INVALID_CODE', 'Code is invalid or expired')
 }
 if (Number(row.attempts) >= 5) throw new HttpError(429, 'CODE_ATTEMPTS', 'Too many attempts, request a new code')
 const expected = Buffer.from(row.code_hash, 'hex')
 const actual = Buffer.from(emailCodeHash(email, code), 'hex')
 if (expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) {
 await q.incrementEmailCodeAttempts.run(row.id)
 throw new HttpError(400, 'INVALID_CODE', 'Code is invalid or expired')
 }
 const account = await q.accountByEmail.get(email)
 if (!account) throw new HttpError(400, 'INVALID_CODE', 'Code is invalid or expired')
 await q.consumeEmailCode.run(nowIso(), row.id)
 await q.deleteExpiredSessions.run(nowIso())
 const session = await createSession(account.id, sanitizeLabel(req.headers['user-agent'], 'Браузер'))
 return send(res, 200, { account: await publicAccount(account), ...session })
}

// ---- Вход на Android через браузер (device authorization) ------------------
if (path === '/api/auth/device/start' && method === 'POST') {
 await rateLimit(req, 'device-start', 15, 15 * 60000)
 const body = await readJson(req).catch(() => ({}))
 await q.deleteExpiredDeviceAuth.run(nowIso())
 const deviceCode = crypto.randomBytes(32).toString('base64url')
 const userCode = await newUserCode()
 const now = nowIso()
 const expires = new Date(Date.now() + 10 * 60000).toISOString()
 const id = crypto.randomUUID()
 await q.insertDeviceAuth.run(
 id, sha256(deviceCode), userCode,
 sanitizeLabel(body.deviceId), sanitizeLabel(body.deviceLabel, 'Android'),
 now, expires
 )
 const site = config.publicSiteUrl || ('http://' + String(req.headers.host || ('localhost:' + config.port)))
 return send(res, 200, {
 deviceCode,
 userCode: userCodeLabel(userCode),
 verificationUri: site + '/account',
 verificationUriComplete: site + '/account?device=' + encodeURIComponent(userCodeLabel(userCode)),
 expiresIn: 600,
 interval: 3
 })
}

if (path === '/api/auth/device/poll' && method === 'POST') {
 await rateLimit(req, 'device-poll', 120, 15 * 60000)
 const body = await readJson(req)
 if (typeof body.deviceCode !== 'string' || body.deviceCode.length < 20 || body.deviceCode.length > 200) {
 throw new HttpError(400, 'INVALID_DEVICE_CODE', 'Device code is invalid')
 }
 const row = await q.deviceAuthByHash.get(sha256(body.deviceCode))
 if (!row) throw new HttpError(404, 'DEVICE_NOT_FOUND', 'Device authorization was not found')
 if (Date.parse(row.expires_at) <= Date.now()) throw new HttpError(410, 'DEVICE_EXPIRED', 'Device authorization expired')
 if (row.status === 'denied') throw new HttpError(403, 'DEVICE_DENIED', 'Authorization was denied')
 if (row.status === 'consumed') throw new HttpError(409, 'DEVICE_CONSUMED', 'Authorization was already used')
 if (row.status === 'approved') {
 const consumed = await q.consumeDeviceAuth.run(nowIso(), row.id)
 if (!Number(consumed.changes || 0)) throw new HttpError(409, 'DEVICE_CONSUMED', 'Authorization was already used')
 const account = await q.accountById.get(row.account_id)
 if (!account) throw new HttpError(410, 'DEVICE_EXPIRED', 'Account no longer exists')
 const session = await createSession(account.id, 'Android · ' + (row.device_label || 'устройство'))
 return send(res, 200, { status: 'approved', account: await publicAccount(account), ...session })
 }
 return send(res, 200, { status: 'pending', interval: 3 })
}

if (path === '/api/auth/device/approve' && method === 'POST') {
 await rateLimit(req, 'device-approve', 20, 15 * 60000)
 const { account } = await requireAccount(req)
 const body = await readJson(req)
 const code = normalizeUserCode(body.userCode)
 const row = await q.deviceAuthByUserCode.get(code)
 if (!row) throw new HttpError(404, 'DEVICE_NOT_FOUND', 'Device code was not found')
 if (Date.parse(row.expires_at) <= Date.now()) throw new HttpError(410, 'DEVICE_EXPIRED', 'Device code expired')
 if (row.status === 'approved' && row.account_id === account.id) {
 return send(res, 200, { ok: true, userCode: userCodeLabel(row.user_code), deviceLabel: row.device_label })
 }
 if (row.status !== 'pending') throw new HttpError(409, 'DEVICE_USED', 'Device code is no longer available')
 const result = await q.approveDeviceAuth.run(account.id, nowIso(), row.id)
 if (!Number(result.changes || 0)) throw new HttpError(409, 'DEVICE_USED', 'Device code is no longer available')
 return send(res, 200, { ok: true, userCode: userCodeLabel(row.user_code), deviceLabel: row.device_label })
}

if (path === '/api/auth/device/deny' && method === 'POST') {
 await rateLimit(req, 'device-deny', 20, 15 * 60000)
 const { account } = await requireAccount(req)
 const body = await readJson(req)
 const code = normalizeUserCode(body.userCode)
 const row = await q.deviceAuthByUserCode.get(code)
 if (!row) throw new HttpError(404, 'DEVICE_NOT_FOUND', 'Device code was not found')
 if (row.status === 'approved' && row.account_id === account.id) {
 throw new HttpError(409, 'DEVICE_ALREADY_APPROVED', 'Device is already approved')
 }
 if (row.status !== 'pending') throw new HttpError(409, 'DEVICE_USED', 'Device code is no longer available')
 await q.denyDeviceAuth.run(nowIso(), row.id)
 return send(res, 200, { ok: true })
}

// AUTH_EXTENSION

if (path === '/api/auth/me' && method === 'GET') {
    const { account } = await requireAccount(req)
    return send(res, 200, { account: await publicAccount(account) })
  }

  if (path === '/api/auth/logout' && method === 'POST') {
    const { tokenHash } = await requireAccount(req)
    await q.deleteSession.run(tokenHash)
    return send(res, 200, { ok: true })
  }

  if (path === '/api/auth/sessions' && method === 'GET') {
    const { account, tokenHash } = await requireAccount(req)
    const rows = await q.sessionsByAccount.all(account.id, nowIso())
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
    const result = await q.deleteOtherSessions.run(account.id, tokenHash)
    return send(res, 200, { ok: true, removed: Number(result.changes || 0) })
  }

  const sessionMatch = /^\/api\/auth\/sessions\/([a-f0-9]{64})$/.exec(path)
  if (sessionMatch && method === 'DELETE') {
    const { account, tokenHash } = await requireAccount(req)
    const target = sessionMatch[1]
    if (target === tokenHash) throw new HttpError(400, 'CURRENT_SESSION', 'Current session cannot be revoked here')
    const result = await q.deleteSessionForAccount.run(target, account.id)
    if (!Number(result.changes || 0)) throw new HttpError(404, 'SESSION_NOT_FOUND', 'Session not found')
    return send(res, 200, { ok: true })
  }

  if (path === '/api/auth/profile' && method === 'PATCH') {
    const { account } = await requireAccount(req)
    const body = await readJson(req)
    const name = normalizeName(body.name)
    await q.updateName.run(name, account.id)
    return send(res, 200, { account: await publicAccount(await q.accountById.get(account.id)) })
  }

  if (path === '/api/auth/password' && method === 'POST') {
    await rateLimit(req, 'password', 6, 15 * 60000)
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
    await q.updatePassword.run(hash, salt, account.id)
    await q.deleteOtherSessions.run(account.id, tokenHash)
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
    await q.deleteAccount.run(account.id)
    return send(res, 200, { ok: true })
  }

  // ---- Обзор подписки и приватность ------------------------------------------
if (path === '/api/account/overview' && method === 'GET') {
 const { account, tokenHash } = await requireAccount(req)
 const licenses = await Promise.all((await q.keysByAccount.all(account.id)).map((row) => accountLicenseView(row)))
 const sessions = (await q.sessionsByAccount.all(account.id, nowIso())).map((row) => ({
 id: row.token_hash,
 createdAt: row.created_at,
 lastSeenAt: row.last_seen_at,
 expiresAt: row.expires_at,
 label: row.client_label || 'Браузер',
 current: row.token_hash === tokenHash
 }))
 const orders = await Promise.all((await q.ordersByEmail.all(account.email)).map((row) => orderView(row)))
 return send(res, 200, {
 account: await publicAccount(account),
 licenses,
 sessions,
 orders,
 serverTime: nowIso()
 })
}

if (path === '/api/account/privacy' && method === 'PATCH') {
 const { account } = await requireAccount(req)
 const body = await readJson(req)
 if (typeof body.telemetry !== 'boolean') {
 throw new HttpError(400, 'INVALID_PRIVACY', 'telemetry must be a boolean')
 }
 await q.updatePrivacy.run(body.telemetry ? 1 : 0, nowIso(), account.id)
 return send(res, 200, { account: await publicAccount(await q.accountById.get(account.id)) })
}

if (path === '/api/account/diagnostics' && method === 'GET') {
  await rateLimit(req, 'diagnostics-list', 90, 60 * 60000)
  const { account } = await requireFeature(req, 'diagnostics-history')
  return send(res, 200, {
    runs: await accountDiagnosticsRuns(account.id),
    retentionDays: config.diagnosticsRetentionDays,
    limit: 100
  })
}

if (path === '/api/account/diagnostics' && method === 'POST') {
  await rateLimit(req, 'diagnostics-upload', 20, 15 * 60000)
  const { account } = await requireFeature(req, 'diagnostics-history')
  const body = await readJson(req)
  const { runs, stale } = validateDiagnosticsUpload(body)
  let accepted = 0
  const receivedAt = nowIso()
  await db.transaction(async () => {
    for (const run of runs) {
      const result = await q.insertDiagnosticsRun.run(
        account.id, run.id, run.appVersion, run.createdAt, run.tookMs, run.total,
        run.ok, run.warn, run.fail, run.issues, receivedAt
      )
      accepted += Number(result?.changes || 0)
    }
    await q.trimDiagnosticsRuns.run(account.id, account.id)
  })
  return send(res, 200, {
    accepted,
    skippedStale: stale,
    runs: await accountDiagnosticsRuns(account.id),
    retentionDays: config.diagnosticsRetentionDays,
    limit: 100
  })
}

if (path === '/api/account/diagnostics' && method === 'DELETE') {
  await rateLimit(req, 'diagnostics-clear', 10, 15 * 60000)
  const { account } = await requireFeature(req, 'diagnostics-history')
  const result = await q.deleteAllDiagnosticsRuns.run(account.id)
  return send(res, 200, { removed: Number(result?.changes || 0) })
}

const accountDiagnosticsMatch = /^\/api\/account\/diagnostics\/([A-Za-z0-9-]{8,64})$/.exec(path)
if (accountDiagnosticsMatch && method === 'DELETE') {
  await rateLimit(req, 'diagnostics-delete', 30, 15 * 60000)
  const { account } = await requireFeature(req, 'diagnostics-history')
  const result = await q.deleteDiagnosticsRun.run(account.id, accountDiagnosticsMatch[1])
  return send(res, 200, { removed: Number(result?.changes || 0) })
}

// ---- Облачный зашифрованный бэкап профилей (Pro) --------------------------
// Сервер хранит только непрозрачный конверт AES-256-GCM. Пароль и расшифрованные
// данные сюда не попадают; список отдаёт исключительно метаданные.
if (path === '/api/account/profile-backups' && method === 'GET') {
  await rateLimit(req, 'profile-backup-list', 90, 60 * 60000)
  const { account } = await requireFeature(req, 'profiles-sync')
  return send(res, 200, {
    backups: await accountCloudProfileBackups(account.id),
    retentionDays: config.profileBackupRetentionDays,
    limit: CLOUD_PROFILE_BACKUP_LIMIT,
    maxBytes: CLOUD_PROFILE_BACKUP_MAX_BYTES
  })
}

if (path === '/api/account/profile-backups' && method === 'POST') {
  await rateLimit(req, 'profile-backup-upload', 10, 15 * 60000)
  const { account } = await requireFeature(req, 'profiles-sync')
  const body = await readJson(req, CLOUD_PROFILE_BACKUP_MAX_BYTES + 16 * 1024)
  rejectUnknownKeys(body, ['consent', 'envelope'], 'INVALID_PROFILE_BACKUP_UPLOAD', 'Body contains unknown fields')
  if (body.consent !== true) {
    throw new HttpError(400, 'PROFILE_BACKUP_CONSENT_REQUIRED', 'Explicit encrypted-backup consent is required')
  }
  const envelope = validateCloudProfileBackupEnvelope(body.envelope)
  const id = crypto.randomUUID()
  const receivedAt = nowIso()
  await db.transaction(async () => {
    // На PostgreSQL два устройства могли одновременно увидеть четыре копии и
    // обе вставить пятую. Блокировка строки аккаунта сериализует загрузки.
    if (db.kind === 'postgres') await q.lockProfileBackupOwner.get(account.id)
    await q.deleteOldProfileBackups.run(account.id, cloudProfileBackupCutoff())
    const count = Number((await q.countProfileBackups.get(account.id))?.c || 0)
    if (count >= CLOUD_PROFILE_BACKUP_LIMIT) {
      throw new HttpError(409, 'PROFILE_BACKUP_LIMIT_REACHED', 'Cloud backup limit is reached')
    }
    await q.insertProfileBackup.run(
      account.id, id, envelope.appVersion, envelope.createdAt, envelope.bytes, envelope.raw, receivedAt
    )
  })
  return send(res, 200, {
    backup: {
      id,
      appVersion: envelope.appVersion,
      createdAt: envelope.createdAt,
      bytes: envelope.bytes,
      receivedAt
    },
    backups: await accountCloudProfileBackups(account.id),
    retentionDays: config.profileBackupRetentionDays,
    limit: CLOUD_PROFILE_BACKUP_LIMIT,
    maxBytes: CLOUD_PROFILE_BACKUP_MAX_BYTES
  })
}

if (path === '/api/account/profile-backups' && method === 'DELETE') {
  await rateLimit(req, 'profile-backup-clear', 10, 15 * 60000)
  const { account } = await requireFeature(req, 'profiles-sync')
  const result = await q.deleteAllProfileBackups.run(account.id)
  return send(res, 200, { removed: Number(result?.changes || 0) })
}

const cloudProfileBackupMatch = CLOUD_PROFILE_BACKUP_PATH_RE.exec(path)
if (cloudProfileBackupMatch && method === 'GET') {
  await rateLimit(req, 'profile-backup-download', 30, 15 * 60000)
  const { account } = await requireFeature(req, 'profiles-sync')
  const row = await q.profileBackupById.get(account.id, cloudProfileBackupMatch[1])
  if (!row || row.created_at < cloudProfileBackupCutoff()) {
    if (row) await q.deleteProfileBackup.run(account.id, row.id)
    throw new HttpError(404, 'PROFILE_BACKUP_NOT_FOUND', 'Encrypted backup was not found')
  }
  return send(res, 200, {
    backup: { ...cloudProfileBackupView(row), envelope: row.envelope }
  })
}

if (cloudProfileBackupMatch && method === 'DELETE') {
  await rateLimit(req, 'profile-backup-delete', 30, 15 * 60000)
  const { account } = await requireFeature(req, 'profiles-sync')
  const result = await q.deleteProfileBackup.run(account.id, cloudProfileBackupMatch[1])
  return send(res, 200, { removed: Number(result?.changes || 0) })
}

if (path === '/api/account/trial' && method === 'POST') {
 await rateLimit(req, 'trial-start', 3, 24 * 60 * 60000)
 const { account } = await requireAccount(req)
 const current = await subscriptionFor(account)
 if (current.status === 'active') throw new HttpError(409, 'ALREADY_ACTIVE', 'Subscription is already active')
 if (account.trial_started_at) throw new HttpError(409, 'TRIAL_USED', 'Trial was already used')
 const expires = new Date(Date.now() + 7 * 864e5).toISOString()
 await q.startTrial.run(expires, nowIso(), account.id)
 return send(res, 200, { account: await publicAccount(await q.accountById.get(account.id)) })
}

// ACCOUNT_EXTENSION

// ---- Личный кабинет лицензий -------------------------------------------------
  if (path === '/api/account/licenses' && method === 'GET') {
    const { account } = await requireAccount(req)
    const rows = await q.keysByAccount.all(account.id)
    return send(res, 200, { licenses: await Promise.all(rows.map((row) => accountLicenseView(row))) })
  }

  if (path === '/api/account/licenses/claim' && method === 'POST') {
    await rateLimit(req, 'license-claim', 10, 15 * 60000)
    const { account } = await requireAccount(req)
    const body = await readJson(req)
    const key = normalizeKey(body.key)
    if (!key) throw new HttpError(400, 'INVALID_KEY', 'Key format is invalid')
    const row = await q.keyByHash.get(keyHash(key))
    if (!row) throw new HttpError(404, 'KEY_NOT_FOUND', 'Key was not found')
    if (row.revoked_at) throw new HttpError(403, 'KEY_REVOKED', 'Key was revoked')
    if (Date.parse(row.expires_at) <= Date.now()) throw new HttpError(403, 'KEY_EXPIRED', 'Key has expired')
    if (row.account_id && row.account_id !== account.id) {
      throw new HttpError(409, 'LICENSE_ALREADY_CLAIMED', 'License is already linked to another account')
    }
    if (!row.account_id) {
      const claimed = await q.claimKey.run(account.id, row.id, account.id)
      // Между проверкой и UPDATE ключ мог забрать другой аккаунт. Без проверки
      // changes проигравший гонку всё равно получал бы карточку чужой лицензии.
      if (!Number(claimed.changes || 0)) {
        throw new HttpError(409, 'LICENSE_ALREADY_CLAIMED', 'License is already linked to another account')
      }
      await q.insertLicenseEvent.run(row.id, 'claim', 'account', null, nowIso())
    }
    return send(res, 200, { license: await accountLicenseView(await q.keyDetail.get(row.id)) })
  }

  const accountLicenseMatch = /^\/api\/account\/licenses\/([A-Za-z0-9-]{8,64})$/.exec(path)
  if (accountLicenseMatch && method === 'GET') {
    const { account } = await requireAccount(req)
    await ownedLicenseOrThrow(account.id, accountLicenseMatch[1])
    return send(res, 200, { license: await accountLicenseView(await q.keyDetail.get(accountLicenseMatch[1])) })
  }

  const accountDeviceMatch = /^\/api\/account\/licenses\/([A-Za-z0-9-]{8,64})\/devices\/(\d+)$/.exec(path)
  if (accountDeviceMatch && method === 'DELETE') {
    const { account } = await requireAccount(req)
    const license = await ownedLicenseOrThrow(account.id, accountDeviceMatch[1])
    const device = await ownedDeviceOrThrow(account.id, accountDeviceMatch[2])
    if (!device.deactivated_at && !device.blocked_at) {
      await q.deactivateActivationAccount.run(nowIso(), device.id)
      await q.insertLicenseEvent.run(license.id, 'release', 'account', null, nowIso())
    }
    return send(res, 200, { license: await accountLicenseView(await q.keyDetail.get(license.id)) })
  }

  if (accountDeviceMatch && method === 'PATCH') {
    const { account } = await requireAccount(req)
    const license = await ownedLicenseOrThrow(account.id, accountDeviceMatch[1])
    const device = await ownedDeviceOrThrow(account.id, accountDeviceMatch[2])
    const body = await readJson(req)
    if (typeof body.blocked !== 'boolean') {
      throw new HttpError(400, 'INVALID_BLOCK_STATE', 'blocked must be a boolean')
    }
    const now = nowIso()
    if (body.blocked) {
      await q.blockActivationAccount.run(now, 'Заблокировано владельцем', now, device.id)
      await q.insertLicenseEvent.run(license.id, 'block', 'account', 'device', now)
    } else {
      await q.unblockActivationAccount.run(device.id)
      await q.insertLicenseEvent.run(license.id, 'unblock', 'account', 'device', now)
    }
    return send(res, 200, { license: await accountLicenseView(await q.keyDetail.get(license.id)) })
  }

  if (path === '/api/orders' && method === 'POST') {
    await rateLimit(req, 'order-create', 8, 60 * 60000)
    const body = await readJson(req)
    if (body.acceptTerms !== true) throw new HttpError(400, 'TERMS_REQUIRED', 'Terms must be accepted')
    if (typeof body.productId !== 'string' || !/^pro-\d{1,4}-[1-5]$/.test(body.productId)) {
      throw new HttpError(400, 'UNKNOWN_PRODUCT', 'Unknown product')
    }
    const product = await q.productById.get(body.productId)
    if (!product) throw new HttpError(404, 'UNKNOWN_PRODUCT', 'Product is not available')
    const telegram = normalizeTelegram(body.telegram)
    const email = normalizeOptionalEmail(body.email)
    const note = typeof body.note === 'string' ? body.note.trim().replace(/\s+/g, ' ').slice(0, 240) : null
    const now = nowIso()
    const id = 'ORD-' + crypto.randomBytes(5).toString('hex').toUpperCase()
    await q.insertOrder.run(id, product.id, telegram, email, product.price_rub, note, now, now)
    const order = await q.orderById.get(id)
    return send(res, 201, {
      order: await orderView(order),
      telegramUrl: telegramOrderUrl(order, product),
      telegramSupport: config.telegramSupport || undefined
    })
  }


  if (path === '/api/license/products' && method === 'GET') {
    return send(res, 200, { products: (await q.productsActive.all()).map(productView) })
  }

  if (path === '/api/license/activate' && method === 'POST') {
    await rateLimit(req, 'license-activate', 12, 15 * 60000)
    const body = await readJson(req)
    const key = normalizeKey(body.key)
    if (!key) throw new HttpError(400, 'INVALID_KEY', 'Key format is invalid')
    if (typeof body.deviceId !== 'string' || !/^[A-Za-z0-9-]{16,128}$/.test(body.deviceId)) {
      throw new HttpError(400, 'INVALID_DEVICE', 'deviceId is invalid')
    }
    const deviceLabel = typeof body.deviceLabel === 'string'
      ? body.deviceLabel.trim().replace(/\s+/g, ' ').slice(0, 60)
      : ''
    const row = await q.keyByHash.get(keyHash(key))
    if (!row) throw new HttpError(404, 'KEY_NOT_FOUND', 'Key was not found')
    if (row.revoked_at) throw new HttpError(403, 'KEY_REVOKED', 'Key was revoked')
    if (Date.parse(row.expires_at) <= Date.now()) throw new HttpError(403, 'KEY_EXPIRED', 'Key has expired')

    const dh = deviceHash(body.deviceId)
    const now = nowIso()
    let activation = await q.activationByDevice.get(row.id, dh)
    if (activation?.blocked_at) {
      throw new HttpError(403, 'DEVICE_BLOCKED', 'This device is blocked for the license')
    }

    await db.transaction(async () => {
      if (!activation || activation.deactivated_at) {
        const active = Number((await q.activeActivationCount.get(row.id)).c)
        if (active >= row.max_activations) throw new HttpError(409, 'ACTIVATION_LIMIT', 'Activation limit reached')
        if (activation) await q.reactivateDevice.run(now, now, deviceLabel || activation.device_label, activation.id)
        else await q.insertActivation.run(row.id, dh, deviceLabel || null, now, now)
        await q.insertLicenseEvent.run(row.id, 'activate', 'app', null, now)
      } else {
        await q.touchActivation.run(now, activation.id)
        await q.insertLicenseEvent.run(row.id, 'seen', 'app', null, now)
      }

 })
 const fresh = await q.keyDetail.get(row.id)
    return send(res, 200, {
      license: signLicense(row),
      key: await keyView(fresh),
      expiresAt: row.expires_at
    })
  }

  if (path === '/api/license/release' && method === 'POST') {
    await rateLimit(req, 'license-release', 20, 15 * 60000)
    const body = await readJson(req)
    const key = normalizeKey(body.key)
    const keyId = typeof body.keyId === 'string' ? body.keyId.trim() : ''
    if (!key && !keyId) throw new HttpError(400, 'INVALID_KEY', 'Key format is invalid')
    if (typeof body.deviceId !== 'string' || !/^[A-Za-z0-9-]{16,128}$/.test(body.deviceId)) {
      throw new HttpError(400, 'INVALID_DEVICE', 'deviceId is invalid')
    }
    // Приложение хранит подписанный UW2 и keyId, а не исходный короткий ключ.
    // Поиск по keyId позволяет освободить слот, не сохраняя ключ в открытом виде.
    const row = keyId ? await q.keyById.get(keyId) : await q.keyByHash.get(keyHash(key))
    if (row) {
      const activation = await q.activationByDevice.get(row.id, deviceHash(body.deviceId))
      if (activation && !activation.deactivated_at) {
        const now = nowIso()
        await q.deactivateDevice.run(now, activation.id)
        await q.insertLicenseEvent.run(row.id, 'release', 'app', null, now)
      }
    }
    return send(res, 200, { ok: true })
  }

  if (path === '/api/telemetry' && method === 'POST') {
    await rateLimit(req, 'telemetry', 120, 60000)
    const body = await readJson(req)
    const { installId, events } = validateTelemetry(body)
    const now = nowIso()

    await db.transaction(async () => {
      for (const event of events) {
        await q.insertEvent.run(
          installId, event.name, event.appVersion, event.os, event.arch,
          event.locale, event.props, CONSENT_VERSION, now
        )
      }

 })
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
    const now = nowIso()
    const in7 = new Date(Date.now() + 7 * 864e5).toISOString()
    const licenses = await q.licenseCounts.get(now, now, in7)
    return send(res, 200, {
      generatedAt: now,
      accounts: {
        total: (await q.accountCount.get()).c,
        new7d: (await q.newAccounts.get(since7)).c,
        activeSessions: (await q.activeSessions.get(now)).c
      },
      licenses: {
        total: Number(licenses.total || 0),
        active: Number(licenses.active || 0),
        expiring7d: Number(licenses.expiring || 0),
        revoked: Number(licenses.revoked || 0),
        activations: Number((await q.activationCount.get()).c || 0)
      },
      orders: Object.fromEntries((await q.orderCounts.all()).map((row) => [row.status, Number(row.c || 0)])),
      telemetry: {
        installs30d: (await q.installCount.get(since30)).c,
        events24h: (await q.eventCount.get(since24)).c,
        daily: await q.daily.all(since30),
        topEvents: await q.topEvents.all(since30),
        versions: await q.versions.all(since30),
        platforms: await q.platforms.all(since30)
      }
    })
  }


  if (path === '/api/admin/products' && method === 'GET') {
    requireAdmin(req)
    return send(res, 200, { products: (await q.productsAll.all()).map(productView) })
  }

  if (path === '/api/admin/keys' && method === 'GET') {
    requireAdmin(req)
    const limit = Math.min(200, Math.max(1, Number(url.searchParams.get('limit')) || 50))
    const offset = Math.max(0, Number(url.searchParams.get('offset')) || 0)
    const search = String(url.searchParams.get('q') || '').trim()
    const rows = search
      ? await q.keysSearch.all('%' + search + '%', '%' + search + '%', '%' + search + '%', '%' + search + '%', limit, offset)
      : await q.keysPage.all(limit, offset)
    return send(res, 200, {
      keys: await Promise.all(rows.map((row) => keyView(row))),
      total: (await q.keyCount.get()).c,
      limit,
      offset
    })
  }

  const keyMatch = /^\/api\/admin\/keys\/([0-9a-f-]{36})(?:\/(revoke|reset|extend))?$/.exec(path)
  if (keyMatch) {
    requireAdmin(req)
    const row = await q.keyById.get(keyMatch[1])
    if (!row) throw new HttpError(404, 'KEY_NOT_FOUND', 'Key was not found')
    const action = keyMatch[2]
    if (!action && method === 'GET') {
      const detail = await q.keyDetail.get(row.id)
      return send(res, 200, { key: await keyView(detail, true) })
    }
    if (action === 'revoke' && method === 'POST') {
      const body = await readJson(req)
      const reason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 240) : ''
      const now = nowIso()
      await q.revokeKey.run(now, reason || null, row.id)
      await q.deactivateKeyDevices.run(now, row.id)
      await q.insertLicenseEvent.run(row.id, 'revoke', 'admin', reason || null, now)
      await audit(req, 'key.revoke', row.id, { reason })
      return send(res, 200, { key: await keyView(await q.keyDetail.get(row.id), true) })
    }
    if (action === 'reset' && method === 'POST') {
      const now = nowIso()
      const result = await q.deactivateKeyDevices.run(now, row.id)
      await q.insertLicenseEvent.run(row.id, 'reset', 'admin', 'slots released', now)
      await audit(req, 'key.reset', row.id, { released: Number(result.changes || 0) })
      return send(res, 200, { key: await keyView(await q.keyDetail.get(row.id), true) })
    }
    if (action === 'extend' && method === 'POST') {
      const body = await readJson(req)
      const days = Number(body.days)
      if (!Number.isFinite(days) || days < 1 || days > 3650) {
        throw new HttpError(400, 'INVALID_DAYS', 'days must be between 1 and 3650')
      }
      const base = Math.max(Date.now(), Date.parse(row.expires_at))
      const expires = new Date(base + days * 864e5).toISOString()
      await q.extendKey.run(expires, row.id)
      await q.insertLicenseEvent.run(row.id, 'extend', 'admin', String(days), nowIso())
      await audit(req, 'key.extend', row.id, { days, expiresAt: expires })
      return send(res, 200, { key: await keyView(await q.keyDetail.get(row.id), true) })
    }
    throw new HttpError(405, 'METHOD_NOT_ALLOWED', 'Method not allowed')
  }

  if (path === '/api/admin/keys' && method === 'POST') {
    requireAdmin(req)
    if (!config.keyPepper) throw new HttpError(503, 'KEY_PEPPER_MISSING', 'LICENSE_KEY_PEPPER is not configured')
    const body = await readJson(req)
    const count = Math.min(50, Math.max(1, Number(body.count) || 1))
    const product = body.productId ? await q.productById.get(String(body.productId)) : null
    if (body.productId && !product) throw new HttpError(400, 'UNKNOWN_PRODUCT', 'Product was not found')
    const days = product ? product.term_days : Number(body.days)
    const maxActivations = product ? product.max_activations : Number(body.maxActivations || 1)
    const features = product ? JSON.parse(product.features || '[]') : body.features
    const created = []
    for (let i = 0; i < count; i++) {
      created.push(await issueKey({
        productId: product ? product.id : null,
        days,
        maxActivations,
        features,
        email: body.email,
        note: body.note,
        createdBy: 'admin'
      }))
    }
    await audit(req, 'key.issue', null, {
      count,
      productId: product ? product.id : null,
      days,
      maxActivations,
      ids: created.map((item) => item.id)
    })
    return send(res, 201, {
      keys: await Promise.all(created.map(async (item) => ({ key: item.key, ...(await keyView(await q.keyDetail.get(item.id))) }))),
      count
    })
  }

  if (path === '/api/admin/orders' && method === 'GET') {
 requireAdmin(req)
 const limit = Math.min(200, Math.max(1, Number(url.searchParams.get('limit')) || 100))
 const status = String(url.searchParams.get('status') || 'all')
 const rows = (await q.ordersAll.all(status === 'all' ? 200 : 1000))
 .filter((row) => status === 'all' || row.status === status)
 .slice(0, limit)
 return send(res, 200, {
 orders: await Promise.all(rows.map((row) => orderView(row))),
 counts: Object.fromEntries((await q.orderCounts.all()).map((row) => [row.status, Number(row.c || 0)])),
 telegramSupport: config.telegramSupport || undefined
 })
}

const orderMatch = /^\/api\/admin\/orders\/(ORD-[A-F0-9]{10})(?:\/(status|issue))?$/.exec(path)
if (orderMatch) {
 requireAdmin(req)
 const order = await q.orderById.get(orderMatch[1])
 if (!order) throw new HttpError(404, 'ORDER_NOT_FOUND', 'Order was not found')
 const action = orderMatch[2]
 if (!action && method === 'GET') {
 return send(res, 200, { order: await orderView(order) })
 }
 if (action === 'status' && method === 'PATCH') {
 const body = await readJson(req)
 const allowed = new Set(['new', 'contacted', 'paid', 'cancelled', 'refunded'])
 const status = String(body.status || '')
 if (!allowed.has(status)) throw new HttpError(400, 'INVALID_STATUS', 'Unknown order status')
 if (order.status === 'fulfilled') throw new HttpError(409, 'ORDER_FULFILLED', 'Fulfilled order cannot change status')
 const now = nowIso()
 await q.updateOrderStatus.run(status, now, status === 'paid' ? now : null, order.id)
 await audit(req, 'order.status', order.id, { status })
 return send(res, 200, { order: await orderView(await q.orderById.get(order.id)) })
 }
 if (action === 'issue' && method === 'POST') {
 if (order.license_key_id) throw new HttpError(409, 'ORDER_ALREADY_ISSUED', 'Order already has a license')
 if (order.status === 'cancelled' || order.status === 'refunded') {
 throw new HttpError(409, 'ORDER_CLOSED', 'Cancelled order cannot be issued')
 }
 const body = await readJson(req)
 const product = await q.productAnyById.get(order.product_id)
 if (!product) throw new HttpError(409, 'UNKNOWN_PRODUCT', 'Product no longer exists')
 const created = await issueKey({
 productId: product.id,
 days: product.term_days,
 maxActivations: product.max_activations,
 features: JSON.parse(product.features || '[]'),
 email: order.email || undefined,
 note: 'Заказ ' + order.id,
 createdBy: 'order',
 orderId: order.id
 })
 const now = nowIso()
 const adminNote = typeof body.adminNote === 'string' ? body.adminNote.trim().slice(0, 240) : null
 await q.fulfillOrder.run(created.id, now, now, adminNote, order.id)
 await audit(req, 'order.issue', order.id, { keyId: created.id, productId: product.id })
 return send(res, 201, {
 key: created.key,
 message: 'Underworld Pro · ' + product.name + '\nКлюч: ' + created.key +
 '\nАктивация: приложение → Pro → Вставить ключ.',
 order: await orderView(await q.orderById.get(order.id))
 })
 }
 throw new HttpError(405, 'METHOD_NOT_ALLOWED', 'Method is not allowed')
}

if (path === '/api/admin/audit' && method === 'GET') {
 requireAdmin(req)
 const limit = Math.min(100, Math.max(1, Number(url.searchParams.get('limit')) || 50))
 const offset = Math.max(0, Number(url.searchParams.get('offset')) || 0)
 return send(res, 200, {
 audit: (await q.auditPage.all(limit, offset)).map((row) => ({
 id: row.id,
 actor: row.actor,
 action: row.action,
 target: row.target,
 detail: row.detail ? JSON.parse(row.detail) : null,
 createdAt: row.created_at
 })),
 limit,
 offset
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
 const result = await cleanupExpiredData()
 return send(res, 200, {
 deleted: result.telemetryDeleted,
 licenseDeleted: result.licenseDeleted,
 cutoff: result.telemetryCutoff,
 licenseCutoff: result.licenseCutoff,
 auditDeleted: result.auditDeleted,
 auditCutoff: result.auditCutoff,
 retentionDays: config.retentionDays,
 licenseRetentionDays: config.licenseRetentionDays,
 auditRetentionDays: config.auditRetentionDays
 })
}

if (path === '/config.js' && method === 'GET') {
 return sendSiteFile(res, 'config.js', 'text/javascript')
}
if (path === '/assets/favicon.svg' && method === 'GET') {
 return sendSiteFile(res, 'assets/favicon.svg', 'image/svg+xml')
 }
 if ((path === '/account' || path === '/account/') && method === 'GET') {
 const publicSite = config.publicSiteUrl || config.origins[0] || ''
 if (publicSite && !existsSync(resolve(SITE_ROOT, 'account.html'))) return redirect(res, publicSite + '/account')
 return sendSiteFile(res, 'account.html', 'text/html')
 }
if (path === '/account.js' && method === 'GET') {
 return sendSiteFile(res, 'account.js', 'text/javascript')
 }
if (path === '/account.css' && method === 'GET') {
 return sendSiteFile(res, 'account.css', 'text/css')
 }

if ((path === '/admin' || path === '/admin/') && method === 'GET') {
    return sendAdminFile(res, 'admin.html', 'text/html')
  }
  if (path === '/admin/app.js' && method === 'GET') {
    return sendAdminFile(res, 'admin.js', 'text/javascript')
  }
  if (path === '/admin/styles.css' && method === 'GET') {
    return sendAdminFile(res, 'admin.css', 'text/css')
  }
  if (path === '/admin/favicon.svg' && method === 'GET') {
    return sendAdminFile(res, 'favicon.svg', 'image/svg+xml')
  }
  if (path === '/' && method === 'GET') {
    res.writeHead(302, { location: '/admin', 'cache-control': 'no-store' })
    return res.end()
  }

  throw new HttpError(404, 'NOT_FOUND', 'Route not found')
}

// Очистка персональных данных: просроченные сессии, старая телеметрия и
// записи ключей через 12 месяцев после окончания/отзыва (настраивается).
async function cleanupExpiredData() {
  const now = nowIso()
  await q.deleteExpiredSessions.run(now)
  const telemetryCutoff = new Date(Date.now() - config.retentionDays * 864e5).toISOString()
  const licenseCutoff = new Date(Date.now() - config.licenseRetentionDays * 864e5).toISOString()
  const auditCutoff = new Date(Date.now() - config.auditRetentionDays * 864e5).toISOString()
  const telemetry = await db.prepare('DELETE FROM telemetry_events WHERE created_at < ?').run(telemetryCutoff)
  const licenses = await db
    .prepare(
      "DELETE FROM license_keys WHERE " +
        "(status = 'revoked' AND COALESCE(revoked_at, expires_at) < ?) OR " +
        "(status != 'revoked' AND expires_at < ?)"
    )
    .run(licenseCutoff, licenseCutoff)
  const audit = await db.prepare('DELETE FROM admin_audit WHERE created_at < ?').run(auditCutoff)
  return {
    telemetryDeleted: Number(telemetry.changes),
    licenseDeleted: Number(licenses.changes),
    auditDeleted: Number(audit.changes),
    telemetryCutoff,
    licenseCutoff,
    auditCutoff
  }
}

export async function handler(req, res) {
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
}

export default handler

const isServerless = process.env.VERCEL === '1'
const server = isServerless ? null : http.createServer(handler)

if (server) server.listen(config.port, config.host, async () => {
  console.log('[underworld-api] v' + VERSION + ' listening on http://' + config.host + ':' + config.port)
  console.log('[underworld-api] db:', db.kind === 'postgres' ? 'supabase:' + db.schema : config.dbPath)
  if (!config.adminToken) console.warn('[underworld-api] ADMIN_TOKEN is empty - admin API disabled')
  if (!privateKey) console.warn('[underworld-api] license signing disabled - set LICENSE_PRIVATE_KEY_PATH')
  try {
    const cleanup = await cleanupExpiredData()
    if (cleanup.telemetryDeleted > 0) {
      console.log('[underworld-api] retention removed', cleanup.telemetryDeleted, 'telemetry events')
    }
    if (cleanup.licenseDeleted > 0) {
      console.log('[underworld-api] retention removed', cleanup.licenseDeleted, 'license records')
    }
    if (cleanup.auditDeleted > 0) {
      console.log('[underworld-api] retention removed', cleanup.auditDeleted, 'audit records')
    }
  } catch (error) {
    console.error('[underworld-api] cleanup failed:', error.message)
  }
  setInterval(() => {
 cleanupExpiredData().catch((error) => {
 console.error('[underworld-api] scheduled cleanup failed:', error.message)
 })
}, 24 * 60 * 60 * 1000).unref()
})

function shutdown(signal) {
 console.log('[underworld-api]', signal, '- shutting down')
 server.close(async () => {
 try { await db.close() } catch {}
 process.exit(0)
 })
 setTimeout(() => process.exit(1), 5000).unref()
}
process.on('SIGINT', () => shutdown('SIGINT'))
process.on('SIGTERM', () => shutdown('SIGTERM'))
