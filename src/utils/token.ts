/**
 * 액세스 토큰 보관.
 * - MEMBER 토큰: localStorage 에 보관해 새로고침·재방문 시 로그인 유지
 * - GUARDIAN 토큰: 메모리에만 보관. 새로고침하거나 보호자 화면을 벗어나면 사라지므로
 *   보호자 화면에 다시 들어갈 때 PIN 을 다시 요구한다 (F1331-4)
 */
const MEMBER_TOKEN_KEY = 'onestep.memberToken'
/** 체험 모드 표시. MEMBER 토큰과 같은 곳에 두어 수명을 맞춘다 */
const DEMO_KEY = 'onestep.demo'

let guardianToken: string | null = null

/**
 * JWT 의 exp(초) 가 지났는지. 서버는 토큰을 저장하지 않고 12시간 뒤 만료만 시키므로(갱신 API 없음),
 * 앱을 다시 열었을 때 만료된 토큰이면 첫 API 의 401 을 기다리지 않고 바로 로그아웃 상태로 둔다.
 * 서명 검증은 서버 몫이고, 여기서는 만료 시각만 읽는다. 읽을 수 없는 토큰도 만료로 본다.
 */
export function isTokenExpired(token: string, now = Date.now()): boolean {
  const payload = token.split('.')[1]
  if (!payload) {
    return true
  }
  try {
    const base64 = payload.replace(/-/g, '+').replace(/_/g, '/')
    const { exp } = JSON.parse(atob(base64)) as { exp?: unknown }
    return typeof exp !== 'number' || exp * 1000 <= now
  } catch {
    return true
  }
}

export const tokenStorage = {
  /** 저장된 MEMBER 토큰. 만료됐으면 지우고 null (체험 모드 토큰은 JWT 가 아니므로 검사하지 않는다) */
  getMemberToken(): string | null {
    const token = localStorage.getItem(MEMBER_TOKEN_KEY)
    if (token && !this.isDemo() && isTokenExpired(token)) {
      this.clearAll()
      return null
    }
    return token
  },
  setMemberToken(token: string): void {
    localStorage.setItem(MEMBER_TOKEN_KEY, token)
  },
  /** 체험 모드: 서버 대신 예시 데이터로 응답한다 (src/api/demo) */
  isDemo(): boolean {
    return localStorage.getItem(DEMO_KEY) === 'true'
  },
  setDemo(): void {
    localStorage.setItem(DEMO_KEY, 'true')
  },
  getGuardianToken(): string | null {
    return guardianToken
  },
  setGuardianToken(token: string): void {
    guardianToken = token
  },
  clearGuardianToken(): void {
    guardianToken = null
  },
  /** 요청에 실을 토큰: GUARDIAN 이 있으면 우선 사용 */
  getAccessToken(): string | null {
    return guardianToken ?? this.getMemberToken()
  },
  clearAll(): void {
    guardianToken = null
    localStorage.removeItem(MEMBER_TOKEN_KEY)
    localStorage.removeItem(DEMO_KEY)
  },
}
