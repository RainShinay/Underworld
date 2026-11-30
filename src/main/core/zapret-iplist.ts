import { existsSync, readFileSync, writeFileSync, copyFileSync, mkdirSync } from 'node:fs'
import path from 'node:path'
import { zapretBundleDir } from '../utils/dirs'
import { mt } from '../utils/i18n'

const IPV4_CIDR = /^(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(?:\/(?:[0-9]|[12]\d|3[0-2]))?$/
const IPV6_CIDR = /^(?:[A-Fa-f0-9:]+:+)+[A-Fa-f0-9]*(?:\/(?:1[0-1]\d|12[0-8]|\d{1,2}))?$/
const HOSTNAME = /^\*?\.?(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)(?:\.(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?))+$/i

export const CURATED_IP_SETS: CuratedIpSet[] = [
  {
    id: 'discord',
    name: 'Discord',
    description: 'IP-диапазоны серверов Discord и CDN',
    cidrs: [
      '162.159.128.0/19', '162.159.192.0/18', '104.16.0.0/12',
      '172.64.0.0/13', '131.153.0.0/16', '35.190.0.0/16', '34.120.0.0/14'
    ]
  },
  {
    id: 'youtube',
    name: 'YouTube / Google Video',
    description: 'Диапазоны Google для видео-стриминга',
    cidrs: [
      '142.250.0.0/15', '172.217.0.0/16', '173.194.0.0/16',
      '216.58.192.0/19', '74.125.0.0/16', '108.177.0.0/17',
      '209.85.128.0/17', '64.233.160.0/19', '66.102.0.0/20'
    ]
  },
  {
    id: 'spotify',
    name: 'Spotify',
    description: 'Серверы стриминга Spotify',
    cidrs: [
      '35.186.224.0/19', '34.117.0.0/16', '35.199.144.0/20',
      '35.186.192.0/18', '104.199.240.0/20', '104.154.128.0/17',
      '35.227.192.0/18'
    ]
  },
  {
    id: 'instagram',
    name: 'Instagram / Meta',
    description: 'Серверы Meta (Instagram, Facebook)',
    cidrs: [
      '31.13.24.0/21', '31.13.64.0/18', '157.240.0.0/17',
      '179.60.192.0/22', '185.60.216.0/22', '66.220.144.0/20',
      '69.63.176.0/20', '74.119.76.0/22', '173.252.64.0/18'
    ]
  },
  {
    id: 'twitter',
    name: 'X / Twitter',
    description: 'Серверы Twitter / X',
    cidrs: [
      '104.244.40.0/21', '199.59.148.0/22', '199.96.56.0/21',
      '202.160.128.0/22', '209.237.192.0/19', '69.195.160.0/19'
    ]
  },
  {
    id: 'twitch',
    name: 'Twitch',
    description: 'Серверы стриминга Twitch',
    cidrs: [
      '151.101.0.0/16', '146.75.0.0/17', '199.232.0.0/16',
      '23.160.0.0/24', '52.223.192.0/20', '52.223.208.0/20',
      '13.248.128.0/17', '76.223.0.0/17'
    ]
  },
  {
    id: 'netflix',
    name: 'Netflix',
    description: 'Серверы стриминга Netflix',
    cidrs: [
      '54.74.0.0/15', '54.76.0.0/15', '54.213.0.0/16',
      '34.208.0.0/12', '52.88.0.0/15', '44.224.0.0/16',
      '35.160.0.0/13', '52.24.0.0/14', '52.32.0.0/14'
    ]
  },
  {
    id: 'tiktok',
    name: 'TikTok',
    description: 'Серверы TikTok',
    cidrs: [
      '34.96.128.0/17', '34.102.128.0/17', '35.241.0.0/16',
      '34.98.64.0/18', '34.107.0.0/16', '34.111.0.0/16',
      '34.120.0.0/16', '34.149.0.0/16'
    ]
  },
  {
    id: 'telegram',
    name: 'Telegram',
    description: 'Серверы Telegram',
    cidrs: [
      '91.108.4.0/22', '91.108.8.0/22', '91.108.12.0/22',
      '91.108.16.0/22', '91.108.20.0/22', '91.108.56.0/22',
      '95.161.64.0/20', '149.154.160.0/20', '185.76.151.0/24'
    ]
  },
  {
    id: 'steam',
    name: 'Steam',
    description: 'Серверы Steam и игровые CDN',
    cidrs: [
      '96.68.0.0/14', '23.48.0.0/14', '23.192.0.0/11',
      '23.32.0.0/11', '104.64.0.0/10', '184.24.0.0/13',
      '2.16.0.0/13', '92.122.0.0/15', '95.100.0.0/15'
    ]
  },
  {
    id: 'cloudflare',
    name: 'Cloudflare',
    description: 'CDN Cloudflare (используется многими сервисами)',
    cidrs: [
      '104.16.0.0/12', '172.64.0.0/13', '131.0.72.0/22',
      '190.93.240.0/20', '188.114.96.0/20', '197.234.240.0/22',
      '198.41.128.0/17', '141.101.64.0/18'
    ]
  }
]

function listFile(): string {
  return path.join(zapretBundleDir(), 'list-general.txt')
}

function backupFile(): string {
  return path.join(zapretBundleDir(), 'list-general.txt.backup')
}

function ensureDirOrThrow(): void {
  const dir = zapretBundleDir()
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
}

function isValidEntry(line: string): boolean {
  const trimmed = line.trim()
  if (!trimmed || trimmed.startsWith('#')) return true
  return IPV4_CIDR.test(trimmed) || IPV6_CIDR.test(trimmed) || HOSTNAME.test(trimmed)
}

export function getCuratedIpSets(): CuratedIpSet[] {
  return CURATED_IP_SETS
}

export function getIpListSnapshot(): IpListSnapshot {
  const file = listFile()
  if (!existsSync(file)) {
    return { total: 0, preview: [], hasBackup: existsSync(backupFile()), filePath: file }
  }
  const lines = readFileSync(file, 'utf-8')
    .split(/\r?\n/)
    .filter((l) => l.trim() && !l.startsWith('#'))
  return {
    total: lines.length,
    preview: lines.slice(0, 20),
    hasBackup: existsSync(backupFile()),
    filePath: file
  }
}

function ensureBackup(): void {
  const file = listFile()
  if (existsSync(file)) {
    copyFileSync(file, backupFile())
  }
}

export function applyIpListPatch(patch: IpListPatch): IpListSnapshot {
  ensureDirOrThrow()
  ensureBackup()

  const entries: Set<string> = new Set()

  // Load existing entries unless replace mode
  if (!patch.replace && existsSync(listFile())) {
    const existing = readFileSync(listFile(), 'utf-8').split(/\r?\n/)
    for (const line of existing) {
      const t = line.trim()
      if (t && !t.startsWith('#')) entries.add(t)
    }
  }

  // Add curated sets
  if (patch.setIds && patch.setIds.length > 0) {
    for (const id of patch.setIds) {
      const set = CURATED_IP_SETS.find((s) => s.id === id)
      if (set) {
        for (const cidr of set.cidrs) entries.add(cidr)
      }
    }
  }

  // Add custom entries
  if (patch.customCidrs && patch.customCidrs.length > 0) {
    for (const entry of patch.customCidrs) {
      const t = entry.trim()
      if (t && isValidEntry(t)) entries.add(t)
    }
  }

  const content = Array.from(entries).join('\n') + '\n'
  writeFileSync(listFile(), content, 'utf-8')
  return getIpListSnapshot()
}

export function clearIpList(): IpListSnapshot {
  ensureDirOrThrow()
  ensureBackup()
  writeFileSync(listFile(), '', 'utf-8')
  return getIpListSnapshot()
}

export function restoreIpListBackup(): IpListSnapshot {
  ensureDirOrThrow()
  const src = backupFile()
  if (!existsSync(src)) {
    throw new Error(mt('iplist.backupMissing'))
  }
  copyFileSync(src, listFile())
  return getIpListSnapshot()
}
