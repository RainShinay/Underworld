import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import {
  ConfigImportError,
  MAX_CONFIG_IMPORT_BYTES,
  MAX_CONFIG_IMPORT_CHANGES,
  buildConfigImportPreview,
  mergeConfigImport,
  parseConfigImport
} from '../src/main/core/config-import-format.ts'
import {
  CONFIG_EXPORT_REDACTED_FIELDS,
  buildConfigExport
} from '../src/main/core/config-export-format.ts'

function base(overrides = {}) {
  return {
    appTheme: 'dark',
    autoLaunch: false,
    autoCheckUpdate: true,
    maxLogDays: 7,
    disableGPU: false,
    tgws: { enabled: false, host: '127.0.0.1', port: 1443, secret: 'old-secret' },
    hosts: { enabled: false, domains: [] },
    license: { plan: 'free' },
    ...overrides
  }
}

function expectCode(fn, code) {
  assert.throws(fn, (error) => error instanceof ConfigImportError && error.code === code)
}

test('config import: preview redacts values and reports paths', () => {
  const current = base()
  const raw = JSON.stringify({
    version: 1,
    exportedAt: '2026-05-01T10:00:00.000Z',
    config: {
      appTheme: 'light',
      tgws: { enabled: true, secret: 'TOP-SECRET-SERVER' },
      hosts: { domains: ['example.com'] },
      license: { plan: 'pro', key: 'LICENSE-KEY-123' },
      aliens: { x: 1 }
    }
  })
  const parsed = parseConfigImport(raw, current)
  const preview = buildConfigImportPreview(parsed, {
    token: 'token-1',
    fileName: 'underworld-config.json',
    createdAt: '2026-06-01T00:00:00.000Z',
    expiresAt: '2026-06-01T00:10:00.000Z'
  })
  assert.equal(preview.version, 1)
  assert.equal(preview.exportedAt, '2026-05-01T10:00:00.000Z')
  assert.equal(preview.hasLicense, true)
  assert.deepEqual(preview.ignoredKeys, ['aliens'])
  assert.ok(preview.changeCount >= 4)
  assert.ok(preview.sections.includes('tgws'))
  const secretChange = preview.changes.find((change) => change.path === 'tgws.secret')
  assert.equal(secretChange.kind, 'changed')
  assert.equal(secretChange.type, 'string')
  assert.equal(preview.changes.some((change) => change.path.startsWith('license')), false)
  const dumped = JSON.stringify(preview)
  assert.equal(dumped.includes('TOP-SECRET-SERVER'), false)
  assert.equal(dumped.includes('LICENSE-KEY-123'), false)
  assert.equal(dumped.includes('old-secret'), false)
  assert.equal(Object.prototype.hasOwnProperty.call(preview, 'config'), false)
  assert.equal(parsed.config.license, undefined)
  assert.equal(parsed.config.licenseDeviceId, undefined)
  assert.equal(preview.createdAt, '2026-05-01T10:00:00.000Z')
  assert.equal(preview.expiresAt, '2026-06-01T00:10:00.000Z')
})

test('config import: identical config has no changes and no sections', () => {
  const current = base()
  const preview = parseConfigImport(JSON.stringify({ config: current }), current)
  assert.equal(preview.changeCount, 0)
  assert.deepEqual(preview.changes, [])
  assert.deepEqual(preview.sections, [])
  assert.equal(preview.truncated, false)
})

test('config import: merge replaces arrays and keeps unrelated settings', () => {
  const current = base({ hosts: { enabled: false, domains: ['old.test'], note: 'keep' } })
  const parsed = parseConfigImport(JSON.stringify({
    config: { hosts: { domains: ['a.test', 'b.test'] } }
  }), current)
  const merged = mergeConfigImport(current, parsed.config)
  assert.deepEqual(merged.hosts.domains, ['a.test', 'b.test'])
  assert.equal(merged.hosts.note, 'keep')
  assert.equal(merged.hosts.enabled, false)
  assert.deepEqual(current.hosts.domains, ['old.test'])
  assert.equal(parsed.changes.find((change) => change.path === 'hosts.domains').type, 'array')
})


