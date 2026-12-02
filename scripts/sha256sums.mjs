import { createHash } from 'node:crypto'
import { readFile, readdir, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'

const dir = resolve(process.argv[2] || 'dist')
const names = (await readdir(dir))
  .filter((name) => /\.(exe|7z)$/i.test(name))
  .sort((a, b) => a.localeCompare(b))

if (names.length === 0) {
  console.error(`No .exe or .7z artifacts in ${dir}`)
  process.exit(1)
}

const lines = []
for (const name of names) {
  const data = await readFile(join(dir, name))
  const hash = createHash('sha256').update(data).digest('hex')
  lines.push(`${hash}  ${name}`)
  console.log(`${hash}  ${name}`)
}

const out = join(dir, 'SHA256SUMS.txt')
await writeFile(out, lines.join('\n') + '\n', 'utf8')
console.log(`Wrote ${out}`)
