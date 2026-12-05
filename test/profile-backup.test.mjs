import assert from 'node:assert/strict'
import test from 'node:test'
import {
  MAX_PROFILE_BACKUP_BYTES,
  PROFILE_BACKUP_EXTENSION,
  PROFILE_BACKUP_FORMAT,
  PROFILE_BACKUP_VERSION,
  ProfileBackupError,
  decodeProfileBackup,
  encodeProfileBackup,
  profileBackupEnvelopeInfo,
  profileBackupStats,
  validateProfileBackupPayload
} from '../src/main/core/profile-backup-format.ts'

const PASSWORD = 'correct horse battery staple'

function fixture(overrides = {}) {
  return {
    version: 1,
    createdAt: '2026-12-05T12:00:00.000Z',
    appVersion: '1.2.0',
    config: {
      appTheme: 'dark',
      language: 'ru',
      themePreset: 'graphite',
      license: {
        key: 'UW2.secret-payload.secret-signature',
        plan: 'pro',
        features: ['warp-auto', 'profiles-sync'],
        deviceId: 'device-1',
        activatedAt: '2026-12-01T00:00:00.000Z'
      }
    },
    store: {
      accounts: [
        {
          id: 'acc-1',
          name: 'Main',
          note: 'home',
          subscriptions: [
            {
              id: 'sub-1',
              name: 'Provider',
              url: 'https://example.com/sub',
              nodeCount: 1,
              updatedAt: '2026-12-05T11:00:00.000Z',
              userInfo: { upload: 1, download: 2, total: 1000, expire: 2000 },
              updateIntervalHours: 12,
              webPageUrl: 'https://example.com/',
              nodes: [
                {
                  id: 'node-1',
                  name: 'Frankfurt',
                  type: 'vless',
                  url: 'vless://uuid@example.com:443?security=reality',
                  server: 'example.com',
                  port: 443,
                  group: 'PROXY'
                }
              ]
            }
          ],
          templateIds: ['tpl-rule'],
          includeWarp: true,
          preferredFormat: 'singbox',
          createdAt: '2026-12-01T00:00:00.000Z',
          active: true
        }
      ],
      templates: [
        {
          id: 'tpl-rule',
          name: 'Rules',
          description: 'Default rules',
          proxyGroup: 'PROXY',
          rules: ['DOMAIN-SUFFIX,example.com,PROXY'],
          extraOptions: 'dns:\n  enable: true',
          tun: true,
          sniffer: true,
          builtin: true
        }
      ],
      library: [
        {
          id: 'sub-lib',
          name: 'Library',
          url: 'https://example.com/library',
          nodeCount: 0,
          nodes: []
        }
      ]
    },
    ...overrides
  }
}

async function rejectsCode(promise, code) {
  await assert.rejects(promise, (error) => {
    assert.ok(error instanceof ProfileBackupError)
    assert.equal(error.code, code)
    return true
  })
}

function throwsCode(fn, code) {
  assert.throws(fn, (error) => {
    assert.ok(error instanceof ProfileBackupError)
    assert.equal(error.code, code)
    return true
  })
}

test('round-trips the full payload without plaintext leaks', async () => {
  const payload = fixture()
  const raw = await encodeProfileBackup(payload, PASSWORD)
  assert.equal(PROFILE_BACKUP_EXTENSION, '.uwbackup')
  assert.ok(raw.startsWith('{'))
  const envelope = JSON.parse(raw)
  assert.equal(envelope.format, PROFILE_BACKUP_FORMAT)
  assert.equal(envelope.version, PROFILE_BACKUP_VERSION)
  assert.equal(envelope.createdAt, payload.createdAt)
  assert.equal(envelope.appVersion, '1.2.0')
  assert.equal(envelope.kdf.name, 'scrypt')
  assert.equal(envelope.kdf.N, 32768)
  assert.equal(envelope.cipher.name, 'aes-256-gcm')
  assert.ok(!raw.includes('example.com'))
  assert.ok(!raw.includes('UW2.secret-payload'))
  assert.ok(!raw.includes(PASSWORD))

  const restored = await decodeProfileBackup(raw, PASSWORD)
  assert.deepEqual(restored, validateProfileBackupPayload(payload))
  assert.deepEqual(restored.store, payload.store)
  assert.deepEqual(restored.config, payload.config)

  assert.deepEqual(profileBackupEnvelopeInfo(raw), { createdAt: payload.createdAt, appVersion: '1.2.0' })
  assert.deepEqual(profileBackupStats(restored), {
    accounts: 1,
    subscriptions: 2,
    templates: 1,
    nodes: 1,
    hasLicense: true
  })
})