test('config export: omits credentials without mutating the live config', () => {
  const current = base({
    tgws: { enabled: true, host: '127.0.0.1', port: 1443, secret: 'TG-SECRET' },
    warp: { enabled: true, bind: '127.0.0.1', mode: 'direct', key: 'WARP-PRIVATE-KEY' },
    license: { key: 'SIGNED-LICENSE', plan: 'pro', keyId: 'key-id-123' },
    licenseDeviceId: 'device-id-1234567890'
  })
  const exported = buildConfigExport(current, '2026-05-02T00:00:00.000Z')
  assert.equal(exported.exportedAt, '2026-05-02T00:00:00.000Z')
  assert.deepEqual(exported.redactedFields, [...CONFIG_EXPORT_REDACTED_FIELDS])
  assert.equal(Object.prototype.hasOwnProperty.call(exported.config, 'license'), false)
  assert.equal(Object.prototype.hasOwnProperty.call(exported.config, 'licenseDeviceId'), false)
  assert.equal(Object.prototype.hasOwnProperty.call(exported.config.tgws, 'secret'), false)
  assert.equal(Object.prototype.hasOwnProperty.call(exported.config.warp, 'key'), false)
  assert.equal(exported.config.tgws.enabled, true)
  assert.equal(exported.config.warp.bind, '127.0.0.1')
  assert.equal(current.tgws.secret, 'TG-SECRET')
  assert.equal(current.warp.key, 'WARP-PRIVATE-KEY')
  const dumped = JSON.stringify(exported)
  assert.equal(dumped.includes('TG-SECRET'), false)
  assert.equal(dumped.includes('WARP-PRIVATE-KEY'), false)
  assert.equal(dumped.includes('SIGNED-LICENSE'), false)
  assert.equal(dumped.includes('device-id-1234567890'), false)
})

test('config import: keeps the current license and ignores entitlement fields', () => {
  const current = base({
    license: { key: 'CURRENT-SIGNED-LICENSE', plan: 'pro', keyId: 'current-key-id' },
    licenseDeviceId: 'current-device-id-12345',
    tgws: { enabled: true, host: '127.0.0.1', port: 1443, secret: 'KEEP-THIS-SECRET' }
  })
  const parsed = parseConfigImport(JSON.stringify({
    config: {
      appTheme: 'light',
      license: { key: 'ATTACKER-KEY', plan: 'pro', keyId: 'attacker-key-id' },
      licenseDeviceId: 'attacker-device-id-1234',
      tgws: { secret: 'IMPORTED-SECRET' }
    }
  }), current)
  assert.equal(parsed.hasLicense, true)
  assert.equal(parsed.config.license, undefined)
  assert.equal(parsed.config.licenseDeviceId, undefined)
  assert.equal(parsed.changes.some((change) => change.path.startsWith('license')), false)
  const merged = mergeConfigImport(current, parsed.config)
  assert.deepEqual(merged.license, current.license)
  assert.equal(merged.licenseDeviceId, current.licenseDeviceId)
  assert.equal(merged.tgws.enabled, true)
  assert.equal(merged.tgws.secret, 'IMPORTED-SECRET')
})

test('config export and import round-trip does not clear local credentials', () => {
  const current = base({
    tgws: { enabled: true, host: '127.0.0.1', port: 1443, secret: 'LOCAL-SECRET' },
    warp: { enabled: true, bind: '127.0.0.1', mode: 'direct', key: 'LOCAL-WARP-KEY' },
    license: { key: 'LOCAL-LICENSE', plan: 'pro', keyId: 'local-key-id' },
    licenseDeviceId: 'local-device-id-123456'
  })
  const exported = buildConfigExport(current, '2026-05-03T00:00:00.000Z')
  const parsed = parseConfigImport(JSON.stringify(exported), current)
  const merged = mergeConfigImport(current, parsed.config)
  assert.equal(parsed.hasLicense, false)
  assert.equal(parsed.changeCount, 0)
  assert.deepEqual(merged.license, current.license)
  assert.equal(merged.licenseDeviceId, current.licenseDeviceId)
  assert.equal(merged.tgws.secret, 'LOCAL-SECRET')
  assert.equal(merged.warp.key, 'LOCAL-WARP-KEY')
})

