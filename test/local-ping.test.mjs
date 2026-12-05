import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:net'
import { compareRouteLatency } from '../src/shared/route-compare.ts'
import { measureTcpOnce, normalizePingTarget, pingHostLocal } from '../src/main/core/local-ping.ts'
import { GAME_PROBE_FALLBACK, gameProbeFallback } from '../src/shared/game-probes.ts'

function listen() {
  return new Promise((resolve) => {
    const server = createServer((socket) => socket.end())
    server.listen(0, '127.0.0.1', () => {
      resolve({ server, port: server.address().port })
    })
  })
}

test('normalizePingTarget accepts public hosts and rejects junk', () => {
  assert.deepEqual(normalizePingTarget('SteamCommunity.com', 443), { host: 'steamcommunity.com', port: 443 })
  assert.deepEqual(normalizePingTarget('127.0.0.1', '25565'), { host: '127.0.0.1', port: 25565 })
  for (const host of ['', 'a b', '../etc', 'host..name', '.hidden', 'x'.repeat(300)]) {
    assert.throws(() => normalizePingTarget(host, 443), /PING_BAD_HOST/)
  }
  for (const port of [0, -1, 65536, 3.5, 'abc']) {
    assert.throws(() => normalizePingTarget('example.com', port), /PING_BAD_PORT/)
  }
})

test('pingHostLocal measures a loopback listener and reports jitter', async () => {
  const { server, port } = await listen()
  try {
    const result = await pingHostLocal('127.0.0.1', port, { samples: 3, timeoutMs: 1500 })
    assert.equal(result.reachable, true)
    assert.equal(result.samples.length, 3)
    assert.equal(typeof result.latencyMs, 'number')
    assert.ok(result.latencyMs >= 1)
    assert.equal(typeof result.jitterMs, 'number')
    assert.equal(result.port, port)
    assert.match(result.measuredAt, /^\d{4}-\d{2}-\d{2}T/)
  } finally {
    await new Promise((resolve) => server.close(resolve))
  }
})

test('pingHostLocal reports a closed port as unreachable, not as zero', async () => {
  const { server, port } = await listen()
  await new Promise((resolve) => server.close(resolve))
  const result = await pingHostLocal('127.0.0.1', port, { samples: 2, timeoutMs: 700 })
  assert.equal(result.reachable, false)
  assert.equal(result.latencyMs, null)
  assert.deepEqual(result.samples, [null, null])
})

test('measureTcpOnce times out instead of hanging', async () => {
  const started = Date.now()
  const sample = await measureTcpOnce('10.255.255.1', 9, 400)
  assert.equal(sample.latencyMs, null)
  assert.ok(sample.error)
  assert.ok(Date.now() - started < 3000)
})

test('compareRouteLatency picks a winner only outside the noise band', () => {
  assert.deepEqual(compareRouteLatency(null, 40), { winner: 'unknown', deltaMs: null })
  assert.deepEqual(compareRouteLatency(50, null), { winner: 'unknown', deltaMs: null })
  assert.deepEqual(compareRouteLatency(50, 51), { winner: 'equal', deltaMs: 1 })
  assert.deepEqual(compareRouteLatency(50, 80), { winner: 'local', deltaMs: 30 })
  assert.deepEqual(compareRouteLatency(80, 50), { winner: 'node', deltaMs: 30 })
  assert.deepEqual(compareRouteLatency(Number.NaN, 10), { winner: 'unknown', deltaMs: null })
})

test('fallback probe map covers the catalog with valid targets', () => {
  const entries = Object.entries(GAME_PROBE_FALLBACK)
  assert.ok(entries.length >= 40)
  for (const [id, probe] of entries) {
    assert.equal(id, id.toLowerCase())
    assert.equal(normalizePingTarget(probe.host, probe.port).host, probe.host)
  }
  assert.deepEqual(gameProbeFallback(' CS2 '), { host: 'steamcommunity.com', port: 443 })
  assert.equal(gameProbeFallback('not-a-game'), null)
})
