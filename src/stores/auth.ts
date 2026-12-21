import { computed, ref } from 'vue'
import { defineStore } from 'pinia'

import { login as loginApi } from '@/api/auth'
import { verifyGuardianPin } from '@/api/profile'
import type { LoginRequest } from '@/types/auth'
import { tokenStorage } from '@/utils/token'

import { useGameStore } from './game'
import { useGuardianStore } from './guardian'
import { useProfileStore } from './profile'

/** 체험 모드 버튼을 보여 줄지: 개발 서버, 또는 VITE_USE_MOCK=true 로 빌드했을 때 */
export const DEMO_AVAILABLE = import.meta.env.DEV || import.meta.env.VITE_USE_MOCK === 'true'

/**
 * 인증 상태
 * - 로그인: MEMBER 토큰 (localStorage 유지)
 * - 보호자 PIN 확인: GUARDIAN 토큰 (메모리만, 보호자 화면을 벗어나면 폐기)
 * - 로그아웃: 서버 API 없음, 토큰과 프로필 선택 상태를 모두 지운다 (F1309-6)
 * - 체험 모드: 로그인 없이 들어와 모든 API 를 예시 데이터로 받는다 (src/api/demo)
 */
export const useAuthStore = defineStore('auth', () => {
  const memberToken = ref<string | null>(tokenStorage.getMemberToken())
  const guardianToken = ref<string | null>(tokenStorage.getGuardianToken())

  const isLoggedIn = computed(() => memberToken.value !== null)
  const isGuardian = computed(() => guardianToken.value !== null)
  const isDemo = ref(tokenStorage.isDemo())

  function resetSessionStores() {
    useProfileStore().reset()
    useGuardianStore().reset()
    useGameStore().reset()
  }

  async function login(body: LoginRequest) {
    const { accessToken } = await loginApi(body)
    resetSessionStores()
    tokenStorage.clearAll()
    tokenStorage.setMemberToken(accessToken)
    memberToken.value = accessToken
    guardianToken.value = null
    isDemo.value = false
  }

  /** 체험 모드로 로그인한 상태를 만든다. 이후 요청은 서버로 가지 않는다 */
  function startDemo() {
    if (!DEMO_AVAILABLE) {
      return
    }
    resetSessionStores()
    tokenStorage.setDemo()
    tokenStorage.setMemberToken('demo-member')
    memberToken.value = 'demo-member'
    guardianToken.value = null
    isDemo.value = true
  }

  /** PIN 이 맞으면 GUARDIAN 토큰을 받는다. 실패 시 ApiError(PIN_MISMATCH | PIN_LOCKED)를 그대로 던진다 */
  async function enterGuardian(pin: string) {
    const { accessToken } = await verifyGuardianPin({ pin })
    tokenStorage.setGuardianToken(accessToken)
    guardianToken.value = accessToken
  }

  function leaveGuardian() {
    tokenStorage.clearGuardianToken()
    guardianToken.value = null
  }

  function logout() {
    tokenStorage.clearAll()
    memberToken.value = null
    guardianToken.value = null
    isDemo.value = false
    resetSessionStores()
  }

  return {
    isLoggedIn,
    isGuardian,
    isDemo,
    login,
    startDemo,
    enterGuardian,
    leaveGuardian,
    logout,
  }
})
