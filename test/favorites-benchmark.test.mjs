import test from 'node:test'
import assert from 'node:assert/strict'
import { runFavoritesBenchmark } from '../src/shared/favorites-benchmark.ts'

const gateFromMessage = (error) => {
  const message = error instanceof Error ? error.message : String(error)
  if (message === 'PRO_REQUIRED') return 'pro'
  if (message === 'AUTH_REQUIRED') return 'login'
  return ''
}

test('closed node does not stop local measurements', async () => {
  const games = [{ id: 'cs2' }, { id: 'dota2' }, { id: 'lol' }]
  let nodeCalls = 0
  const seen = []
  const result = await runFavoritesBenchmark(games, {
    measureLocal: async (game) => ({ host: game.id + '.example', latencyMs: 20 }),
    measureNode: async () => {
      nodeCalls += 1
      throw new Error('PRO_REQUIRED')
    },
    gateCode: gateFromMessage,
    onRow: (rows) => seen.push(rows.length)
  })

  assert.equal(result.gate, 'pro')
  assert.equal(nodeCalls, 1, 'узел спрашивается один раз, потом выключается')
  assert.equal(result.rows.length, 3)
  assert.ok(result.rows.every((row) => row.local?.latencyMs === 20))
  assert.ok(result.rows.every((row) => row.result === undefined))
  assert.deepEqual(seen, [1, 2, 3], 'список наполняется по ходу прогона')
})

test('anonymous run reports login gate but keeps local rows', async () => {
  const result = await runFavoritesBenchmark([{ id: 'valorant' }, { id: 'apex' }], {
    measureLocal: async () => ({ latencyMs: 11 }),
    measureNode: async () => { throw new Error('AUTH_REQUIRED') },
    gateCode: gateFromMessage
  })
  assert.equal(result.gate, 'login')
  assert.equal(result.rows.length, 2)
  assert.ok(result.rows.every((row) => row.local?.latencyMs === 11))
})

test('ordinary node errors stay in the row and do not gate', async () => {
  const result = await runFavoritesBenchmark([{ id: 'cs2' }, { id: 'lol' }], {
    measureLocal: async () => ({ latencyMs: 30 }),
    measureNode: async (game) => {
      if (game.id === 'cs2') throw new Error('TIMEOUT')
      return { latencyMs: 44 }
    },
    gateCode: gateFromMessage
  })
  assert.equal(result.gate, '')
  assert.equal(result.rows[0].error, 'TIMEOUT')
  assert.equal(result.rows[0].result, undefined)
  assert.equal(result.rows[1].result?.latencyMs, 44)
})

test('local failure leaves the node result intact', async () => {
  const result = await runFavoritesBenchmark([{ id: 'minecraft' }], {
    measureLocal: async () => { throw new Error('no probe') },
    measureNode: async () => ({ latencyMs: 60 }),
    gateCode: gateFromMessage
  })
  assert.equal(result.rows[0].local, undefined)
  assert.equal(result.rows[0].result?.latencyMs, 60)
})
