/** GET /api/profiles 응답 */
export interface ProfilesResponse {
  guardian: {
    name: string
  }
  children: ProfileChild[]
}

export interface ProfileChild {
  childId: number
  nickname: string
}

/** POST /api/profiles/guardian 요청 (응답은 TokenResponse) */
export interface GuardianPinRequest {
  pin: string
}
