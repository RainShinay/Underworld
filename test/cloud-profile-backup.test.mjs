import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import {
  CLOUD_PROFILE_BACKUP_LIMIT,
  CLOUD_PROFILE_BACKUP_MAX_BYTES,
  parseCloudProfileBackupDownload,
  parseCloudProfileBackupHistory,
  parseCloudProfileBackupRemoved,
  parseCloudProfileBackupUpload
} from '../src/shared/cloud-profile-backup.ts'

function meta(id = 'backup-11111111', overrides = {}) {
  return {
    id,
    appVersion: '1.2.0',
    createdAt: '2026-06-01T10:00:00.000Z',
    bytes: 4096,
    receivedAt: '2026-06-01T10:00:01.000Z',
    ...overrides
  }
}

function history(count = 1, overrides = {}) {
  return {
    backups: Array.from({ length: count }, (_, index) => meta('backup-' + String(index).padStart(8, '0'))),
    retentionDays: 90,
    limit: CLOUD_PROFILE_BACKUP_LIMIT,
    maxBytes: CLOUD_PROFILE_BACKUP_MAX_BYTES,
    ...overrides
  }
}

test('cloud profile backup: history accepts empty and normalizes metadata', () => {
  const parsed = parseCloudProfileBackupHistory({
    ...history(),
    backups: [meta('backup-aaaaaaaa', {
      appVersion: '  1.2.0  ',
      extra: 'TOP-SECRET',
      envelope: 'should-not-survive'
    })],
    ignored: true
  })
  assert.ok(parsed)
  assert.deepEqual(Object.keys(parsed.backups[0]).sort(), [
    'appVersion', 'bytes', 'createdAt', 'id', 'receivedAt'
  ])
  assert.equal(parsed.backups[0].appVersion, '1.2.0')
  assert.equal(JSON.stringify(parsed).includes('TOP-SECRET'), false)
  assert.equal(JSON.stringify(parsed).includes('envelope'), false)
  const empty = parseCloudProfileBackupHistory({ ...history(), backups: [] })
  assert.ok(empty)
  assert.deepEqual(empty.backups, [])
})

test('cloud profile backup: history drops malformed rows and duplicates', () => {
  const parsed = parseCloudProfileBackupHistory({
    ...history(),
    backups: [
      meta('backup-aaaaaaaa'),
      meta('backup-aaaaaaaa'),
      meta('backup-bbbbbbbb', { bytes: 0 }),
      meta('backup-cccccccc', { bytes: CLOUD_PROFILE_BACKUP_MAX_BYTES + 1 }),
      meta('backup-dddddddd', { createdAt: 'not-a-date' }),
      meta('backup-eeeeeeee', { receivedAt: '2026-06-01T10:00:01Z' }),
      meta('backup-ffffffff', { appVersion: '1.2.0\nINJECT' }),
      meta('../secret')
    ]
  })
  assert.ok(parsed)
  assert.deepEqual(parsed.backups.map((item) => item.id), ['backup-aaaaaaaa'])
})

test('cloud profile backup: history caps at five rows and validates limits', () => {
  const parsed = parseCloudProfileBackupHistory(history(7))
  assert.ok(parsed)
  assert.equal(parsed.backups.length, CLOUD_PROFILE_BACKUP_LIMIT)
  assert.equal(parseCloudProfileBackupHistory(null), null)
  assert.equal(parseCloudProfileBackupHistory({}), null)
  assert.equal(parseCloudProfileBackupHistory({ ...history(), retentionDays: 0 }), null)
  assert.equal(parseCloudProfileBackupHistory({ ...history(), limit: 6 }), null)
  assert.equal(parseCloudProfileBackupHistory({ ...history(), maxBytes: 0 }), null)
})

test('cloud profile backup: upload requires its returned backup in the list', () => {
  const base = history()
  const upload = parseCloudProfileBackupUpload({ ...base, backup: meta('backup-00000000') })
  assert.ok(upload)
  assert.equal(upload.backup.id, 'backup-00000000')
  assert.equal(upload.backups.length, 1)
  assert.equal(parseCloudProfileBackupUpload({ ...base, backup: meta('backup-ffffffff') }), null)
  assert.equal(parseCloudProfileBackupUpload({ ...base, backup: { id: 'backup-00000000' } }), null)
  assert.equal(parseCloudProfileBackupUpload({ ...base, backup: meta('../secret') }), null)
})

test('cloud profile backup: download accepts only an opaque bounded envelope', () => {
  const envelope = JSON.stringify({ format: 'underworld-backup', version: 1 })
  const download = parseCloudProfileBackupDownload({ backup: { ...meta(), envelope } })
  assert.ok(download)
  assert.equal(download.envelope, envelope)
  assert.deepEqual(Object.keys(download).sort(), [
    'appVersion', 'bytes', 'createdAt', 'envelope', 'id', 'receivedAt'
  ])
  assert.equal(parseCloudProfileBackupDownload({ backup: { ...meta(), envelope: '' } }), null)
  assert.equal(parseCloudProfileBackupDownload({ backup: { ...meta(), envelope: 'x'.repeat(CLOUD_PROFILE_BACKUP_MAX_BYTES + 1) } }), null)
  assert.equal(parseCloudProfileBackupDownload({ backup: { ...meta(), envelope: 42 } }), null)
  assert.equal(parseCloudProfileBackupDownload({ backup: meta() }), null)
})

test('cloud profile backup: removed counter is a bounded integer', () => {
  assert.equal(parseCloudProfileBackupRemoved({ removed: 0 }), 0)
  assert.equal(parseCloudProfileBackupRemoved({ removed: 5 }), 5)
  assert.equal(parseCloudProfileBackupRemoved({ removed: -1 }), null)
  assert.equal(parseCloudProfileBackupRemoved({ removed: 6 }), null)
  assert.equal(parseCloudProfileBackupRemoved({ removed: '1' }), null)
  assert.equal(parseCloudProfileBackupRemoved(null), null)
})

test('cloud profile backup: IPC handlers use h and forward no Electron event', async () => {
  const source = await readFile(new URL('../src/main/utils/ipc.ts', import.meta.url), 'utf8')
  for (const channel of [
    'cloud:profileBackups',
    'cloud:profileBackupsUpload',
    'cloud:profileBackupsDownload',
    'cloud:profileBackupsInspect',
    'cloud:profileBackupsDelete',
    'cloud:profileBackupsClear'
  ]) {
    assert.match(source, new RegExp("ipcMain\\.handle\\('" + channel + "', h\\("), channel)
    assert.doesNotMatch(source, new RegExp("ipcMain\\.handle\\('" + channel + "',[^\\n]*\\(\\s*_event"), channel)
  }
  for (const name of [
    'listCloudProfileBackups',
    'uploadCloudProfileBackup',
    'downloadCloudProfileBackup',
    'inspectCloudProfileBackup',
    'deleteCloudProfileBackup',
    'clearCloudProfileBackups'
  ]) {
    assert.match(source, new RegExp('\\b' + name + '\\b'), name)
  }
})
