/**
 * 공통 응답 래퍼 (REST API 명세 "프론트 - 백" 절)
 * ApiResponse { isSuccess, code, message, result }
 * 돌려줄 데이터가 없으면 result 가 생략된다.
 */
export interface ApiResponse<T = undefined> {
  isSuccess: boolean
  code: string
  message: string
  result?: T
}

/** onestep-server 의 ErrorCode 전체 (PR #83 기준, 명세 PDF 보다 3개 많다) */
export type ServerErrorCode =
  | 'INVALID_INPUT'
  | 'PASSWORD_MISMATCH'
  | 'UNAUTHORIZED'
  | 'LOGIN_FAILED'
  /** 423: 비밀번호 5회 오류로 1분 잠금 */
  | 'LOGIN_LOCKED'
  | 'PIN_MISMATCH'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'METHOD_NOT_ALLOWED'
  | 'DUPLICATE_EMAIL'
  /** 409: 학습 세션 단계가 맞지 않음, 또는 실패한 리포트가 아닌데 다시 생성 요청 */
  | 'INVALID_STATUS'
  /** 413: 영상편지 음성 파일 10MB 초과 */
  | 'PAYLOAD_TOO_LARGE'
  | 'PIN_LOCKED'
  | 'INTERNAL_ERROR'
  /** 503: AI 서버 무응답 */
  | 'AI_UNAVAILABLE'

/** 서버 응답을 받지 못했을 때 프론트에서만 쓰는 코드 (서버 명세 아님) */
export type ClientErrorCode = 'NETWORK_ERROR' | 'UNKNOWN_ERROR'

export type ApiErrorCode = ServerErrorCode | ClientErrorCode

/** 400 INVALID_INPUT 의 result: 필드별 검증 오류 목록 */
export interface FieldError {
  field: string
  reason: string
}

/** 401 PIN_MISMATCH 의 result */
export interface PinMismatchResult {
  remainingCount: number
}

/** 423 PIN_LOCKED, LOGIN_LOCKED 의 result (ISO-8601 시각) */
export interface PinLockedResult {
  lockedUntil: string
}
