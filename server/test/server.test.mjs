import { spawn } from 'node:child_process'
import crypto from 'node:crypto'
import { rm, mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const port = 8799
const base = 'http://127.0.0.1:' + port
const admin = 'test-admin-' + crypto.randomBytes(8).toString('hex')
const dir = await mkdtemp(join(tmpdir(), 'underworld-api-'))
const dbPath = join(dir, 'test.db')
const serverPath = new URL('../src/server.mjs', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')
const env = {
  ...process.env,
  PORT: String(port),
  HOST: '127.0.0.1',
  DB_PATH: dbPath,
  ADMIN_TOKEN: admin,
  SITE_ORIGIN: 'https://underworld.test',
  LICENSE_PRIVATE_KEY_PATH: process.env.TEST_LICENSE_KEY || '',
  TELEMETRY_RETENTION_DAYS: '90'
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

  if (process.env.TEST_LICENSE_KEY) {
    const license = await req('/api/admin/licenses', {
      method: 'POST',
      headers: { authorization: 'Bearer ' + admin },
      body: { email, days: 30, features: ['warp-auto', 'diagnostics-export'] }
    })
    check('license issued', license.status === 201 && license.json.key.startsWith('UW1.'), license.status)
    const parts = license.json.key.split('.')
    const raw = Buffer.from(parts[1], 'base64url')
    const signature = Buffer.from(parts[2], 'base64url')
    const pub = crypto.createPublicKey({
      key: { kty: 'OKP', crv: 'Ed25519', x: '2GD5NGxvVbfdP-lqIDwNkuWkMEjiavgRd5m7oHRuUbo' },
      format: 'jwk'
    })
    check('license signature verifies', crypto.verify(null, raw, pub, signature))
    const payload = JSON.parse(raw.toString('utf8'))
    const expected = Date.now() + 30 * 86400000
    check('license payload', payload.plan === 'pro' && payload.email === email && Math.abs(payload.expiresAt - expected) < 10000)
  } else {
    console.log('SKIP license signing (TEST_LICENSE_KEY not set)')
  }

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
