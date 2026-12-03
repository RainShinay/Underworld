import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import pg from 'pg'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const url = String(process.env.SUPABASE_DB_URL || '').trim()
const schema = String(process.env.SUPABASE_DB_SCHEMA || 'underworld').trim()
if (!url) {
  console.error('SUPABASE_DB_URL is required')
  process.exit(1)
}
if (!/^[a-z_][a-z0-9_]{0,62}$/.test(schema)) {
  console.error('Invalid SUPABASE_DB_SCHEMA')
  process.exit(1)
}
const sql = readFileSync(resolve(root, 'supabase', 'api_schema.sql'), 'utf8').replace(/\bunderworld\b/g, schema)
const client = new pg.Client({ connectionString: url, ssl: { rejectUnauthorized: false } })
try {
  await client.connect()
  await client.query(sql)
  const result = await client.query(
    'select table_name from information_schema.tables where table_schema = $1 order by table_name',
    [schema]
  )
  console.log('schema=' + schema + ' tables=' + result.rows.map((row) => row.table_name).join(','))
} catch (error) {
  console.error('migration failed:', error.message)
  process.exitCode = 1
} finally {
  await client.end().catch(() => {})
}
