import { createPublicKey, verify } from 'crypto'
import { getAppConfig, patchAppConfig } from '../config'

/**
 * Offline-лицензии Underworld Pro.
 *
 * Ключ подписан Ed25519 приватным ключом, который хранится только у владельца
 * проекта (вне репозитория). В приложении лежит лишь публичная часть, поэтому
 * подделать план или срок нельзя даже правкой config.yaml.
 *
 * Формат: UW1.<base64url(payload)>.<base64url(signature)>
 */

const PUBLIC_KEY = createPublicKey({
  key: {
    kty: 'OKP',
    crv: 'Ed25519',
    x: '2GD5NGxvVbfdP-lqIDwNkuWkMEjiavgRd5m7oHRuUbo'
  },
  format: 'jwk'
})

interface LicensePayload {
  v: number
  plan: 'pro'
  email: string
  issuedAt: number
  expiresAt: number
  features?: string[]
}

export type LicenseError = 'missing' | 'invalid' | 'expired' | 'unsupported'

function decodePart(part: string): Buffer | null {
  if (!/^[A-Za-z0-9_-]+$/.test(part)) return null
  try {
    return Buffer.from(part, 'base64url')
  } catch {
    return null
  }
}

function parsePayload(value: unknown): LicensePayload | null {
  if (!value || typeof value !== 'object') return null
  const p = value as Record<string, unknown>
  if (p.v !== 1 || p.plan !== 'pro') return null
  if (typeof p.email !== 'string' || !p.email.includes('@')) return null
  if (typeof p.expiresAt !== 'number' || !Number.isFinite(p.expiresAt)) return null
  if (p.issuedAt !== undefined && typeof p.issuedAt !== 'number') return null
  if (p.features !== undefined && (!Array.isArray(p.features) || p.features.some((f) => typeof f !== 'string'))) {
    return null
  }
  return {
    v: 1,
    plan: 'pro',
    email: p.email,
    issuedAt: typeof p.issuedAt === 'number' ? p.issuedAt : 0,
    expiresAt: p.expiresAt,
    features: Array.isArray(p.features) ? (p.features as string[]) : []
  }
}

export function verifyLicense(raw: string): { ok: true; payload: LicensePayload } | { ok: false; error: LicenseError } {
  const key = raw.trim()
  if (!key) return { ok: false, error: 'missing' }
  // Ключ — короткий подписанный JSON; всё длиннее заведомо мусор.
  if (key.length > 4096) return { ok: false, error: 'invalid' }
  const parts = key.split('.')
  if (parts.length !== 3 || parts[0] !== 'UW1') return { ok: false, error: 'unsupported' }

  const body = decodePart(parts[1])
  const signature = decodePart(parts[2])
  if (!body || !signature || signature.length !== 64) return { ok: false, error: 'invalid' }

  let payload: LicensePayload | null = null
  try {
    payload = parsePayload(JSON.parse(body.toString('utf8')))
  } catch {
    return { ok: false, error: 'invalid' }
  }
  if (!payload) return { ok: false, error: 'invalid' }

  let valid = false
  try {
    valid = verify(null, body, PUBLIC_KEY, signature)
  } catch {
    valid = false
  }
  if (!valid) return { ok: false, error: 'invalid' }
  if (payload.expiresAt <= Date.now()) return { ok: false, error: 'expired' }
  return { ok: true, payload }
}

export async function getLicenseStatus(): Promise<LicenseStatus> {
  const cfg = await getAppConfig()
  const key = cfg.license?.key?.trim() ?? ''
  if (!key) return { active: false, plan: 'free', features: [] }

  const result = verifyLicense(key)
  if (!result.ok) {
    return {
      active: false,
      plan: 'free',
      features: [],
      validUntil: cfg.license?.validUntil,
      error: result.error
    }
  }
  return {
    active: true,
    plan: 'pro',
    email: result.payload.email,
    validUntil: result.payload.expiresAt,
    features: result.payload.features ?? []
  }
}

export async function activateLicense(raw: string): Promise<LicenseStatus> {
  const result = verifyLicense(raw)
  if (!result.ok) throw new Error('LICENSE_' + result.error.toUpperCase())
  await patchAppConfig({
    license: {
      key: raw.trim(),
      plan: 'pro',
      email: result.payload.email,
      validUntil: result.payload.expiresAt,
      features: result.payload.features ?? [],
      activatedAt: Date.now()
    }
  })
  return getLicenseStatus()
}

export async function deactivateLicense(): Promise<LicenseStatus> {
  await patchAppConfig({
    license: {
      key: '',
      plan: 'free',
      email: undefined,
      validUntil: undefined,
      features: [],
      activatedAt: undefined
    }
  })
  return getLicenseStatus()
}

/** Проверка права на Pro-функцию в main: UI-гейт можно обойти, этот — нет. */
export async function requirePro(feature: string): Promise<void> {
  const status = await getLicenseStatus()
  if (!status.active) throw new Error('PRO_REQUIRED')
  if (status.features.length > 0 && !status.features.includes(feature)) {
    throw new Error('PRO_FEATURE_REQUIRED')
  }
}
