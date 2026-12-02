import { createPublicKey, verify, type KeyObject } from 'crypto'

/**
 * Проверка подписанных лицензий без Electron и без файловой системы.
 *
 * UW1 — старые офлайн-ключи. UW2 — ключи реестра: сервер подписывает
 * payload с keyId, приложение проверяет подпись и срок. Приватный ключ
 * есть только у сервера; здесь лежит публичная часть.
 *
 * Формат: UW1.<base64url(payload)>.<base64url(signature)> или UW2.…
 */

const PUBLIC_KEY = createPublicKey({
  key: {
    kty: 'OKP',
    crv: 'Ed25519',
    x: '2GD5NGxvVbfdP-lqIDwNkuWkMEjiavgRd5m7oHRuUbo'
  },
  format: 'jwk'
})

export interface LicensePayload {
  v: 1 | 2
  plan: 'pro'
  keyId?: string
  email?: string
  issuedAt: number
  expiresAt: number
  features?: string[]
}

export type LicenseError =
  | 'missing'
  | 'invalid'
  | 'expired'
  | 'unsupported'
  | 'revoked'
  | 'limit'
  | 'offline'
  | 'cloud'
  | 'rate'
  | 'blocked'
  | 'bad-response'

export type LicenseVerification =
  | { ok: true; payload: LicensePayload }
  | { ok: false; error: LicenseError }

export function onlineError(code: unknown): LicenseError {
  switch (String(code || '')) {
    case 'KEY_REVOKED':
      return 'revoked'
    case 'KEY_EXPIRED':
      return 'expired'
    case 'ACTIVATION_LIMIT':
      return 'limit'
    case 'DEVICE_BLOCKED':
      return 'blocked'
    case 'RATE_LIMITED':
      return 'rate'
    case 'KEY_NOT_FOUND':
    case 'INVALID_KEY':
    case 'INVALID_DEVICE':
      return 'invalid'
    default:
      return 'bad-response'
  }
}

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
  if (p.plan !== 'pro') return null
  if (p.v !== 1 && p.v !== 2) return null
  if (p.v === 1) {
    if (typeof p.email !== 'string' || !p.email.includes('@')) return null
  } else {
    if (typeof p.keyId !== 'string' || p.keyId.length < 8) return null
    if (p.email !== undefined && (typeof p.email !== 'string' || !p.email.includes('@'))) return null
  }
  if (typeof p.expiresAt !== 'number' || !Number.isFinite(p.expiresAt)) return null
  if (p.issuedAt !== undefined && (typeof p.issuedAt !== 'number' || !Number.isFinite(p.issuedAt))) return null
  if (p.features !== undefined && (!Array.isArray(p.features) || p.features.some((f) => typeof f !== 'string'))) {
    return null
  }
  return {
    v: p.v,
    plan: 'pro',
    keyId: typeof p.keyId === 'string' ? p.keyId : undefined,
    email: typeof p.email === 'string' ? p.email : undefined,
    issuedAt: typeof p.issuedAt === 'number' ? p.issuedAt : 0,
    expiresAt: p.expiresAt,
    features: Array.isArray(p.features) ? (p.features as string[]) : []
  }
}

export function verifyLicenseWithKey(raw: string, publicKey: KeyObject): LicenseVerification {
  const key = raw.trim()
  if (!key) return { ok: false, error: 'missing' }
  if (key.length > 4096) return { ok: false, error: 'invalid' }
  const parts = key.split('.')
  if (parts.length !== 3) return { ok: false, error: 'invalid' }
  if (parts[0] !== 'UW1' && parts[0] !== 'UW2') return { ok: false, error: 'unsupported' }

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
  if (parts[0] === 'UW1' && payload.v !== 1) return { ok: false, error: 'invalid' }
  if (parts[0] === 'UW2' && payload.v !== 2) return { ok: false, error: 'invalid' }

  let valid = false
  try {
    valid = verify(null, body, publicKey, signature)
  } catch {
    valid = false
  }
  if (!valid) return { ok: false, error: 'invalid' }
  if (payload.expiresAt <= Date.now()) return { ok: false, error: 'expired' }
  return { ok: true, payload }
}

export function verifyLicense(raw: string): LicenseVerification {
  return verifyLicenseWithKey(raw, PUBLIC_KEY)
}
