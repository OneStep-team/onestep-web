import assert from 'node:assert/strict'
import { test } from 'node:test'

function createStorage(): Storage {
  const map = new Map<string, string>()
  return {
    get length() {
      return map.size
    },
    clear() {
      map.clear()
    },
    getItem(key: string) {
      return map.has(key) ? (map.get(key) ?? null) : null
    },
    key(index: number) {
      return [...map.keys()][index] ?? null
    },
    removeItem(key: string) {
      map.delete(key)
    },
    setItem(key: string, value: string) {
      map.set(key, String(value))
    },
  }
}

test('auth.logout resets profile, guardian, and game stores along with tokens', async () => {
  Object.defineProperty(globalThis, 'localStorage', { value: createStorage(), configurable: true })
  Object.defineProperty(globalThis, 'sessionStorage', { value: createStorage(), configurable: true })

  const { createPinia, setActivePinia } = await import('pinia')
  setActivePinia(createPinia())

  const { useAuthStore } = await import('../src/stores/auth.ts')
  const { useGuardianStore } = await import('../src/stores/guardian.ts')
  const { useGameStore } = await import('../src/stores/game.ts')
  const { useProfileStore } = await import('../src/stores/profile.ts')
  const { tokenStorage } = await import('../src/utils/token.ts')

  const auth = useAuthStore()
  const guardian = useGuardianStore()
  const game = useGameStore()
  const profile = useProfileStore()

  tokenStorage.setMemberToken('demo-member')
  tokenStorage.setGuardianToken('demo-guardian')
  profile.selectChild(42)
  guardian.me = {
    email: 'a@test.com',
    name: '부모A',
    phone: null,
    region: null,
    createdAt: '2026-12-01T00:00:00',
    child: { childId: 42, nickname: '아이A', birthDate: '2019-01-01', age: 7, commLevel: 2, interests: null },
  }
  guardian.uncheckedAlerts = 3
  game.setWeather({ weatherType: 'RAINY', temperature: 12, regionName: '서울', isDefault: false })
  game.keepClosing(1, { status: 'DONE' })

  auth.logout()

  assert.equal(tokenStorage.getMemberToken(), null)
  assert.equal(tokenStorage.getGuardianToken(), null)
  assert.equal(profile.selectedChildId, null)
  assert.equal(sessionStorage.getItem('onestep.selectedChildId'), null)
  assert.equal(guardian.me, null)
  assert.equal(guardian.uncheckedAlerts, 0)
  assert.equal(game.weather, null)
  assert.equal(game.takeStart(1), null)
  assert.equal(game.closingOf(1), null)
})
