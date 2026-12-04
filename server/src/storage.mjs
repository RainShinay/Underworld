import { AsyncLocalStorage } from 'node:async_hooks'
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const txContext = new AsyncLocalStorage()

function assertSchema(schema) {
  if (!/^[a-z_][a-z0-9_]{0,62}$/.test(schema)) throw new Error('Invalid Postgres schema name')
  return schema
}

function toPostgres(text) {
  let index = 0
  return text.replace(/\?/g, () => '$' + (++index))
}

function prepareStatement(db, text) {
  return {
    get: (...params) => db.get(text, params),
    all: (...params) => db.all(text, params),
    run: (...params) => db.run(text, params)
  }
}

async function sqliteStorage(config) {
 // node:sqlite грузим лениво: на Vercel/Postgres этот модуль не нужен.
 const { DatabaseSync } = await import('node:sqlite')
 const db = new DatabaseSync(config.dbPath)
  const cache = new Map()
  let queue = Promise.resolve()
  const statement = (text) => {
    if (!cache.has(text)) cache.set(text, db.prepare(text))
    return cache.get(text)
  }
  const direct = {
    get: (text, params) => statement(text).get(...params),
    all: (text, params) => statement(text).all(...params),
    run: (text, params) => statement(text).run(...params),
    exec: (text) => { db.exec(text) }
  }
  const enqueue = (fn) => {
    const next = queue.then(fn, fn)
    queue = next.then(() => {}, () => {})
    return next
  }
  const call = (method, text, params = []) => {
    if (txContext.getStore()?.kind === 'sqlite') return Promise.resolve(direct[method](text, params))
    return enqueue(() => direct[method](text, params))
  }
  const storage = {
    kind: 'sqlite',
    get: async (text, params = []) => call('get', text, params),
    all: async (text, params = []) => call('all', text, params),
    run: async (text, params = []) => call('run', text, params),
    exec: async (text) => call('exec', text),
    async transaction(fn) {
      if (txContext.getStore()) return fn()
      return enqueue(async () => {
        db.exec('BEGIN IMMEDIATE')
        try {
          const result = await txContext.run({ kind: 'sqlite' }, fn)
          db.exec('COMMIT')
          return result
        } catch (error) {
          try { db.exec('ROLLBACK') } catch {}
          throw error
        }
      })
    },
    async close() { db.close() },
    prepare: (text) => prepareStatement(storage, text)
  }
  return storage
}

async function postgresStorage(config) {
let pg
try {
pg = (await import('pg')).default
} catch {
throw new Error('The pg package is required when SUPABASE_DB_URL is set: run npm install in server/')
}
pg.types.setTypeParser(20, (value) => Number(value))
pg.types.setTypeParser(1700, (value) => Number(value))
const schema = assertSchema(config.dbSchema || 'underworld')
  const pool = new pg.Pool({
    connectionString: config.databaseUrl,
    max: config.dbPoolSize || 10,
    ssl: config.dbSsl === false ? false : { rejectUnauthorized: false },
    options: '-c search_path=' + schema + ',public'
  })
  pool.on('error', (error) => console.error('[db] postgres pool error:', error.message))
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const retryable = (error) => /SSL connection|ECONNREFUSED|EAI_AGAIN|ENOTFOUND/i.test(String(error?.message || ''))
const query = async (text, params = []) => {
const client = txContext.getStore()?.client
if (client) return client.query(toPostgres(text), params)
for (let attempt = 1; ; attempt += 1) {
try {
return await pool.query(toPostgres(text), params)
} catch (error) {
if (attempt >= 3 || !retryable(error)) throw error
console.warn('[db] Supabase query retry', attempt + '/3:', error.message)
await sleep(attempt * 500)
}
}
}
const ensureSchema = async () => {
    const found = await query('select to_regclass(?) as name', [schema + '.accounts'])
    if (found.rows[0]?.name) return
    if (!config.dbAutoMigrate) {
      throw new Error('Supabase schema is missing. Run server/scripts/migrate-supabase.mjs or set SUPABASE_AUTO_MIGRATE=1')
    }
    const sql = readFileSync(resolve(ROOT, 'supabase', 'api_schema.sql'), 'utf8').replace(/\bunderworld\b/g, schema)
    await query(sql)
    console.log('[db] Supabase schema ' + schema + ' initialised')
  }
  const storage = {
    kind: 'postgres',
    schema,
    get: async (text, params = []) => (await query(text, params)).rows[0] || null,
    all: async (text, params = []) => (await query(text, params)).rows,
    run: async (text, params = []) => {
      const result = await query(text, params)
      return { changes: result.rowCount || 0, lastInsertRowid: 0 }
    },
    exec: async (text) => { await query(text) },
    async transaction(fn) {
      if (txContext.getStore()) return fn()
      const client = await pool.connect()
      try {
        await client.query('BEGIN')
        const result = await txContext.run({ kind: 'postgres', client }, fn)
        await client.query('COMMIT')
        return result
      } catch (error) {
        try { await client.query('ROLLBACK') } catch {}
        throw error
      } finally {
        client.release()
      }
    },
    async close() { await pool.end() },
    prepare: (text) => prepareStatement(storage, text)
  }
  await query('select 1')
  await ensureSchema()
 // Таблица лимитов нужна и на уже существующих БД: ensureSchema вызывается
 // только при первичном развёртывании и не добавляет новые таблицы.
 await query('CREATE TABLE IF NOT EXISTS rate_limits (' +
 'bucket TEXT NOT NULL, window_start BIGINT NOT NULL, count INTEGER NOT NULL, ' +
 'PRIMARY KEY (bucket, window_start))')
 await query('CREATE INDEX IF NOT EXISTS uw_rate_limits_window ON rate_limits(window_start)')
  // Новые таблицы добавляем и в уже существующие БД: ensureSchema срабатывает
  // только при первичном развёртывании и не обновляет живой Supabase.
  await query('CREATE TABLE IF NOT EXISTS diagnostics_runs (' +
    'account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, id TEXT NOT NULL, ' +
    'app_version TEXT NOT NULL, created_at TEXT NOT NULL, took_ms INTEGER, total INTEGER NOT NULL, ' +
    'ok_count INTEGER NOT NULL, warn_count INTEGER NOT NULL, fail_count INTEGER NOT NULL, ' +
    'issues TEXT NOT NULL DEFAULT \'[]\', received_at TEXT NOT NULL, ' +
    'PRIMARY KEY(account_id, id))')
  await query('CREATE INDEX IF NOT EXISTS idx_diagnostics_runs_account ON diagnostics_runs(account_id, created_at)')
  await query('CREATE TABLE IF NOT EXISTS profile_backups (' +
    'account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, id TEXT NOT NULL, ' +
    'app_version TEXT NOT NULL, created_at TEXT NOT NULL, bytes INTEGER NOT NULL, ' +
    'envelope TEXT NOT NULL, received_at TEXT NOT NULL, ' +
    'PRIMARY KEY(account_id, id))')
  await query('CREATE INDEX IF NOT EXISTS idx_profile_backups_account ON profile_backups(account_id, created_at)')
  return storage
}

export async function createStorage(config) {
  if (config.databaseUrl) return postgresStorage(config)
  return sqliteStorage(config)
}
