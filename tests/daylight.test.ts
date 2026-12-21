import assert from 'node:assert/strict'
import { test } from 'node:test'

import { characterTint, resolveTimeOfDay } from '../src/game/village/Daylight.ts'

function luminance(hex: number) {
  const r = (hex >> 16) & 0xff
  const g = (hex >> 8) & 0xff
  const b = hex & 0xff
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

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

test('characterTint dims sprites and 2D stage filters appropriately across weather and time', () => {
  const sunnyDay = characterTint('SUNNY', 'DAY')
  assert.equal(sunnyDay.spriteColor, 0xffffff)
  assert.equal(sunnyDay.shadowScale, 1)
  assert.equal(sunnyDay.stageFilter, 'none')

  const sunsetSunny = characterTint('SUNNY', 'SUNSET')
  assert.ok(((sunsetSunny.spriteColor >> 16) & 0xff) > (sunsetSunny.spriteColor & 0xff))
  assert.match(sunsetSunny.stageFilter, /brightness/)

  for (const weather of ['SUNNY', 'CLOUDY', 'RAINY', 'SNOWY'] as const) {
    const day = characterTint(weather, 'DAY')
    const night = characterTint(weather, 'NIGHT')
    assert.ok(luminance(night.spriteColor) < luminance(day.spriteColor))
    assert.ok(night.shadowScale < day.shadowScale)
    assert.match(night.stageFilter, /brightness\(0\.[6-8]/)
  }
})
