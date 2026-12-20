import type { TokenResponse } from '@/types/auth'
import type { GuardianPinRequest, ProfilesResponse } from '@/types/profile'

import { request } from './http'

/** 프로필 목록 (MEMBER, GUARDIAN) */
export function getProfiles() {
  return request<ProfilesResponse>({ method: 'GET', url: '/profiles' })
}

/** 보호자 프로필 선택 (PIN 확인) — GUARDIAN 토큰 발급, 401 PIN_MISMATCH / 423 PIN_LOCKED */
export function verifyGuardianPin(body: GuardianPinRequest) {
  return request<TokenResponse>({ method: 'POST', url: '/profiles/guardian', data: body })
}

// 아이 프로필 선택은 서버 API 없음 (프론트가 childId 로 게임 진입)
