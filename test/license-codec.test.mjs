import assert from 'node:assert/strict'
import { generateKeyPairSync, sign } from 'node:crypto'
import test from 'node:test'
import { onlineError, verifyLicenseWithKey } from '../src/main/core/license-codec.ts'

const { publicKey, privateKey } = generateKeyPairSync('ed25519')
const other = generateKeyPairSync('ed25519')
const now = Date.now()
const future = now + 86_400_000

function encode(prefix, payload, key = privateKey) {
  const body = Buffer.from(JSON.stringify(payload))
  const signature = sign(null, body, key)
  return `${prefix}.${body.toString('base64url')}.${signature.toString('base64url')}`
}

function payload(overrides = {}) {
  return { v: 2, plan: 'pro', keyId: '12345678-1234-4321-8123-123456789abc', issuedAt: now, expiresAt: future, features: ['warp-auto'], ...overrides }
}

test('valid UW2 license verifies and keeps keyId', () => {
  const result = verifyLicenseWithKey(encode('UW2', payload()), publicKey)
  assert.equal(result.ok, true)
  assert.equal(result.payload.v, 2)
  assert.equal(result.payload.keyId, payload().keyId)
  assert.deepEqual(result.payload.features, ['warp-auto'])
})

test('valid UW1 legacy license verifies without keyId', () => {
  const result = verifyLicenseWithKey(encode('UW1', {
    v: 1, plan: 'pro', email: 'user@example.com', issuedAt: now, expiresAt: future, features: ['warp-auto']
  }), publicKey)
  assert.equal(result.ok, true)
  assert.equal(result.payload.v, 1)
  assert.equal(result.payload.email, 'user@example.com')
})

test('whitespace around a license is ignored', () => {
  const raw = encode('UW2', payload())
  assert.equal(verifyLicenseWithKey(`\n  ${raw}  \n`, publicKey).ok, true)
})

test('empty license reports missing', () => {
  assert.deepEqual(verifyLicenseWithKey('   ', publicKey), { ok: false, error: 'missing' })
})

test('unknown prefix reports unsupported', () => {
  assert.deepEqual(verifyLicenseWithKey('UW3.abc.def', publicKey), { ok: false, error: 'unsupported' })
  assert.deepEqual(verifyLicenseWithKey(encode('UW3', payload()), publicKey), { ok: false, error: 'unsupported' })
})

test('malformed structure reports invalid', () => {
  for (const raw of ['UW2', 'UW2.abc', 'UW2.abc.def.ghi', 'UW2.!!!.def', 'UW2.abc.!!!']) {
    const result = verifyLicenseWithKey(raw, publicKey)
    assert.equal(result.ok, false)
    assert.equal(result.error, 'invalid')
  }
})

test('oversized input is rejected before parsing', () => {
  assert.deepEqual(verifyLicenseWithKey('x'.repeat(4097), publicKey), { ok: false, error: 'invalid' })
})

test('signature length other than 64 bytes is rejected', () => {
  const raw = encode('UW2', payload())
  const [prefix, body, signature] = raw.split('.')
  const short = Buffer.from(signature, 'base64url').subarray(0, 63).toString('base64url')
  assert.deepEqual(verifyLicenseWithKey(`${prefix}.${body}.${short}`, publicKey), { ok: false, error: 'invalid' })
})

test('tampered payload is rejected', () => {
  const raw = encode('UW2', payload())
  const [prefix, body, signature] = raw.split('.')
  const changed = Buffer.from(JSON.stringify(payload({ email: 'attacker@example.com' })))
  assert.deepEqual(verifyLicenseWithKey(`${prefix}.${changed.toString('base64url')}.${signature}`, publicKey), { ok: false, error: 'invalid' })
})

test('license signed by another key is rejected', () => {
  const raw = encode('UW2', payload(), other.privateKey)
  assert.deepEqual(verifyLicenseWithKey(raw, publicKey), { ok: false, error: 'invalid' })
})

test('expired license is rejected after signature check', () => {
  const raw = encode('UW2', payload({ expiresAt: now - 1 }))
  assert.deepEqual(verifyLicenseWithKey(raw, publicKey), { ok: false, error: 'expired' })
})

test('prefix and payload version must match', () => {
  assert.deepEqual(verifyLicenseWithKey(encode('UW1', payload()), publicKey), { ok: false, error: 'invalid' })
  assert.deepEqual(verifyLicenseWithKey(encode('UW2', {
    v: 1, plan: 'pro', email: 'user@example.com', issuedAt: now, expiresAt: future
  }), publicKey), { ok: false, error: 'invalid' })
})

test('invalid payload fields are rejected', () => {
  for (const bad of [
    payload({ plan: 'free' }),
    payload({ v: 3 }),
    payload({ keyId: 'short' }),
    payload({ keyId: undefined }),
    payload({ email: 'not-an-email' }),
    payload({ expiresAt: Number.NaN }),
    payload({ issuedAt: Number.NaN }),
    payload({ issuedAt: 'yesterday' }),
    payload({ features: 'warp-auto' }),
    payload({ features: [1] }),
    { v: 1, plan: 'pro', issuedAt: now, expiresAt: future }
  ]) {
    const result = verifyLicenseWithKey(encode('UW2', bad), publicKey)
    assert.equal(result.ok, false)
    assert.equal(result.error, 'invalid')
  }
})

test('valid JSON with wrong shape is rejected', () => {
  const body = Buffer.from(JSON.stringify(['not', 'an', 'object']))
  const signature = sign(null, body, privateKey)
  const raw = `UW2.${body.toString('base64url')}.${signature.toString('base64url')}`
  assert.deepEqual(verifyLicenseWithKey(raw, publicKey), { ok: false, error: 'invalid' })
})

test('online error codes map to stable app errors', () => {
  assert.equal(onlineError('KEY_REVOKED'), 'revoked')
  assert.equal(onlineError('KEY_EXPIRED'), 'expired')
  assert.equal(onlineError('ACTIVATION_LIMIT'), 'limit')
  assert.equal(onlineError('RATE_LIMITED'), 'rate')
  for (const code of ['KEY_NOT_FOUND', 'INVALID_KEY', 'INVALID_DEVICE']) assert.equal(onlineError(code), 'invalid')
  for (const code of [undefined, null, '', 'SOMETHING_ELSE']) assert.equal(onlineError(code), 'bad-response')
})