test('stats do not require a license', async () => {
  const payload = fixture()
  delete payload.config.license
  const raw = await encodeProfileBackup(payload, PASSWORD)
  assert.equal(profileBackupStats(await decodeProfileBackup(raw, PASSWORD)).hasLicense, false)
})

test('rejects a wrong password', async () => {
  const raw = await encodeProfileBackup(fixture(), PASSWORD)
  await rejectsCode(decodeProfileBackup(raw, 'totally wrong but long'), 'BACKUP_BAD_PASSWORD')
})

test('rejects tampered ciphertext, tag and AAD metadata', async () => {
  const original = await encodeProfileBackup(fixture(), PASSWORD)

  const ciphertext = JSON.parse(original)
  const data = Buffer.from(ciphertext.payload, 'base64')
  data[0] ^= 0xff
  ciphertext.payload = data.toString('base64')
  await rejectsCode(decodeProfileBackup(JSON.stringify(ciphertext), PASSWORD), 'BACKUP_BAD_PASSWORD')

  const tag = JSON.parse(original)
  const tagBytes = Buffer.from(tag.cipher.tag, 'base64')
  tagBytes[0] ^= 0xff
  tag.cipher.tag = tagBytes.toString('base64')
  await rejectsCode(decodeProfileBackup(JSON.stringify(tag), PASSWORD), 'BACKUP_BAD_PASSWORD')

  const metadata = JSON.parse(original)
  metadata.createdAt = '2026-12-06T12:00:00.000Z'
  await rejectsCode(decodeProfileBackup(JSON.stringify(metadata), PASSWORD), 'BACKUP_BAD_PASSWORD')
})

test('enforces a minimum password length and a maximum byte size', async () => {
  await rejectsCode(encodeProfileBackup(fixture(), 'short'), 'BACKUP_WEAK_PASSWORD')
  const long = 'я'.repeat(129)
  await rejectsCode(encodeProfileBackup(fixture(), long), 'BACKUP_WEAK_PASSWORD')
  const raw = await encodeProfileBackup(fixture(), PASSWORD)
  await rejectsCode(decodeProfileBackup(raw, ''), 'BACKUP_WEAK_PASSWORD')
  await rejectsCode(decodeProfileBackup(raw, 42), 'BACKUP_WEAK_PASSWORD')
})

test('rejects malformed containers and bad base64', async () => {
  await rejectsCode(decodeProfileBackup('not json', PASSWORD), 'BACKUP_MALFORMED')
  await rejectsCode(decodeProfileBackup('null', PASSWORD), 'BACKUP_MALFORMED')

  const raw = await encodeProfileBackup(fixture(), PASSWORD)
  const wrongFormat = JSON.parse(raw)
  wrongFormat.format = 'other-backup'
  await rejectsCode(decodeProfileBackup(JSON.stringify(wrongFormat), PASSWORD), 'BACKUP_MALFORMED')

  const wrongKdf = JSON.parse(raw)
  wrongKdf.kdf.N = 2
  await rejectsCode(decodeProfileBackup(JSON.stringify(wrongKdf), PASSWORD), 'BACKUP_MALFORMED')

  const badBase64 = JSON.parse(raw)
  badBase64.payload = '%%%not-base64%%%'
  await rejectsCode(decodeProfileBackup(JSON.stringify(badBase64), PASSWORD), 'BACKUP_MALFORMED')

  const badSalt = JSON.parse(raw)
  badSalt.kdf.salt = Buffer.alloc(8).toString('base64')
  await rejectsCode(decodeProfileBackup(JSON.stringify(badSalt), PASSWORD), 'BACKUP_MALFORMED')
})

