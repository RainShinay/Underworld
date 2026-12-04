import { spawn } from 'node:child_process'
import crypto from 'node:crypto'
import { rm, mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

const port = 8799
const base = 'http://127.0.0.1:' + port
const admin = 'test-admin-' + crypto.randomBytes(8).toString('hex')
const dir = await mkdtemp(join(tmpdir(), 'underworld-api-'))
const dbPath = join(dir, 'test.db')
const serverPath = new URL('../src/server.mjs', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')
const keyPair = crypto.generateKeyPairSync('ed25519')
const privateKeyPath = join(dir, 'license-private.pem')
await writeFile(privateKeyPath, keyPair.privateKey.export({ type: 'pkcs8', format: 'pem' }))
const keyPepper = crypto.randomBytes(32).toString('hex')
const supabaseUrl = String(process.env.TEST_SUPABASE_DB_URL || '').trim()
const supabaseSchema = String(process.env.TEST_SUPABASE_DB_SCHEMA || '').trim()
if (Boolean(supabaseUrl) !== Boolean(supabaseSchema)) throw new Error('Set both TEST_SUPABASE_DB_URL and TEST_SUPABASE_DB_SCHEMA')
if (supabaseSchema && !/^underworld_test_[a-z0-9_]{1,40}$/.test(supabaseSchema)) throw new Error('TEST_SUPABASE_DB_SCHEMA must start with underworld_test_')
const env = {
  ...process.env,
  PORT: String(port),
  HOST: '127.0.0.1',
  DB_PATH: dbPath,
  ADMIN_TOKEN: admin,
  SITE_ORIGIN: 'https://underworld.test',
  LICENSE_PRIVATE_KEY_PATH: privateKeyPath,
  LICENSE_KEY_PEPPER: keyPepper,
  TELEGRAM_SUPPORT: 'underworld_test',
  PUBLIC_SITE_URL: 'https://underworld.test',
  TELEMETRY_RETENTION_DAYS: '90',
 AUTH_DEV_CODES: '1',
 ...(supabaseUrl ? { SUPABASE_DB_URL: supabaseUrl, SUPABASE_DB_SCHEMA: supabaseSchema, SUPABASE_AUTO_MIGRATE: '1' } : {})
}
const child = spawn(process.execPath, [serverPath], { env, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true })
let logs = ''
child.stdout.on('data', (d) => (logs += d))
child.stderr.on('data', (d) => (logs += d))

let failed = 0
function check(name, condition, detail) {
  if (condition) console.log('PASS', name)
  else {
    failed += 1
    console.error('FAIL', name, detail === undefined ? '' : detail)
  }
}
async function req(path, options = {}) {
  const res = await fetch(base + path, {
    ...options,
    headers: { 'content-type': 'application/json', ...(options.headers || {}) },
    body: options.body === undefined ? undefined : JSON.stringify(options.body)
  })
  let json = null
  try { json = await res.json() } catch {}
  return { status: res.status, json }
}
async function waitReady() {
  for (let i = 0; i < 80; i += 1) {
    try {
      const r = await fetch(base + '/api/health')
      if (r.ok) return
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  throw new Error('server did not start:\n' + logs)
}

try {
  await waitReady()
  const health = await req('/api/health')
  check('health', health.status === 200 && health.json.ok === true, health)

// Hacker-проверки: чужой origin не должен получать CORS-разрешение,
// не-JSON тело отсекается до парсинга, а обход каталога не отдаёт исходники.
const foreignCors = await fetch(base + '/api/health', { headers: { origin: 'https://evil.example' } })
check('foreign origin is not reflected by CORS', !foreignCors.headers.get('access-control-allow-origin'), { header: foreignCors.headers.get('access-control-allow-origin') })
const trustedCors = await fetch(base + '/api/health', { headers: { origin: 'https://underworld.test' } })
check('trusted origin gets CORS', trustedCors.headers.get('access-control-allow-origin') === 'https://underworld.test', { header: trustedCors.headers.get('access-control-allow-origin') })
const foreignPreflight = await fetch(base + '/api/account/overview', {
 method: 'OPTIONS',
 headers: { origin: 'https://evil.example', 'access-control-request-method': 'GET' }
})
check('foreign preflight gets no allow-origin', foreignPreflight.status === 204 && !foreignPreflight.headers.get('access-control-allow-origin'), { status: foreignPreflight.status, header: foreignPreflight.headers.get('access-control-allow-origin') })
const nonJson = await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'text/plain' }, body: '{}' })
check('non-json content type rejected', nonJson.status === 415, { status: nonJson.status })
const traversal = await fetch(base + '/assets/%2e%2e/%2e%2e/server/src/server.mjs')
check('path traversal is not served', traversal.status === 404, { status: traversal.status })
const adminTraversal = await fetch(base + '/admin/%2e%2e/%2e%2e/server/src/server.mjs')
check('admin path traversal is not served', adminTraversal.status === 404, { status: adminTraversal.status })

  const email = 'tester+' + Date.now() + '@example.com'
  let password = 'correct-horse-battery'
  const reg = await req('/api/auth/register', {
    method: 'POST',
    body: { email, password, name: '  Test   User ', acceptTerms: true }
  })
  check('register', reg.status === 201 && reg.json.token && reg.json.account.name === 'Test User', reg)
  const token = reg.json.token
  const auth = { authorization: 'Bearer ' + token }

  const duplicate = await req('/api/auth/register', {
    method: 'POST', body: { email, password, acceptTerms: true }
  })
  check('duplicate email rejected', duplicate.status === 409 && duplicate.json.error.code === 'EMAIL_TAKEN', duplicate)

  const weak = await req('/api/auth/register', {
    method: 'POST', body: { email: 'x' + Date.now() + '@example.com', password: 'short', acceptTerms: true }
  })
  check('weak password rejected', weak.status === 400 && weak.json.error.code === 'WEAK_PASSWORD', weak)

  const badLogin = await req('/api/auth/login', { method: 'POST', body: { email, password: 'wrong-password' } })
  check('wrong password rejected', badLogin.status === 401, badLogin)

  const login = await req('/api/auth/login', { method: 'POST', body: { email, password } })
  check('login', login.status === 200 && login.json.account.email === email, login)

  const me = await req('/api/auth/me', { headers: auth })
  check('me', me.status === 200 && me.json.account.email === email, me)

  const rename = await req('/api/auth/profile', { method: 'PATCH', headers: auth, body: { name: 'QA Profile' } })
  check('profile rename', rename.status === 200 && rename.json.account.name === 'QA Profile', rename)

  const badChange = await req('/api/auth/password', { method: 'POST', headers: auth, body: { currentPassword: 'wrong-current', newPassword: 'correct-horse-battery-2' } })
  check('password change rejects wrong current', badChange.status === 401, badChange)

  const weakChange = await req('/api/auth/password', { method: 'POST', headers: auth, body: { currentPassword: password, newPassword: 'short' } })
  check('password change rejects weak password', weakChange.status === 400, weakChange)

  const sameChange = await req('/api/auth/password', { method: 'POST', headers: auth, body: { currentPassword: password, newPassword: password } })
  check('password change rejects same password', sameChange.status === 400, sameChange)

  const changed = await req('/api/auth/password', { method: 'POST', headers: auth, body: { currentPassword: password, newPassword: 'correct-horse-battery-2' } })
  check('password changed', changed.status === 200 && changed.json.ok === true, changed)
  const currentSession = await req('/api/auth/me', { headers: auth })
  check('password change keeps current session', currentSession.status === 200, currentSession)
  const oldLogin = await req('/api/auth/login', { method: 'POST', body: { email, password } })
  check('old password rejected after change', oldLogin.status === 401, oldLogin)
  password = 'correct-horse-battery-2'

  const otherLogin = await req('/api/auth/login', { method: 'POST', body: { email, password } })
  const otherAuth = { authorization: 'Bearer ' + otherLogin.json.token }
  const sessions = await req('/api/auth/sessions', { headers: auth })
  const listed = Array.isArray(sessions.json.sessions) ? sessions.json.sessions : []
  const current = listed.find((item) => item.current)
  const other = listed.find((item) => !item.current)
  check('sessions listed', sessions.status === 200 && listed.length === 2 && current && other, sessions)

  const revokeCurrent = await req('/api/auth/sessions/' + current.id, { method: 'DELETE', headers: auth })
  check('current session cannot be revoked via device list', revokeCurrent.status === 400, revokeCurrent)

  const revokeOther = await req('/api/auth/sessions/' + other.id, { method: 'DELETE', headers: auth })
  check('other session revoked', revokeOther.status === 200 && revokeOther.json.ok === true, revokeOther)
  const otherAfterRevoke = await req('/api/auth/me', { headers: otherAuth })
  check('revoked session is invalid', otherAfterRevoke.status === 401, otherAfterRevoke)

  const thirdLogin = await req('/api/auth/login', { method: 'POST', body: { email, password } })
  const thirdAuth = { authorization: 'Bearer ' + thirdLogin.json.token }
  const revokeAll = await req('/api/auth/sessions', { method: 'DELETE', headers: auth })
  check('other sessions revoked in bulk', revokeAll.status === 200 && revokeAll.json.removed >= 1, revokeAll)
  const thirdAfter = await req('/api/auth/me', { headers: thirdAuth })
  check('bulk revoked session is invalid', thirdAfter.status === 401, thirdAfter)
  const currentAfter = await req('/api/auth/me', { headers: auth })
  check('current session survives bulk revoke', currentAfter.status === 200, currentAfter)

  const noAuth = await req('/api/auth/me')
  check('me requires auth', noAuth.status === 401, noAuth)

  const badConsent = await req('/api/telemetry', {
    method: 'POST',
    body: { installId: 'install-1234567890abcdef', consentVersion: 'old', events: [{ name: 'app.start' }] }
  })
  check('telemetry consent version enforced', badConsent.status === 400, badConsent)

  const pii = await req('/api/telemetry', {
    method: 'POST',
    body: {
      installId: 'install-1234567890abcdef',
      consentVersion: '2026-11-29',
      events: [{ name: 'app.start', appVersion: '1.0.0', os: 'windows', arch: 'x64', locale: 'ru-RU', props: { email: 'leak@example.com' } }]
    }
  })
  check('telemetry rejects PII keys', pii.status === 400 && pii.json.error.code === 'PII_REJECTED', pii)

  const telemetry = await req('/api/telemetry', {
    method: 'POST',
    body: {
      installId: 'install-1234567890abcdef',
      consentVersion: '2026-11-29',
      events: [
        { name: 'app.start', appVersion: '1.0.0', os: 'windows', arch: 'x64', locale: 'ru-RU', props: { theme: 'graphite' } },
        { name: 'page.view', appVersion: '1.0.0', os: 'windows', arch: 'x64', locale: 'ru-RU', props: { page: 'home' } }
      ]
    }
  })
  check('telemetry accepted', telemetry.status === 202 && telemetry.json.accepted === 2, telemetry)

  const statsForbidden = await req('/api/admin/stats')
  check('admin requires token', statsForbidden.status === 401, statsForbidden)

  const stats = await req('/api/admin/stats', { headers: { authorization: 'Bearer ' + admin } })
  check('admin stats', stats.status === 200 && stats.json.accounts.total >= 1 && stats.json.telemetry.events24h >= 2, stats)

  const products = await req('/api/license/products')
  check('license products seeded', products.status === 200 && products.json.products.length === 20, products)
  check(
    'public product has devices and price',
    products.json.products.some((p) => p.id === 'pro-30-2' && p.maxActivations === 2 && p.priceRub === 399)
  )
  check(
    'five-device tariff exists',
    products.json.products.some((p) => p.id === 'pro-365-5' && p.maxActivations === 5 && p.priceRub === 3690)
  )

  const orderCreate = await req('/api/orders', {
    method: 'POST',
    body: { productId: 'pro-90-3', acceptTerms: true, telegram: '@buyer_test', email, note: 'test order' }
  })
  check(
    'telegram order created',
    orderCreate.status === 201 && /^ORD-[A-F0-9]{10}$/.test(orderCreate.json.order.id) &&
      orderCreate.json.order.status === 'new' && orderCreate.json.order.amountRub === 1149 &&
      String(orderCreate.json.telegramUrl).startsWith('https://t.me/underworld_test?text='),
    orderCreate
  )
  const orderId = orderCreate.json.order.id

  const orderList = await req('/api/admin/orders', { headers: { authorization: 'Bearer ' + admin } })
  check('admin sees order', orderList.status === 200 && orderList.json.orders.some((item) => item.id === orderId), orderList)

  const orderPaid = await req('/api/admin/orders/' + orderId + '/status', {
    method: 'PATCH', headers: { authorization: 'Bearer ' + admin }, body: { status: 'paid' }
  })
  check('order marked paid', orderPaid.status === 200 && orderPaid.json.order.status === 'paid' && orderPaid.json.order.paidAt, orderPaid)

  const orderIssue = await req('/api/admin/orders/' + orderId + '/issue', {
    method: 'POST', headers: { authorization: 'Bearer ' + admin }, body: {}
  })
  check(
    'order issued license',
    orderIssue.status === 201 && orderIssue.json.order.status === 'fulfilled' &&
      orderIssue.json.order.licenseKeyId && /^UW-/.test(orderIssue.json.key),
    orderIssue
  )
  const orderKey = orderIssue.json.key
  const orderKeyId = orderIssue.json.order.licenseKeyId

  const claim = await req('/api/account/licenses/claim', { method: 'POST', headers: auth, body: { key: orderKey } })
  check('license claimed by account', claim.status === 200 && claim.json.license.id === orderKeyId, claim)

  const claimedList = await req('/api/account/licenses', { headers: auth })
  check(
    'account lists license and device limit',
    claimedList.status === 200 && claimedList.json.licenses.some((item) => item.id === orderKeyId && item.maxActivations === 3),
    claimedList
  )

  const orderDevice = 'test-order-device-aaaa'
  const orderActivation = await req('/api/license/activate', {
    method: 'POST', body: { key: orderKey, deviceId: orderDevice, deviceLabel: 'Order PC' }
  })
  check('order license activates', orderActivation.status === 200, orderActivation)

  const withDevices = await req('/api/account/licenses/' + orderKeyId, { headers: auth })
  const accountDevice = withDevices.json.license.devices.find((item) => item.label === 'Order PC')
  check('account sees activation device', withDevices.status === 200 && accountDevice && accountDevice.active === true, withDevices)

  const blockedDevice = await req('/api/account/licenses/' + orderKeyId + '/devices/' + accountDevice.id, {
    method: 'PATCH', headers: auth, body: { blocked: true }
  })
  check(
    'owner blocks device',
    blockedDevice.status === 200 &&
      blockedDevice.json.license.devices.find((item) => item.id === accountDevice.id).blockedAt,
    blockedDevice
  )
  const blockedActivation = await req('/api/license/activate', {
    method: 'POST', body: { key: orderKey, deviceId: orderDevice }
  })
  check('blocked device cannot activate', blockedActivation.status === 403 && blockedActivation.json.error.code === 'DEVICE_BLOCKED', blockedActivation)

  const unblockedDevice = await req('/api/account/licenses/' + orderKeyId + '/devices/' + accountDevice.id, {
    method: 'PATCH', headers: auth, body: { blocked: false }
  })
  check('owner unblocks device', unblockedDevice.status === 200 && !unblockedDevice.json.license.devices.find((item) => item.id === accountDevice.id).blockedAt, unblockedDevice)
  const reactivated = await req('/api/license/activate', {
    method: 'POST', body: { key: orderKey, deviceId: orderDevice }
  })
  check('unblocked device can activate', reactivated.status === 200, reactivated)

  const releasedDevice = await req('/api/account/licenses/' + orderKeyId + '/devices/' + accountDevice.id, {
    method: 'DELETE', headers: auth
  })
  check('owner releases device', releasedDevice.status === 200 && !releasedDevice.json.license.devices.find((item) => item.id === accountDevice.id).active, releasedDevice)

  const issued = await req('/api/admin/keys', {
    method: 'POST',
    headers: { authorization: 'Bearer ' + admin },
    body: { productId: 'pro-30-2', count: 2, email, note: 'test batch' }
  })
  check('key batch issued', issued.status === 201 && issued.json.keys.length === 2, issued)
  const keyA = issued.json.keys[0]
  const keyB = issued.json.keys[1]
  check('issued key format', /^UW-[A-Z0-9]{5}-[A-Z0-9]{5}-[A-Z0-9]{5}-[A-Z0-9]{5}$/.test(keyA.key), keyA.key)
  check('issue response includes id and last4', keyA.id && keyA.last4 && keyA.key.endsWith(keyA.last4), keyA)

  const mutated = keyA.key.slice(0, -1) + (keyA.key.endsWith('A') ? 'B' : 'A')
  const badChecksum = await req('/api/license/activate', {
    method: 'POST',
    body: { key: mutated, deviceId: 'test-device-aaaaaaaa' }
  })
  check('invalid checksum rejected', badChecksum.status === 400 && badChecksum.json.error.code === 'INVALID_KEY', badChecksum)

  const device1 = 'test-device-aaaaaaaa'
  const device2 = 'test-device-bbbbbbbb'
  const device3 = 'test-device-cccccccc'
  const device4 = 'test-device-dddddddd'
  const first = await req('/api/license/activate', { method: 'POST', body: { key: keyA.key, deviceId: device1, deviceLabel: 'Test PC' } })
  check('first activation', first.status === 200 && first.json.license.startsWith('UW2.'), first)
  check('activation count one', first.json.key.activations === 1 && first.json.key.maxActivations === 2, first.json.key)
  const parts = first.json.license.split('.')
  const raw = Buffer.from(parts[1], 'base64url')
  const signature = Buffer.from(parts[2], 'base64url')
  check('v2 signature verifies', crypto.verify(null, raw, keyPair.publicKey, signature))
  const payload = JSON.parse(raw.toString('utf8'))
  check(
    'v2 payload',
    payload.v === 2 && payload.plan === 'pro' && payload.keyId === keyA.id && payload.expiresAt > Date.now(),
    payload
  )

  const sameDevice = await req('/api/license/activate', { method: 'POST', body: { key: keyA.key, deviceId: device1 } })
  check('same device is idempotent', sameDevice.status === 200 && sameDevice.json.key.activations === 1, sameDevice)

  const second = await req('/api/license/activate', { method: 'POST', body: { key: keyA.key, deviceId: device2 } })
  check('second device activation', second.status === 200 && second.json.key.activations === 2, second)

  const third = await req('/api/license/activate', { method: 'POST', body: { key: keyA.key, deviceId: device3 } })
  check('activation limit blocks third device', third.status === 409 && third.json.error.code === 'ACTIVATION_LIMIT', third)

  const release = await req('/api/license/release', { method: 'POST', body: { keyId: keyA.id, deviceId: device2 } })
  check('device release', release.status === 200 && release.json.ok === true, release)
  const thirdRetry = await req('/api/license/activate', { method: 'POST', body: { key: keyA.key, deviceId: device3 } })
  check('released slot can be reused', thirdRetry.status === 200 && thirdRetry.json.key.activations === 2, thirdRetry)

  const reset = await req('/api/admin/keys/' + keyA.id + '/reset', {
    method: 'POST', headers: { authorization: 'Bearer ' + admin }
  })
  check('admin reset releases slots', reset.status === 200 && reset.json.key.activations === 0, reset)

  const revoked = await req('/api/admin/keys/' + keyA.id + '/revoke', {
    method: 'POST', headers: { authorization: 'Bearer ' + admin }, body: { reason: 'test' }
  })
  check('admin revoke', revoked.status === 200 && revoked.json.key.status === 'revoked', revoked)
  const blocked = await req('/api/license/activate', { method: 'POST', body: { key: keyA.key, deviceId: device4 } })
  check('revoked key blocks activation', blocked.status === 403 && blocked.json.error.code === 'KEY_REVOKED', blocked)

  const beforeExtend = Date.parse(keyB.expiresAt)
  const extend = await req('/api/admin/keys/' + keyB.id + '/extend', {
    method: 'POST', headers: { authorization: 'Bearer ' + admin }, body: { days: 30 }
  })
  check('admin extend', extend.status === 200 && Date.parse(extend.json.key.expiresAt) > beforeExtend + 29 * 864e5, extend)

  const search = await req('/api/admin/keys?q=' + encodeURIComponent(keyB.last4), {
    headers: { authorization: 'Bearer ' + admin }
  })
  check('key search by last4', search.status === 200 && search.json.keys.some((k) => k.id === keyB.id), search)

  const list = await req('/api/admin/keys?limit=100', { headers: { authorization: 'Bearer ' + admin } })
  check('key list hides plaintext', list.status === 200 && !JSON.stringify(list.json).includes(keyA.key), list.status)

  const detail = await req('/api/admin/keys/' + keyA.id, { headers: { authorization: 'Bearer ' + admin } })
  check(
    'key detail shows released devices',
    detail.status === 200 && detail.json.key.devices.length >= 3 &&
      detail.json.key.devices.every((device) => Boolean(device.deactivatedAt)),
    detail.json?.key?.devices
  )

  const audit = await req('/api/admin/audit?limit=100', { headers: { authorization: 'Bearer ' + admin } })
  const actions = new Set((audit.json?.audit || []).map((entry) => entry.action))
  check(
    'audit records admin lifecycle',
    audit.status === 200 && actions.has('key.issue') && actions.has('key.reset') &&
      actions.has('key.revoke') && actions.has('key.extend'),
    actions
  )
  check('audit has no plaintext key', audit.status === 200 && !JSON.stringify(audit.json).includes(keyA.key), 'plaintext leak')

  const statsAfter = await req('/api/admin/stats', { headers: { authorization: 'Bearer ' + admin } })
  check(
    'license stats',
    statsAfter.status === 200 && statsAfter.json.licenses.total === 3 && statsAfter.json.licenses.revoked === 1 &&
      statsAfter.json.orders.fulfilled === 1,
    statsAfter.json?.licenses
  )

  const legacy = await req('/api/admin/licenses', {
    method: 'POST',
    headers: { authorization: 'Bearer ' + admin },
    body: { email, days: 30, features: ['warp-auto', 'diagnostics-export'] }
  })
  check('legacy v1 license issued', legacy.status === 201 && legacy.json.key.startsWith('UW1.'), legacy)
  const lp = legacy.json.key.split('.')
  check(
    'legacy v1 signature verifies',
    crypto.verify(
      null,
      Buffer.from(lp[1], 'base64url'),
      keyPair.publicKey,
      Buffer.from(lp[2], 'base64url')
    )
  )
  const legacyPayload = JSON.parse(Buffer.from(lp[1], 'base64url').toString('utf8'))
  check(
    'legacy v1 payload',
    legacyPayload.plan === 'pro' && legacyPayload.email === email && Math.abs(legacyPayload.expiresAt - Date.now() - 30 * 864e5) < 20000
  )

  // ---- Личный кабинет, коды входа и игры ------------------------------------
const subEmail = 'sub+' + Date.now() + '@example.com'
const subReg = await req('/api/auth/register', {
 method: 'POST', body: { email: subEmail, password, name: 'Sub Tester', acceptTerms: true }
})
const subAuth = { authorization: 'Bearer ' + subReg.json.token }
const freeOverview = await req('/api/account/overview', { headers: subAuth })
check(
 'account overview free',
 freeOverview.status === 200 && freeOverview.json.account.plan === 'free' &&
 freeOverview.json.account.features.includes('core') && freeOverview.json.account.trialAvailable === true,
 freeOverview
)

const privacy = await req('/api/account/privacy', {
 method: 'PATCH', headers: subAuth, body: { telemetry: false }
})
check('privacy opt-out saved', privacy.status === 200 && privacy.json.account.telemetryOptIn === false, privacy)

const emailStart = await req('/api/auth/email/start', {
 method: 'POST', body: { email: subEmail }
})
check(
 'email code dev delivery',
 emailStart.status === 200 && emailStart.json.delivery === 'dev' && /^\d{6}$/.test(emailStart.json.devCode || ''),
 emailStart
)
const emailVerify = await req('/api/auth/email/verify', {
 method: 'POST', body: { email: subEmail, code: emailStart.json.devCode }
})
check(
 'email code login',
 emailVerify.status === 200 && emailVerify.json.account.email === subEmail && Boolean(emailVerify.json.token),
 emailVerify
)

const deviceStart = await req('/api/auth/device/start', {
 method: 'POST', body: { deviceLabel: 'Test phone', deviceId: 'test-device' }
})
check(
 'device code issued',
 deviceStart.status === 200 && /^[A-Z2-9]{4}-[A-Z2-9]{4}$/.test(deviceStart.json.userCode || '') &&
 deviceStart.json.verificationUriComplete.includes('/account?device='),
 deviceStart
)
const deviceApprove = await req('/api/auth/device/approve', {
 method: 'POST', headers: subAuth, body: { userCode: deviceStart.json.userCode }
})
check('device approved in browser', deviceApprove.status === 200 && deviceApprove.json.ok === true, deviceApprove)
const devicePoll = await req('/api/auth/device/poll', {
 method: 'POST', body: { deviceCode: deviceStart.json.deviceCode }
})
check(
 'device poll returns session',
 devicePoll.status === 200 && devicePoll.json.status === 'approved' && Boolean(devicePoll.json.token) &&
 devicePoll.json.account.email === subEmail,
 devicePoll
)
const deviceReplay = await req('/api/auth/device/poll', {
 method: 'POST', body: { deviceCode: deviceStart.json.deviceCode }
})
check('device code is single-use', deviceReplay.status === 409, deviceReplay)

const freePing = await req('/api/games/ping', {
 method: 'POST', headers: subAuth, body: { gameId: 'cs2' }
})
check('game ping is gated by Pro on the server', freePing.status === 403 && freePing.json.error?.code === 'PRO_REQUIRED', freePing)

const games = await req('/api/games/catalog')
check(
 'games catalog',
 games.status === 200 && games.json.games.length >= 8 && games.json.routes.length === 3 &&
 games.json.note.includes('не пинг игрового матча'),
 games.status
)
const ping = await req('/api/games/ping', {
 method: 'POST', headers: auth, body: { gameId: 'cs2' }
})
check(
 'game route probe',
 ping.status === 200 && ping.json.gameId === 'cs2' && ping.json.target === 'steamcommunity.com:443',
 ping
)

const trial = await req('/api/account/trial', { method: 'POST', headers: subAuth })
check(
 'trial activates pro',
 trial.status === 200 && trial.json.account.plan === 'pro' &&
 trial.json.account.subscription.source === 'trial' && trial.json.account.features.includes('games-route'),
 trial
)
const trialAgain = await req('/api/account/trial', { method: 'POST', headers: subAuth })
check('trial cannot be repeated', trialAgain.status === 409, trialAgain)


// ---- Облачная история диагностики (метаданные, Pro) ------------------------
function diagRun(overrides = {}) {
  const base = {
    id: 'diag-' + crypto.randomUUID(),
    appVersion: '1.2.0',
    createdAt: new Date(Date.now() - 180000).toISOString(),
    tookMs: 1234,
    total: 9,
    counts: { ok: 6, warn: 2, fail: 1 },
    issues: ['DNS 8.8.8.8 → google.com', 'Zapret (winws)']
  }
  return { ...base, ...overrides, counts: { ...base.counts, ...(overrides.counts || {}) } }
}
const diagUnauth = await req('/api/account/diagnostics')
check('diagnostics history requires auth', diagUnauth.status === 401, diagUnauth)
const diagConsent = await req('/api/account/diagnostics', {
  method: 'POST', headers: subAuth, body: { consent: false, runs: [diagRun()] }
})
check('diagnostics history requires consent', diagConsent.status === 400 && diagConsent.json.error?.code === 'DIAGNOSTICS_CONSENT_REQUIRED', diagConsent)
const diagLeak = await req('/api/account/diagnostics', {
  method: 'POST', headers: subAuth,
  body: { consent: true, runs: [{ ...diagRun(), detail: 'C:\\Users\\test\\.ssh\\id_ed25519+TOP-SECRET' }] }
})
check('diagnostics history rejects unknown fields', diagLeak.status === 400 && diagLeak.json.error?.code === 'INVALID_DIAGNOSTICS_RUN', diagLeak)
const diagBadSum = await req('/api/account/diagnostics', {
  method: 'POST', headers: subAuth,
  body: { consent: true, runs: [diagRun({ total: 5, counts: { ok: 2, warn: 1, fail: 1 } })] }
})
check('diagnostics history validates counters', diagBadSum.status === 400 && diagBadSum.json.error?.code === 'INVALID_DIAGNOSTICS_COUNTS', diagBadSum)
const diagBadId = await req('/api/account/diagnostics', {
  method: 'POST', headers: subAuth, body: { consent: true, runs: [diagRun({ id: '../../../secret' })] }
})
check('diagnostics history validates ids', diagBadId.status === 400 && diagBadId.json.error?.code === 'INVALID_DIAGNOSTICS_ID', diagBadId)
const diagFirst = diagRun()
const diagUpload = await req('/api/account/diagnostics', {
  method: 'POST', headers: subAuth, body: { consent: true, runs: [diagFirst] }
})
check('diagnostics history upload', diagUpload.status === 200 && diagUpload.json.accepted === 1, diagUpload)
check('diagnostics history is metadata-only',
  diagUpload.json.runs?.length === 1 &&
  Object.keys(diagUpload.json.runs[0]).sort().join(',') === 'appVersion,counts,createdAt,id,issues,receivedAt,tookMs,total' &&
  diagUpload.json.retentionDays === 180 && diagUpload.json.limit === 100 &&
  !JSON.stringify(diagUpload.json).includes('TOP-SECRET') && !JSON.stringify(diagUpload.json).includes('.ssh'),
  diagUpload
)
const diagDup = await req('/api/account/diagnostics', {
  method: 'POST', headers: subAuth, body: { consent: true, runs: [diagFirst] }
})
check('diagnostics history upload is idempotent', diagDup.status === 200 && diagDup.json.accepted === 0 && diagDup.json.runs?.length === 1, diagDup)
const diagSecond = diagRun({
  createdAt: new Date(Date.now() - 30000).toISOString(), total: 4, counts: { ok: 2, warn: 1, fail: 1 }, issues: ['Telegram WebSocket']
})
const diagUpload2 = await req('/api/account/diagnostics', {
  method: 'POST', headers: subAuth, body: { consent: true, runs: [diagSecond] }
})
const diagList = await req('/api/account/diagnostics', { headers: subAuth })
check('diagnostics history newest first',
  diagUpload2.status === 200 && diagUpload2.json.accepted === 1 &&
  diagList.status === 200 && diagList.json.runs.length === 2 && diagList.json.runs[0].id === diagSecond.id &&
  diagList.json.runs[0].issues.includes('Telegram WebSocket') &&
  typeof diagList.json.runs[0].receivedAt === 'string',
  { diagUpload2, diagList }
)

const raceEmail = 'race+' + Date.now() + '@example.com'
const raceReg = await req('/api/auth/register', {
  method: 'POST', body: { email: raceEmail, password, name: 'Race Tester', acceptTerms: true }
})
check('race account created', raceReg.status === 201 && Boolean(raceReg.json.token), raceReg)
const raceAuth = { authorization: 'Bearer ' + raceReg.json.token }
const raceKeyIssued = await req('/api/admin/keys', {
  method: 'POST', headers: { authorization: 'Bearer ' + admin },
  body: { productId: 'pro-30-1', count: 1, note: 'race regression' }
})
check('race key issued', raceKeyIssued.status === 201 && Boolean(raceKeyIssued.json.keys?.[0]?.key), raceKeyIssued)
const raceKey = raceKeyIssued.json.keys[0]
const [raceClaimA, raceClaimB] = await Promise.all([
  req('/api/account/licenses/claim', { method: 'POST', headers: subAuth, body: { key: raceKey.key } }),
  req('/api/account/licenses/claim', { method: 'POST', headers: raceAuth, body: { key: raceKey.key } })
])
const raceStatuses = [raceClaimA.status, raceClaimB.status].sort((a, b) => a - b)
const raceLoser = raceClaimA.status === 200 ? raceClaimB : raceClaimA
check(
  'license claim race has exactly one winner',
  raceStatuses[0] === 200 && raceStatuses[1] === 409 &&
  raceLoser.json?.error?.code === 'LICENSE_ALREADY_CLAIMED',
  [raceClaimA, raceClaimB]
)
const raceListA = await req('/api/account/licenses', { headers: subAuth })
const raceListB = await req('/api/account/licenses', { headers: raceAuth })
const raceOwnedA = (raceListA.json?.licenses || []).some((item) => item.id === raceKey.id)
const raceOwnedB = (raceListB.json?.licenses || []).some((item) => item.id === raceKey.id)
check(
  'license claim race exposes key only to winner',
  raceOwnedA !== raceOwnedB && raceLoser.status === 409,
  { raceOwnedA, raceOwnedB, raceStatuses }
)


const diagFree = await req('/api/account/diagnostics', { headers: raceAuth })
check('diagnostics history is gated by Pro', diagFree.status === 403 && diagFree.json.error?.code === 'PRO_REQUIRED', diagFree)
const cloudBackupFree = await req('/api/account/profile-backups', { headers: raceAuth })
check('cloud profile backups are gated by Pro', cloudBackupFree.status === 403 && cloudBackupFree.json.error?.code === 'PRO_REQUIRED', cloudBackupFree)
const raceTrial = await req('/api/account/trial', { method: 'POST', headers: raceAuth })
check('race account trial for diagnostics', raceTrial.status === 200 && raceTrial.json.account.plan === 'pro', raceTrial)
const raceDiag = diagRun({ createdAt: new Date().toISOString() })
const raceDiagUpload = await req('/api/account/diagnostics', {
  method: 'POST', headers: raceAuth, body: { consent: true, runs: [raceDiag] }
})
check('race diagnostics upload', raceDiagUpload.status === 200 && raceDiagUpload.json.accepted === 1, raceDiagUpload)
const crossDelete = await req('/api/account/diagnostics/' + diagSecond.id, { method: 'DELETE', headers: raceAuth })
const raceDiagList = await req('/api/account/diagnostics', { headers: raceAuth })
const subAfterCross = await req('/api/account/diagnostics', { headers: subAuth })
check('diagnostics history is account-scoped',
  crossDelete.status === 200 && crossDelete.json.removed === 0 &&
  raceDiagList.json.runs?.length === 1 && raceDiagList.json.runs[0].id === raceDiag.id &&
  subAfterCross.json.runs?.length === 2,
  { crossDelete, raceDiagList, subAfterCross }
)
const diagDelete = await req('/api/account/diagnostics/' + diagSecond.id, { method: 'DELETE', headers: subAuth })
const diagAfterDelete = await req('/api/account/diagnostics', { headers: subAuth })
check('diagnostics history single delete',
  diagDelete.status === 200 && diagDelete.json.removed === 1 &&
  diagAfterDelete.json.runs?.length === 1 && diagAfterDelete.json.runs[0].id === diagFirst.id,
  { diagDelete, diagAfterDelete }
)
const diagClear = await req('/api/account/diagnostics', { method: 'DELETE', headers: subAuth })
const diagEmpty = await req('/api/account/diagnostics', { headers: subAuth })
check('diagnostics history clear', diagClear.status === 200 && diagClear.json.removed === 1 && diagEmpty.json.runs?.length === 0, { diagClear, diagEmpty })
const raceDiagClear = await req('/api/account/diagnostics', { method: 'DELETE', headers: raceAuth })
check('race diagnostics cleanup', raceDiagClear.status === 200 && raceDiagClear.json.removed === 1, raceDiagClear)

// ---- Облачный зашифрованный бэкап профилей (Pro) --------------------------
function cloudBackupEnvelope(offsetMs = 0) {
  return JSON.stringify({
    format: 'underworld-backup',
    version: 1,
    createdAt: new Date(Date.now() + offsetMs).toISOString(),
    appVersion: '1.2.0',
    kdf: {
      name: 'scrypt',
      N: 32768,
      r: 8,
      p: 1,
      salt: crypto.randomBytes(16).toString('base64')
    },
    cipher: {
      name: 'aes-256-gcm',
      iv: crypto.randomBytes(12).toString('base64'),
      tag: crypto.randomBytes(16).toString('base64')
    },
    payload: crypto.randomBytes(64).toString('base64')
  })
}
const bkpUnauth = await req('/api/account/profile-backups')
check('cloud backups require auth', bkpUnauth.status === 401, bkpUnauth)
const bkpConsent = await req('/api/account/profile-backups', {
  method: 'POST', headers: subAuth, body: { consent: false, envelope: cloudBackupEnvelope() }
})
check('cloud backups require explicit consent',
  bkpConsent.status === 400 && bkpConsent.json.error?.code === 'PROFILE_BACKUP_CONSENT_REQUIRED', bkpConsent)
const bkpInvalid = await req('/api/account/profile-backups', {
  method: 'POST', headers: subAuth, body: { consent: true, envelope: '{"format":"nope"}' }
})
check('cloud backups validate the envelope',
  bkpInvalid.status === 400 && bkpInvalid.json.error?.code === 'INVALID_PROFILE_BACKUP', bkpInvalid)

const bkpExpired = await req('/api/account/profile-backups', {
  method: 'POST', headers: subAuth,
  body: { consent: true, envelope: cloudBackupEnvelope(-91 * 864e5) }
})
check('cloud backup rejects an expired envelope',
  bkpExpired.status === 400 && bkpExpired.json.error?.code === 'PROFILE_BACKUP_EXPIRED', bkpExpired)
const bkpUploads = []
const bkpEnvelopes = []
for (let i = 0; i < 5; i += 1) {
  const envelope = cloudBackupEnvelope(-60000 - i * 1000)
  bkpEnvelopes.push(envelope)
  bkpUploads.push(await req('/api/account/profile-backups', {
    method: 'POST', headers: subAuth, body: { consent: true, envelope }
  }))
}
const bkpFirst = bkpUploads[0]
check('cloud backup upload',
  bkpFirst.status === 200 && bkpFirst.json.backup?.id &&
  bkpFirst.json.backup.appVersion === '1.2.0' &&
  bkpFirst.json.backup.bytes === Buffer.byteLength(bkpEnvelopes[0], 'utf8') &&
  bkpFirst.json.backups?.length === 1 && bkpFirst.json.limit === 5 &&
  bkpFirst.json.retentionDays === 90 && bkpFirst.json.maxBytes === 786432,
  bkpFirst)
const bkpMetaKeys = bkpFirst.json.backup ? Object.keys(bkpFirst.json.backup).sort().join(',') : ''
check('cloud backup upload response is metadata-only',
  bkpMetaKeys === 'appVersion,bytes,createdAt,id,receivedAt' &&
  !JSON.stringify(bkpFirst.json.backup).includes('payload') &&
  !JSON.stringify(bkpFirst.json.backup).includes('salt'),
  bkpMetaKeys)
const bkpLimit = await req('/api/account/profile-backups', {
  method: 'POST', headers: subAuth, body: { consent: true, envelope: cloudBackupEnvelope() }
})
check('cloud backup limit is enforced',
  bkpLimit.status === 409 && bkpLimit.json.error?.code === 'PROFILE_BACKUP_LIMIT_REACHED', bkpLimit)
const bkpList = await req('/api/account/profile-backups', { headers: subAuth })
check('cloud backup list is metadata-only',
  bkpList.status === 200 && bkpList.json.backups?.length === 5 &&
  bkpList.json.backups.every((item) =>
    Object.keys(item).sort().join(',') === 'appVersion,bytes,createdAt,id,receivedAt') &&
  !JSON.stringify(bkpList.json).includes('"envelope"') &&
  !JSON.stringify(bkpList.json).includes('"payload"'),
  bkpList)
const bkpFirstId = bkpFirst.json.backup.id
const bkpDownload = await req('/api/account/profile-backups/' + bkpFirstId, { headers: subAuth })
check('cloud backup download returns the opaque envelope',
  bkpDownload.status === 200 && bkpDownload.json.backup?.envelope === bkpEnvelopes[0] &&
  bkpDownload.json.backup.id === bkpFirstId,
  bkpDownload)
const bkpCrossDownload = await req('/api/account/profile-backups/' + bkpFirstId, { headers: raceAuth })
check('cloud backups are account-scoped on download',
  bkpCrossDownload.status === 404 && bkpCrossDownload.json.error?.code === 'PROFILE_BACKUP_NOT_FOUND', bkpCrossDownload)
const bkpCrossDelete = await req('/api/account/profile-backups/' + bkpFirstId, { method: 'DELETE', headers: raceAuth })
const bkpStillThere = await req('/api/account/profile-backups', { headers: subAuth })
check('cloud backups are account-scoped on delete',
  bkpCrossDelete.status === 200 && bkpCrossDelete.json.removed === 0 &&
  bkpStillThere.json.backups?.length === 5,
  { bkpCrossDelete, bkpStillThere })
const bkpDelete = await req('/api/account/profile-backups/' + bkpFirstId, { method: 'DELETE', headers: subAuth })
const bkpGone = await req('/api/account/profile-backups/' + bkpFirstId, { headers: subAuth })
check('cloud backup delete removes only one copy',
  bkpDelete.status === 200 && bkpDelete.json.removed === 1 &&
  bkpGone.status === 404,
  { bkpDelete, bkpGone })
const bkpClear = await req('/api/account/profile-backups', { method: 'DELETE', headers: subAuth })
const bkpEmpty = await req('/api/account/profile-backups', { headers: subAuth })
check('cloud backup clear removes the rest',
  bkpClear.status === 200 && bkpClear.json.removed === 4 &&
  bkpEmpty.status === 200 && bkpEmpty.json.backups?.length === 0,
  { bkpClear, bkpEmpty })


const portal = await fetch(base + '/account')
const portalHtml = await portal.text()
check(
 'account portal is served',
 portal.status === 200 && portalHtml.includes('UNDERWORLD') && portalHtml.includes('account.js'),
 portal.status
)

const logout = await req('/api/auth/logout', { method: 'POST', headers: auth })
  check('logout', logout.status === 200, logout)
  const afterLogout = await req('/api/auth/me', { headers: auth })
  check('session invalidated', afterLogout.status === 401, afterLogout)

  const login2 = await req('/api/auth/login', { method: 'POST', body: { email, password } })
  const auth2 = { authorization: 'Bearer ' + login2.json.token }
  const remove = await req('/api/auth/account', { method: 'DELETE', headers: auth2, body: { password } })
  check('account deletion', remove.status === 200, remove)
  const afterDelete = await req('/api/auth/login', { method: 'POST', body: { email, password } })
  check('deleted account cannot login', afterDelete.status === 401, afterDelete)

  // Retention: old key and audit rows are removed; current rows stay.
  const oldKey = await req('/api/admin/keys', {
    method: 'POST',
    headers: { authorization: 'Bearer ' + admin },
    body: { productId: 'pro-30-1', count: 1, email: 'retention@example.com' }
  })
  const retentionId = oldKey.json.keys[0].id
  const revokedOld = await req('/api/admin/keys', {
    method: 'POST',
    headers: { authorization: 'Bearer ' + admin },
    body: { productId: 'pro-30-1', count: 1 }
  })
  const revokedOldId = revokedOld.json.keys[0].id
  const oldDate = new Date(Date.now() - 400 * 864e5).toISOString()
  const oldAuditDate = new Date(Date.now() - 800 * 864e5).toISOString()
  let retentionPg = null
if (supabaseUrl) {
const pg = (await import('pg')).default
retentionPg = new pg.Client({ connectionString: supabaseUrl, ssl: { rejectUnauthorized: false }, options: '-c search_path=' + supabaseSchema + ',public' })
await retentionPg.connect()
}
const retentionRun = async (sql, params) => {
if (retentionPg) {
let index = 0
return retentionPg.query(sql.replace(/\?/g, () => '$' + (++index)), params)
}
const db = new DatabaseSync(dbPath)
try { return db.prepare(sql).run(...params) } finally { db.close() }
}
const retentionGet = async (sql, params) => {
if (retentionPg) {
let index = 0
const result = await retentionPg.query(sql.replace(/\?/g, () => '$' + (++index)), params)
return result.rows[0]
}
const db = new DatabaseSync(dbPath)
try { return db.prepare(sql).get(...params) } finally { db.close() }
}
await retentionRun('UPDATE license_keys SET expires_at = ? WHERE id IN (?, ?)', [oldDate, retentionId, revokedOldId])
await retentionRun("INSERT INTO admin_audit (actor, action, target, detail, ip_hash, created_at) VALUES ('test', 'retention.test', 'old-target', NULL, NULL, ?)", [oldAuditDate])
const revokedNow = await req('/api/admin/keys/' + revokedOldId + '/revoke', {
    method: 'POST',
    headers: { authorization: 'Bearer ' + admin },
    body: { reason: 'retention test' }
  })
  check('revoked old-expiry key prepared', revokedNow.status === 200, revokedNow)
  const retention = await req('/api/admin/retention', {
    method: 'POST',
    headers: { authorization: 'Bearer ' + admin }
  })
  check(
    'retention removes expired key',
    retention.status === 200 && retention.json.licenseDeleted >= 1 && retention.json.licenseRetentionDays === 365,
    retention
  )
  check('retention removes old audit', retention.json.auditDeleted >= 1 && retention.json.auditRetentionDays === 730, retention)
  const oldKeyRow = await retentionGet('SELECT id FROM license_keys WHERE id = ?', [retentionId])
const revokedRow = await retentionGet('SELECT id FROM license_keys WHERE id = ?', [revokedOldId])
const oldAuditRow = await retentionGet("SELECT id FROM admin_audit WHERE target = 'old-target'", [])
if (retentionPg) await retentionPg.end()
check('expired key row deleted', oldKeyRow === undefined, oldKeyRow)
  check('recently revoked key kept', revokedRow !== undefined, revokedRow)
  check('old audit row deleted', oldAuditRow === undefined, oldAuditRow)
} catch (error) {
  failed += 1
  console.error('FAIL unhandled', error)
} finally {
  child.kill()
  await new Promise((resolve) => setTimeout(resolve, 350))
  await rm(dir, { recursive: true, force: true })
  if (failed) {
    console.error('--- server log ---\n' + logs.slice(-4000))
    process.exit(1)
  }
  console.log('\nAll API checks passed.')
}
