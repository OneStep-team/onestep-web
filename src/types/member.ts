/** 의사소통 수준 1~3단계 (요구사항 F1305, ERD child_profiles.comm_level) */
export type CommLevel = 1 | 2 | 3

/** 날씨용 동네 정보. 설정하지 않았으면 null */
export interface Region {
  name: string
  lat: number
  lon: number
}

/** 아동 프로필 (GET /api/members/me 의 child, PUT /api/members/me/children/{childId} 응답) */
export interface ChildProfile {
  childId: number
  nickname: string
  /** yyyy-MM-dd */
  birthDate: string
  age: number
  commLevel: CommLevel
  interests: string | null
}

/** GET /api/members/me, PUT /api/members/me 응답 */
export interface MemberMe {
  email: string
  name: string
  phone: string | null
  region: Region | null
  /** ISO-8601 */
  createdAt: string
  child: ChildProfile
}

/** PUT /api/members/me 요청 (이메일·가입일은 수정 불가) */
export interface UpdateMemberRequest {
  name: string
  phone?: string
  region?: Region
}

/** PUT /api/members/me/children/{childId} 요청 */
export interface UpdateChildRequest {
  nickname: string
  birthDate: string
  commLevel: CommLevel
  interests?: string
}

/** PATCH /api/members/me/password 요청 */
export interface ChangePasswordRequest {
  currentPassword: string
  newPassword: string
}

/** PATCH /api/members/me/pin 요청 */
export interface ChangePinRequest {
  currentPassword: string
  newPin: string
}

/** DELETE /api/members/me 요청 */
export interface WithdrawRequest {
  password: string
}
