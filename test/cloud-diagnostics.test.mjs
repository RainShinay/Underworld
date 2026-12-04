import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import {
  buildCloudDiagnosticsUpload,
  compareCloudDiagnosticsRuns,
  parseCloudDiagnosticsHistory,
  parseCloudDiagnosticsRemoved,
  parseCloudDiagnosticsUpload
} from '../src/shared/cloud-diagnostics.ts'

function meta(overrides = {}) {
  return {
    id: 'diag-11111111',
    createdAt: '2026-06-01T10:00:00.000Z',
    appVersion: '1.2.0',
    tookMs: 1200,
    total: 3,
    counts: { ok: 2, warn: 1, fail: 0 },
    issues: ['DNS 8.8.8.8 → google.com'],
    ...overrides
  }
}

function apiRun(overrides = {}) {
  return {
    id: 'diag-aaaaaaaa',
    appVersion: '1.2.0',
    createdAt: '2026-06-01T10:00:00.000Z',
    tookMs: 1200,
    total: 3,
    counts: { ok: 2, warn: 1, fail: 0 },
    issues: ['DNS 8.8.8.8 → google.com'],
    receivedAt: '2026-06-01T10:00:01.000Z',
    ...overrides
  }
}

test('cloud diagnostics: upload includes only whitelisted metadata', () => {
  const raw = JSON.parse(JSON.stringify({
    ...meta(),
    report: { system: ['C:\\Users\\test'] },
    secret: 'TOP-SECRET',
    path: 'C:\\Users\\test\\.ssh\\id_ed25519'
  }))
  const { runs, skipped } = buildCloudDiagnosticsUpload([raw])
  assert.equal(runs.length, 1)
  assert.equal(skipped, 0)
  assert.deepEqual(Object.keys(runs[0]).sort(), ['appVersion', 'counts', 'createdAt', 'id', 'issues', 'tookMs', 'total'])
  assert.equal(JSON.stringify(runs[0]).includes('TOP-SECRET'), false)
  assert.equal(JSON.stringify(runs[0]).includes('.ssh'), false)
  assert.equal(JSON.stringify(runs[0]).includes('report'), false)
})

test('cloud diagnostics: issues and version are sanitized', () => {
  const { runs } = buildCloudDiagnosticsUpload([meta({
    appVersion: '1.2.0\nINJECT',
    issues: ['  safe   label  ', 'ok@example.com', '<script>alert(1)</script>', 'safe label']
  })])
  assert.equal(runs.length, 1)
  assert.equal(runs[0].appVersion, 'unknown')
  assert.deepEqual(runs[0].issues, ['safe label'])
})

test('cloud diagnostics: duplicate, future, invalid and extra runs are skipped', () => {
  const future = new Date(Date.now() + 10 * 60000).toISOString()
  const entries = [
    meta(),
    meta(),
    meta({ id: 'diag-22222222', createdAt: future }),
    meta({ id: 'diag-33333333', total: 2, counts: { ok: 1, warn: 0, fail: 0 } }),
    meta({ id: 'diag-44444444', tookMs: -1 }),
    meta({ id: '../secret' })
  ]
  const { runs, skipped } = buildCloudDiagnosticsUpload(entries)
  assert.equal(runs.length, 1)
  assert.equal(skipped, 5)
})

test('cloud diagnostics: batch is capped at 20', () => {
  const entries = Array.from({ length: 21 }, (_, index) => meta({
    id: 'diag-' + String(index).padStart(8, '0')
  }))
  const { runs, skipped } = buildCloudDiagnosticsUpload(entries)
  assert.equal(runs.length, 20)
  assert.equal(skipped, 1)
})

test('cloud diagnostics: prototype keys are not copied', () => {
  const raw = JSON.parse('{"id":"diag-55555555","createdAt":"2026-06-01T10:00:00.000Z","appVersion":"1.2.0","tookMs":null,"total":1,"counts":{"ok":1,"warn":0,"fail":0},"issues":["ok"],"__proto__":{"polluted":true}}')
  const { runs } = buildCloudDiagnosticsUpload([raw])
  assert.equal(runs.length, 1)
  assert.equal(Object.prototype.polluted, undefined)
  assert.equal(JSON.stringify(runs[0]).includes('polluted'), false)
  assert.deepEqual(Object.keys(runs[0]).sort(), ['appVersion', 'counts', 'createdAt', 'id', 'issues', 'tookMs', 'total'])
})

test('cloud diagnostics: response parser drops malformed rows and extra fields', () => {
  const good = apiRun({ extra: 'TOP-SECRET', issues: ['safe', '<b>bad</b>', 'safe'] })
  const badSum = apiRun({ id: 'diag-bbbbbbbb', total: 2, counts: { ok: 1, warn: 0, fail: 0 } })
  const badDate = apiRun({ id: 'diag-cccccccc', receivedAt: 'not-a-date' })
  const parsed = parseCloudDiagnosticsHistory({ runs: [good, badSum, badDate], retentionDays: 180, limit: 100, extra: 'TOP-SECRET' })
  assert.ok(parsed)
  assert.equal(parsed.runs.length, 1)
  assert.deepEqual(Object.keys(parsed.runs[0]).sort(), [
    'appVersion', 'counts', 'createdAt', 'id', 'issues', 'receivedAt', 'tookMs', 'total'
  ])
  assert.deepEqual(parsed.runs[0].issues, ['safe'])
  assert.equal(JSON.stringify(parsed).includes('TOP-SECRET'), false)
  assert.equal(JSON.stringify(parsed).includes('<b>'), false)
})

