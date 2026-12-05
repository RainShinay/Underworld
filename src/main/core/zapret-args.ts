import { existsSync, readFileSync } from 'fs'
import path from 'path'

/**
 * Разбор .bat-стратегий zapret.
 *
 * В Flowseal 2.0 бинарь переименован в winws2.exe, а аргументы собираются
 * из переменных `%BIN%`, `%LISTS%`, `%LUA%`, `%GameFilterTCP%` и т.п.
 * Старый разбор по regex оставлял `%...%` как есть, и процесс падал.
 */

export function winwsBinary(bundle: string): string {
  const dir = path.join(bundle, 'bin')
  for (const name of ['winws.exe', 'winws2.exe']) {
    const candidate = path.join(dir, name)
    if (existsSync(candidate)) return candidate
  }
  return path.join(dir, 'winws.exe')
}

function splitArgs(line: string): string[] {
  const out: string[] = []
  let current = ''
  let quoted = false
  let started = false
  for (const ch of line) {
    if (ch === '"') {
      quoted = !quoted
      started = true
      continue
    }
    if (!quoted && /\s/.test(ch)) {
      if (started || current) {
        out.push(current)
        current = ''
        started = false
      }
      continue
    }
    current += ch
    started = true
  }
  if (started || current) out.push(current)
  return out
}

export function parseStrategyArgs(batPath: string, bundle: string, gameFilter: boolean): string[] {
  let raw: string
  try {
    raw = readFileSync(batPath, 'utf-8')
  } catch {
    return []
  }

  // Склеиваем переносы строк Windows batch (`^` в конце строки).
  // В релизах 2.0 после `^` бывает пустая строка — она тоже относится к команде.
  raw = raw.replace(/\^[ \t]*\r?\n(?:[ \t]*\r?\n)*/g, ' ')
  const sep = path.sep
  raw = raw.replace(/%~dp0/gi, bundle + sep)

  const binDir = path.join(bundle, 'bin') + sep
  const listsDir = path.join(bundle, 'lists') + sep
  const luaDir = path.join(bundle, 'lua') + sep
  const gamePorts = gameFilter ? '1024-65535' : '0'

  const vars = new Map<string, string>()
  const expand = (input: string): string => {
    let out = input
    for (let pass = 0; pass < 6; pass += 1) {
      const next = out.replace(/%([A-Za-z_][A-Za-z0-9_]*)%/g, (whole, name: string) => {
        return vars.get(name.toLowerCase()) ?? whole
      })
      if (next === out) break
      out = next
    }
    return out
  }

  vars.set('bin', binDir)
  vars.set('lists', listsDir)
  vars.set('lua', luaDir)
  vars.set('gamefilter', gamePorts)
  vars.set('gamefiltertcp', gamePorts)
  vars.set('gamefilterudp', gamePorts)
  // YouTube WS в 2.0 включается через service.bat; по умолчанию не трогаем.
  vars.set('youtubewsoptions', '')
  vars.set('youtubewsprofile', '')

  const lines = raw.split(/\r?\n/)
  for (const line of lines) {
    const m = line.match(/^\s*set\s+"([^=]+)=(.*)"\s*$/i)
    if (!m) continue
    vars.set(m[1].trim().toLowerCase(), expand(m[2]))
  }

  for (const line of lines) {
    const m = line.match(/winws2?\.exe["']?\s+(.+)$/i)
    if (!m) continue
    const expanded = expand(m[1])
    const args = splitArgs(expanded).filter((arg) => arg && arg !== '^' && !arg.includes('%'))
    if (args.length > 0) return args
  }
  return []
}
