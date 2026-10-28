/**
 * Service Healthcheck — verifies reachability of key domains for each service profile.
 * Uses HTTPS requests (axios) with timeout measurement.
 */

import axios from 'axios'
import { appLog } from '../utils/app-logger'
import { SERVICE_PROFILES } from './service-profiles'

const REQUEST_TIMEOUT = 8000
const SLOW_THRESHOLD = 3000

export async function checkServiceHealth(profileIds?: ServiceProfileId[]): Promise<ServiceHealthResult[]> {
  const profiles = profileIds
    ? SERVICE_PROFILES.filter((p) => profileIds.includes(p.id))
    : SERVICE_PROFILES

  const results = await Promise.all(
    profiles.map(async (profile): Promise<ServiceHealthResult> => {
      const primaryDomain = profile.domains[0]
      if (!primaryDomain) {
        return { profileId: profile.id, status: 'unknown', latencyMs: null, checkedAt: Date.now() }
      }
      const start = Date.now()
      try {
        await axios.get(`https://${primaryDomain}`, {
          timeout: REQUEST_TIMEOUT,
          validateStatus: () => true,
          headers: { 'User-Agent': 'Underworld-Healthcheck/1.0' }
        })
        const latency = Date.now() - start
        const status: ServiceHealthResult['status'] = latency > SLOW_THRESHOLD ? 'slow' : 'ok'
        return { profileId: profile.id, status, latencyMs: latency, checkedAt: Date.now() }
      } catch {
        const latency = Date.now() - start
        appLog('warn', `[healthcheck] ${profile.id} (${primaryDomain}) unreachable after ${latency}ms`)
        return { profileId: profile.id, status: 'fail', latencyMs: null, checkedAt: Date.now() }
      }
    })
  )
  return results
}