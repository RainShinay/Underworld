import { DatabaseSync } from 'node:sqlite'
import { mkdirSync, readdirSync, statSync, unlinkSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'

// Онлайн-бэкап без остановки API. SQLite VACUUM INTO создаёт согласованный
// снимок, даже когда сервер продолжает писать.
const dbPath = resolve(process.env.DB_PATH || './data/underworld.db')
const backupDir = resolve(process.env.BACKUP_DIR || join(dirname(dbPath), 'backups'))
const keepDays = Math.max(1, Number(process.env.BACKUP_KEEP_DAYS) || 14)

mkdirSync(backupDir, { recursive: true })
const stamp = new Date().toISOString().replace(/[:.]/g, '-')
const target = join(backupDir, 'underworld-' + stamp + '.db')

const db = new DatabaseSync(dbPath, { readOnly: false })
try {
  db.exec("VACUUM INTO '" + target.replace(/'/g, "''") + "'")
} finally {
  db.close()
}

const cutoff = Date.now() - keepDays * 24 * 60 * 60 * 1000
let removed = 0
for (const name of readdirSync(backupDir)) {
  if (!name.endsWith('.db')) continue
  const file = join(backupDir, name)
  if (statSync(file).mtimeMs < cutoff) {
    unlinkSync(file)
    removed += 1
  }
}
console.log(JSON.stringify({ ok: true, target, keepDays, removed }))
