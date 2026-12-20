import type { CommLevel, Region } from './member'

/**
 * JWT 권한. 로그인 직후 MEMBER, 보호자 PIN 확인 후 GUARDIAN 토큰을 다시 발급받는다.
 * (ERD members.account_type 과는 다른 값)
 */
export type Role = 'MEMBER' | 'GUARDIAN'

/** POST /api/auth/login 요청 */
export interface LoginRequest {
  email: string
  password: string
}

/** POST /api/auth/login, POST /api/profiles/guardian 응답 */
export interface TokenResponse {
  accessToken: string
  role: Role
}

/** POST /api/members 요청 */
export interface SignupRequest {
  email: string
  /** 영문+숫자 포함 8자 이상 */
  password: string
  name: string
  phone?: string
  region?: Region
  /** 4자리 */
  pin: string
  /** 아동 정보 수집 동의 (필수) */
  agreed: boolean
  child: {
    nickname: string
    birthDate: string
    commLevel: CommLevel
    interests?: string
  }
}

/** POST /api/members 응답 */
export interface SignupResponse {
  memberId: number
}
