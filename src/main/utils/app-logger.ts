import { BrowserWindow } from 'electron'
import { appendFileSync, existsSync, mkdirSync } from 'fs'
import { logDir, logPath } from './dirs'

function broadcast(channel: string, ...args: unknown[]): void {
  for (const w of BrowserWindow.getAllWindows()) {
    if (!w.isDestroyed()) w.webContents.send(channel, ...args)
  }
}

function formatTimestamp(ts: number): string {
  const d = new Date(ts)
  return d.toISOString()
}

function writeToFile(type: string, payload: string): void {
  try {
    const dir = logDir()
    if (!existsSync(dir)) {
      mkdirSync(dir, { recursive: true })
    }
    const line = `[${formatTimestamp(Date.now())}] [${type}] ${payload}\n`
    appendFileSync(logPath(), line, 'utf-8')
  } catch {
    // Ignore file write errors
  }
}

export function appLog(type: ControllerLog['type'], payload: string): void {
  broadcast('log', {
    time: Date.now(),
    type,
    source: 'app',
    payload
  } satisfies ControllerLog)
  writeToFile(type, payload)
  const tag = type === 'error' ? '[app:error]' : type === 'warn' ? '[app:warn]' : '[app]'
  console.log(`${tag} ${payload}`)
}