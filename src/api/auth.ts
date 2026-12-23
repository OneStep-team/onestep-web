import type { LoginRequest, SignupRequest, SignupResponse, TokenResponse } from '@/types/auth'

import { request } from './http'

/** 회원가입 (보호자 + 아동 프로필) — 201, 400 INVALID_INPUT / 409 DUPLICATE_EMAIL */
export function signup(body: SignupRequest) {
  return request<SignupResponse>({ method: 'POST', url: '/members', data: body })
}

/** 로그인 — MEMBER 토큰 발급, 401 LOGIN_FAILED / 423 LOGIN_LOCKED */
export function login(body: LoginRequest) {
  return request<TokenResponse>({ method: 'POST', url: '/auth/login', data: body })
}

// 로그아웃은 서버 API 없음 (프론트가 토큰 삭제)
// 소셜 로그인(/oauth2/authorization/{provider})은 F1340 보류로 제외