test('rejects files above the size cap without parsing them', async () => {
  const tooBig = 'x'.repeat(MAX_PROFILE_BACKUP_BYTES + 1)
  await rejectsCode(decodeProfileBackup(tooBig, PASSWORD), 'BACKUP_TOO_LARGE')
})

test('rejects prototype-pollution keys in the config tree', () => {
  const payload = fixture()
  payload.config = JSON.parse('{"appTheme":"dark","__proto__":{"polluted":true}}')
  throwsCode(() => validateProfileBackupPayload(payload), 'BACKUP_INVALID')
  assert.equal({}.polluted, undefined)

  const nested = fixture()
  nested.config = { appTheme: 'dark', background: { constructor: { prototype: { polluted: true } } } }
  throwsCode(() => validateProfileBackupPayload(nested), 'BACKUP_INVALID')
  assert.equal({}.polluted, undefined)
})

test('rejects invalid store fields and duplicate identifiers', () => {
  const badNodeType = fixture()
  badNodeType.store.accounts[0].subscriptions[0].nodes[0].type = 'openvpn'
  throwsCode(() => validateProfileBackupPayload(badNodeType), 'BACKUP_INVALID')

  const duplicateAccount = fixture()
  duplicateAccount.store.accounts.push({ ...duplicateAccount.store.accounts[0] })
  throwsCode(() => validateProfileBackupPayload(duplicateAccount), 'BACKUP_INVALID')

  const missingAccountId = fixture()
  delete missingAccountId.store.accounts[0].id
  throwsCode(() => validateProfileBackupPayload(missingAccountId), 'BACKUP_INVALID')

  const invalidFormat = fixture()
  invalidFormat.store.accounts[0].preferredFormat = 'yaml'
  throwsCode(() => validateProfileBackupPayload(invalidFormat), 'BACKUP_INVALID')

  const invalidTheme = fixture()
  invalidTheme.config.appTheme = 'neon'
  throwsCode(() => validateProfileBackupPayload(invalidTheme), 'BACKUP_INVALID')

  const tooManyRules = fixture()
  tooManyRules.store.templates[0].rules = Array.from({ length: 501 }, () => 'MATCH,DIRECT')
  throwsCode(() => validateProfileBackupPayload(tooManyRules), 'BACKUP_INVALID')
})

test('drops unknown top-level and nested fields on restore', () => {
  const payload = fixture()
  payload.extra = 'nope'
  payload.store.accounts[0].unexpected = 'nope'
  payload.store.accounts[0].subscriptions[0].unexpected = 'nope'
  const clean = validateProfileBackupPayload(payload)
  assert.equal('extra' in clean, false)
  assert.equal('unexpected' in clean.store.accounts[0], false)
  assert.equal('unexpected' in clean.store.accounts[0].subscriptions[0], false)
  assert.equal(clean.store.accounts[0].note, 'home')
  assert.equal(clean.store.accounts[0].active, true)
  assert.equal(clean.store.templates[0].builtin, true)
})

test('accepts runtime config with undefined optional fields and drops them', async () => {
  const payload = fixture()
  payload.config.optionalPreview = undefined
  payload.config.background = { ...payload.config.background, image: undefined }
  payload.store.accounts[0].note = undefined
  payload.store.accounts[0].subscriptions[0].error = undefined
  const clean = validateProfileBackupPayload(payload)
  assert.equal('optionalPreview' in clean.config, false)
  assert.equal('image' in clean.config.background, false)
  assert.equal('note' in clean.store.accounts[0], false)
  assert.equal('error' in clean.store.accounts[0].subscriptions[0], false)
  const raw = await encodeProfileBackup(clean, PASSWORD)
  assert.deepEqual(validateProfileBackupPayload(await decodeProfileBackup(raw, PASSWORD)), clean)
})
