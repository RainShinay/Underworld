import { readFileSync, writeFileSync, copyFileSync, existsSync } from 'fs'
import { BrowserWindow } from 'electron'
import { systemHostsPath, hostsBackupPath } from '../utils/dirs'

const MARKER_BEGIN = '# Underworld BEGIN'
const MARKER_END = '# Underworld END'

function broadcast(channel: string, ...args: unknown[]): void {
  for (const w of BrowserWindow.getAllWindows()) {
    if (!w.isDestroyed()) w.webContents.send(channel, ...args)
  }
}

function log(type: ControllerLog['type'], payload: string): void {
  broadcast('log', {
    time: Date.now(),
    type,
    source: 'hosts',
    payload
  } satisfies ControllerLog)
}

export interface HostsStatus {
  active: boolean
  entries: string[]
  backupExists: boolean
}

export function getHostsStatus(): HostsStatus {
  try {
    const content = readFileSync(systemHostsPath(), 'utf-8')
    const beginIdx = content.indexOf(MARKER_BEGIN)
    const endIdx = content.indexOf(MARKER_END)
    if (beginIdx === -1 || endIdx === -1) {
      return { active: false, entries: [], backupExists: existsSync(hostsBackupPath()) }
    }
    const block = content.slice(beginIdx + MARKER_BEGIN.length, endIdx).trim()
    const entries = block.split('\n').filter((l) => l.trim() && !l.startsWith('#'))
    return { active: entries.length > 0, entries, backupExists: existsSync(hostsBackupPath()) }
  } catch {
    return { active: false, entries: [], backupExists: false }
  }
}

export async function applyHostsEntries(entries: string[]): Promise<void> {
  const hostsPath = systemHostsPath()
  const content = readFileSync(hostsPath, 'utf-8')

  // Backup original hosts file
  if (!existsSync(hostsBackupPath())) {
    copyFileSync(hostsPath, hostsBackupPath())
    log('info', 'hosts file backed up')
  }

  // Remove existing Underworld block
  let cleaned = content
  const beginIdx = cleaned.indexOf(MARKER_BEGIN)
  const endIdx = cleaned.indexOf(MARKER_END)
  if (beginIdx !== -1 && endIdx !== -1) {
    cleaned = cleaned.slice(0, beginIdx) + cleaned.slice(endIdx + MARKER_END.length)
  }

  // Build new block
  const block = [MARKER_BEGIN, ...entries, MARKER_END].join('\n')

  // Append new block
  const newContent = cleaned.trimEnd() + '\n\n' + block + '\n'
  writeFileSync(hostsPath, newContent, 'utf-8')
  log('info', `hosts updated: ${entries.length} entries applied`)
}

export async function removeHostsEntries(): Promise<void> {
  const hostsPath = systemHostsPath()
  const content = readFileSync(hostsPath, 'utf-8')

  const beginIdx = content.indexOf(MARKER_BEGIN)
  const endIdx = content.indexOf(MARKER_END)
  if (beginIdx === -1 || endIdx === -1) {
    log('info', 'no Underworld block found in hosts')
    return
  }

  const cleaned = content.slice(0, beginIdx) + content.slice(endIdx + MARKER_END.length)
  writeFileSync(hostsPath, cleaned, 'utf-8')
  log('info', 'Underworld block removed from hosts')
}

export async function restoreHostsBackup(): Promise<void> {
  const backup = hostsBackupPath()
  if (!existsSync(backup)) {
    throw new Error('No hosts backup found')
  }
  copyFileSync(backup, systemHostsPath())
  log('info', 'hosts restored from backup')
}

/**
 * Generate hosts entries for a domain by resolving it to an IP.
 * In production this would use DoH or crt.sh enumeration.
 * For now, we create entries pointing to 127.0.0.1 (blocking)
 * or a user-specified IP.
 */
export function generateHostsEntries(
  domains: string[],
  targetIp: string = '127.0.0.1'
): string[] {
  const entries: string[] = []
  for (const domain of domains) {
    const trimmed = domain.trim().toLowerCase()
    if (!trimmed) continue
    entries.push(`${targetIp} ${trimmed}`)
    // Also add www variant
    if (!trimmed.startsWith('www.')) {
      entries.push(`${targetIp} www.${trimmed}`)
    }
  }
  return entries
}