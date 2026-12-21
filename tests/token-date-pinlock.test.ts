import assert from 'node:assert/strict'
import { test } from 'node:test'

import { localYesterdayIso } from '../src/utils/date.ts'
import { pinLockRemainingMs } from '../src/utils/pinLock.ts'
import { isTokenExpired } from '../src/utils/token.ts'

function fakeJwt(expSeconds: number): string {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256' })).toString('base64url')
  const payload = Buffer.from(JSON.stringify({ exp: expSeconds })).toString('base64url')
  return `${header}.${payload}.sig`
}

test('isTokenExpired detects expired, active, and malformed JWTs', () => {
  const now = 1_700_000_000_000
  assert.equal(isTokenExpired(fakeJwt(Math.floor(now / 1000) - 10), now), true)
  assert.equal(isTokenExpired(fakeJwt(Math.floor(now / 1000) + 60), now), false)
  assert.equal(isTokenExpired('not-a-jwt', now), true)
})

test('localYesterdayIso uses local calendar date instead of UTC', () => {
  // Construct a local date explicitly so the test passes in every timezone
  const localMorning = new Date(2026, 11, 21, 0, 30, 0)
  assert.equal(localYesterdayIso(localMorning), '2026-12-20')

  const firstOfMonth = new Date(2026, 0, 1, 23, 59, 0)
  assert.equal(localYesterdayIso(firstOfMonth), '2025-12-31')
})

test('pinLockRemainingMs returns remaining ms until unlock and 0 once elapsed', () => {
  const now = 1_700_000_000_000
  assert.equal(pinLockRemainingMs(new Date(now + 45_000), now), 45_000)
  assert.equal(pinLockRemainingMs(new Date(now - 1_000), now), 0)
  assert.equal(pinLockRemainingMs('invalid-date', now), 0)
  assert.equal(pinLockRemainingMs(null, now), 0)
})