test('cloud diagnostics: history envelope validation', () => {
  assert.equal(parseCloudDiagnosticsHistory(null), null)
  assert.equal(parseCloudDiagnosticsHistory({}), null)
  assert.equal(parseCloudDiagnosticsHistory({ runs: [], retentionDays: 0, limit: 100 }), null)
  assert.equal(parseCloudDiagnosticsHistory({ runs: [], retentionDays: 180, limit: 101 }), null)
  assert.deepEqual(parseCloudDiagnosticsHistory({ runs: [], retentionDays: 180, limit: 100 }), {
    runs: [], retentionDays: 180, limit: 100
  })
})

test('cloud diagnostics: upload and removed envelopes validate counters', () => {
  const base = { runs: [apiRun()], retentionDays: 180, limit: 100 }
  const upload = parseCloudDiagnosticsUpload({ ...base, accepted: 1, skippedStale: 0, extra: 'ignored' })
  assert.ok(upload)
  assert.equal(upload.accepted, 1)
  assert.equal(upload.skippedStale, 0)
  assert.equal(JSON.stringify(upload).includes('ignored'), false)
  assert.equal(parseCloudDiagnosticsUpload({ ...base, accepted: -1, skippedStale: 0 }), null)
  assert.equal(parseCloudDiagnosticsUpload({ ...base, accepted: 1 }), null)
  assert.equal(parseCloudDiagnosticsRemoved({ removed: 3 }), 3)
  assert.equal(parseCloudDiagnosticsRemoved({ removed: 0 }), 0)
  assert.equal(parseCloudDiagnosticsRemoved({ removed: -1 }), null)
  assert.equal(parseCloudDiagnosticsRemoved({ removed: '1' }), null)
})

test('cloud diagnostics: comparison computes deltas and issue changes without mutation', () => {
  const before = apiRun({
    id: 'diag-11111111',
    total: 4,
    tookMs: 1200,
    counts: { ok: 2, warn: 1, fail: 1 },
    issues: ['A', 'B', 'C']
  })
  const after = apiRun({
    id: 'diag-22222222',
    total: 5,
    tookMs: 800,
    counts: { ok: 3, warn: 1, fail: 1 },
    issues: ['B', 'C', 'D']
  })
  const comparison = compareCloudDiagnosticsRuns(before, after)
  assert.ok(comparison)
  assert.deepEqual(comparison.delta, { total: 1, ok: 1, warn: 0, fail: 0, tookMs: -400 })
  assert.deepEqual(comparison.issues, { added: ['D'], removed: ['A'] })
  assert.equal(comparison.before.id, 'diag-11111111')
  assert.equal(comparison.after.id, 'diag-22222222')
  assert.notEqual(comparison.before, before)
  assert.deepEqual(before.issues, ['A', 'B', 'C'])
  assert.deepEqual(after.issues, ['B', 'C', 'D'])
})

test('cloud diagnostics: comparison rejects same, malformed and one-sided duration runs', () => {
  const before = apiRun({ id: 'diag-11111111', issues: [] })
  assert.equal(compareCloudDiagnosticsRuns(before, { ...before }), null)
  assert.equal(compareCloudDiagnosticsRuns(before, apiRun({ total: 4, counts: { ok: 2, warn: 1, fail: 0 } })), null)
  const noTook = compareCloudDiagnosticsRuns(before, apiRun({ id: 'diag-22222222', tookMs: null }))
  assert.ok(noTook)
  assert.equal(noTook.delta.tookMs, null)
  const same = compareCloudDiagnosticsRuns(before, apiRun({ id: 'diag-22222222', issues: [] }))
  assert.ok(same)
  assert.deepEqual(same.issues, { added: [], removed: [] })
})

test('cloud diagnostics: IPC handlers use h without event args', async () => {
  const source = await readFile(new URL('../src/main/utils/ipc.ts', import.meta.url), 'utf8')
  for (const channel of ['cloud:diagnostics', 'cloud:diagnosticsUpload', 'cloud:diagnosticsDelete', 'cloud:diagnosticsClear']) {
    assert.match(source, new RegExp("ipcMain\\.handle\\('" + channel + "', h\\("), channel)
    assert.doesNotMatch(source, new RegExp("ipcMain\\.handle\\('" + channel + "',[^\\n]*\\(\\s*_event"), channel)
  }
  for (const name of ['listCloudDiagnostics', 'uploadCloudDiagnostics', 'deleteCloudDiagnosticsRun', 'clearCloudDiagnostics']) {
    assert.match(source, new RegExp('\\b' + name + '\\b'), name)
  }
})
