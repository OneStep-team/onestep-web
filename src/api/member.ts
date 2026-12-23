import type {
  ChangePasswordRequest,
  ChangePinRequest,
  ChildProfile,
  MemberMe,
  UpdateChildRequest,
  UpdateMemberRequest,
  WithdrawRequest,
} from '@/types/member'

import { request } from './http'

/** 내 정보 조회 (GUARDIAN) */
export function getMe() {
  return request<MemberMe>({ method: 'GET', url: '/members/me' })
}

/** 보호자 정보 수정 (GUARDIAN) */
export function updateMe(body: UpdateMemberRequest) {
  return request<MemberMe>({ method: 'PUT', url: '/members/me', data: body })
}

/** 아동 프로필 수정 (GUARDIAN) — 403 FORBIDDEN */
export function updateChild(childId: number, body: UpdateChildRequest) {
  return request<ChildProfile>({
    method: 'PUT',
    url: `/members/me/children/${childId}`,
    data: body,
  })
}

/** 비밀번호 변경 (GUARDIAN) — 400 PASSWORD_MISMATCH */
export function changePassword(body: ChangePasswordRequest) {
  return request<void>({ method: 'PATCH', url: '/members/me/password', data: body })
}

/** PIN 변경 (GUARDIAN) — 400 PASSWORD_MISMATCH */
export function changePin(body: ChangePinRequest) {
  return request<void>({ method: 'PATCH', url: '/members/me/pin', data: body })
}

/** 회원 탈퇴 (GUARDIAN) — 보호자·아이의 정보와 기록을 모두 지운다, 400 PASSWORD_MISMATCH */
export function withdraw(body: WithdrawRequest) {
  return request<void>({ method: 'DELETE', url: '/members/me', data: body })
}
