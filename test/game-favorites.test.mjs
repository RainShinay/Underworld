import assert from 'node:assert/strict'
import test from 'node:test'
import {
  GAME_FAVORITES_KEY,
  MAX_GAME_FAVORITES,
  normalizeFavorites,
  parseFavorites,
  readFavorites,
  toggleFavoriteId,
  writeFavorites
} from '../src/renderer/src/components/game-favorites.ts'

function memory(initial = null, options = {}) {
  let value = initial
  return {
    get value() {
      return value
    },
    getItem(key) {
      if (options.throwRead) throw new Error('denied')
      assert.equal(key, GAME_FAVORITES_KEY)
      return value
    },
    setItem(key, next) {
      if (options.throwWrite) throw new Error('denied')
      assert.equal(key, GAME_FAVORITES_KEY)
      value = next
    }
  }
}

test('empty, malformed and non-array storage values become an empty list', () => {
  for (const raw of [null, '', '   ', '{', 'null', '{}', '42', '"dota2"', '[1,2]']) {
    assert.deepEqual(parseFavorites(raw), [])
  }
})

test('favorites keep valid ids in order, drop duplicates and cap the list', () => {
  assert.deepEqual(parseFavorites(JSON.stringify(['dota2', 'cs2', 'dota2', '../x', 'a b', 7, '', 'cs2'])), [
    'dota2',
    'cs2'
  ])
  const many = Array.from({ length: MAX_GAME_FAVORITES + 5 }, (_, index) => 'game-' + index)
  assert.equal(normalizeFavorites(many).length, MAX_GAME_FAVORITES)
  assert.equal(normalizeFavorites([...many, 'dota2', 'dota2'])[MAX_GAME_FAVORITES - 1], 'game-' + (MAX_GAME_FAVORITES - 1))
})

test('toggle adds to the front, removes and rejects invalid catalog ids', () => {
  assert.deepEqual(toggleFavoriteId(['cs2'], 'dota2'), ['dota2', 'cs2'])
  assert.deepEqual(toggleFavoriteId(['dota2', 'cs2'], 'cs2'), ['dota2'])
  assert.deepEqual(toggleFavoriteId([], 'https://evil.example'), [])
  assert.deepEqual(toggleFavoriteId(['dota2'], 'a b'), ['dota2'])
  assert.deepEqual(toggleFavoriteId(['dota2', 'dota2'], 'cs2'), ['cs2', 'dota2'])
})

test('toggle never grows past the limit and removes the oldest favorite', () => {
  const full = Array.from({ length: MAX_GAME_FAVORITES }, (_, index) => 'game-' + index)
  const next = toggleFavoriteId(full, 'new-game')
  assert.equal(next.length, MAX_GAME_FAVORITES)
  assert.equal(next[0], 'new-game')
  assert.equal(next.includes('game-' + (MAX_GAME_FAVORITES - 1)), false)
})

test('readFavorites survives missing or denied storage without throwing', () => {
  assert.deepEqual(readFavorites(memory(null)), [])
  assert.deepEqual(readFavorites(memory(JSON.stringify(['dota2']))), ['dota2'])
  assert.deepEqual(readFavorites(memory(JSON.stringify(['dota2']), { throwRead: true })), [])
})

test('writeFavorites normalizes before saving and reports denied storage', () => {
  const ok = memory()
  assert.equal(writeFavorites(ok, ['dota2', 'dota2', '../bad']), true)
  assert.deepEqual(JSON.parse(ok.value), ['dota2'])
  assert.equal(writeFavorites(memory(null, { throwWrite: true }), ['dota2']), false)
})