test('config import: rejects malformed envelopes and unsupported versions', () => {
  const current = base()
  expectCode(() => parseConfigImport('not json', current), 'CONFIG_IMPORT_INVALID')
  expectCode(() => parseConfigImport(JSON.stringify({ version: 1 }), current), 'CONFIG_IMPORT_INVALID')
  expectCode(() => parseConfigImport(JSON.stringify({ config: [] }), current), 'CONFIG_IMPORT_INVALID')
  expectCode(() => parseConfigImport(JSON.stringify({ version: 2, config: {} }), current), 'CONFIG_IMPORT_UNSUPPORTED_VERSION')
})

test('config import: rejects oversized and over-complex input', () => {
  const current = base()
  const huge = JSON.stringify({ config: { appTheme: 'x'.repeat(MAX_CONFIG_IMPORT_BYTES) } })
  expectCode(() => parseConfigImport(huge, current), 'CONFIG_IMPORT_TOO_LARGE')

  let deep = { leaf: true }
  for (let i = 0; i < 30; i++) deep = { child: deep }
  expectCode(() => parseConfigImport(JSON.stringify({ config: { tgws: deep } }), current), 'CONFIG_IMPORT_TOO_COMPLEX')

  const wide = {}
  for (let i = 0; i < 5001; i++) wide['k' + i] = i
  expectCode(() => parseConfigImport(JSON.stringify({ config: { tgws: wide } }), current), 'CONFIG_IMPORT_TOO_COMPLEX')
})

test('config import: strips prototype keys without polluting objects', () => {
  const current = base()
  const raw = JSON.stringify({
    config: {
      appTheme: 'light',
      __proto__: { polluted: true },
      constructor: { prototype: { hacked: true } },
      tgws: { enabled: true, __proto__: { nested: true } }
    }
  })
  const preview = parseConfigImport(raw, current)
  const merged = mergeConfigImport(current, preview.config)
  assert.equal({}.polluted, undefined)
  assert.equal({}.hacked, undefined)
  assert.equal({}.nested, undefined)
  assert.equal(preview.config.appTheme, 'light')
  assert.equal(merged.tgws.enabled, true)
})

test('config import: caps the displayed diff without losing the count', () => {
  const current = base({ hosts: { enabled: false } })
  const hosts = {}
  for (let i = 0; i < MAX_CONFIG_IMPORT_CHANGES + 25; i++) hosts['k' + i] = 'v' + i
  const preview = parseConfigImport(JSON.stringify({ config: { hosts } }), current)
  assert.equal(preview.changeCount, MAX_CONFIG_IMPORT_CHANGES)
  assert.equal(preview.changes.length, MAX_CONFIG_IMPORT_CHANGES)
  assert.equal(preview.truncated, true)
  assert.deepEqual(preview.sections, ['hosts'])
})

test('config import: IPC handlers receive the token directly, without a shifted event argument', async () => {
  // h() strips the Electron event and forwards only renderer arguments. A callback
  // declared as (_event, token) therefore receives the token in _event and passes
  // undefined to applyConfigImport. This guard catches that exact regression.
  const source = await readFile(new URL('../src/main/utils/ipc.ts', import.meta.url), 'utf8')
  assert.doesNotMatch(source, /h\((?:async\s*)?\(\s*_event/)
  assert.match(source, /ipcMain\.handle\('config:importApply', h\(\(token: unknown\) => applyConfigImport\(token\)\)\)/)
  assert.match(source, /ipcMain\.handle\('config:importCancel', h\(\(token: unknown\) => cancelConfigImport\(token\)\)\)/)
})
