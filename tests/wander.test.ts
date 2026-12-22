import assert from 'node:assert/strict'
import { test } from 'node:test'

import { Collision } from '../src/game/village/Collision.ts'
import { unit } from '../src/game/village/Terrain.ts'
import { createWanderer } from '../src/game/village/Wander.ts'

const HOME = [1, 15.5] as const
const FAR = { x: -20, z: -20 }

function seeded() {
  let seed = 7
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647
}

test('villager roams near home without entering obstacles', () => {
  const collision = new Collision()
  collision.circle(HOME[0] + 0.9, HOME[1], 0.2)
  const villager = createWanderer(HOME, collision, 1.8, 1.5, seeded())
  let walked = 0
  for (let i = 0; i < 6000; i++) {
    walked += villager.update(0.033, FAR)
    assert.ok(Math.hypot(villager.x - HOME[0], villager.z - HOME[1]) <= 1.8 * unit + 1e-6)
    assert.equal(collision.blocked(villager.x, villager.z, villager), false)
  }
  assert.ok(walked > 10)
})

test('villager stops while the player is close, and blocks the player where it stands now', () => {
  const collision = new Collision()
  const villager = createWanderer(HOME, collision, 1.8, 1.5, seeded())
  while (!villager.walking || Math.hypot(villager.x - HOME[0], villager.z - HOME[1]) < 0.3) {
    villager.update(0.033, FAR)
  }
  const near = { x: villager.x + unit, z: villager.z }
  for (let i = 0; i < 600; i++) assert.equal(villager.update(0.033, near), 0)
  assert.equal(villager.walking, false)

  const player = { ...near }
  collision.move(player, -2 * unit, 0)
  assert.ok(player.x > villager.x)
  assert.equal(collision.blocked(villager.x, villager.z), true)
})
