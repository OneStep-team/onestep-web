import assert from 'node:assert/strict'
import { test } from 'node:test'

import { resolveTimeOfDay } from '../src/game/village/Daylight.ts'

test('resolveTimeOfDay resolves day, sunset, and night from clock and isDay override', () => {
  assert.equal(resolveTimeOfDay(new Date(2026, 5, 1, 10, 0)), 'DAY')
  assert.equal(resolveTimeOfDay(new Date(2026, 5, 1, 18, 0)), 'SUNSET')
  assert.equal(resolveTimeOfDay(new Date(2026, 5, 1, 22, 0)), 'NIGHT')
  assert.equal(resolveTimeOfDay(new Date(2026, 5, 1, 3, 0)), 'NIGHT')

  // isDay=false forces NIGHT outside sunset transition
  assert.equal(resolveTimeOfDay(new Date(2026, 5, 1, 14, 0), false), 'NIGHT')
  assert.equal(resolveTimeOfDay(new Date(2026, 5, 1, 17, 30), false), 'SUNSET')

  // isDay=true forces DAY outside sunset transition
  assert.equal(resolveTimeOfDay(new Date(2026, 5, 1, 20, 0), true), 'DAY')
  assert.equal(resolveTimeOfDay(new Date(2026, 5, 1, 18, 0), true), 'SUNSET')
})
