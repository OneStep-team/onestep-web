import axios, { AxiosError, type AxiosRequestConfig } from 'axios'

import type { ApiErrorCode, ApiResponse } from '@/types/api'
import { tokenStorage } from '@/utils/token'

/** API 호출 실패를 하나의 형태로 다루기 위한 에러 */
export class ApiError<R = unknown> extends Error {
  readonly status: number | null
  readonly code: ApiErrorCode
  /** 실패 추가 정보 (remainingCount, lockedUntil, FieldError[] 등) */
  readonly result: R | undefined

  constructor(status: number | null, code: ApiErrorCode, message: string, result?: R) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.result = result
  }
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError
}

/**
 * 기본 타임아웃. 학습 세션 시작·대화 응답·주제 요약은 서버가 AI 를 거치고
 * 서버의 AI 대기 시간이 15초라서 그보다 길게 잡는다.
 * Content-Type 은 지정하지 않는다: 객체는 axios 가 JSON 으로, FormData 는 multipart 로 정한다.
 */
export const DEFAULT_TIMEOUT_MS = 20_000

const http = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL,
  timeout: DEFAULT_TIMEOUT_MS,
})

http.interceptors.request.use((config) => {
  const token = tokenStorage.getAccessToken()
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

/**
 * 토큰 없음·만료·위조(401 UNAUTHORIZED) 시 실행할 처리.
 * 라우터를 직접 import 하면 순환 참조가 생기므로 main.ts 에서 등록한다.
 * LOGIN_FAILED, PIN_MISMATCH 도 401 이므로 status 가 아니라 code 로 구분한다.
 */
let unauthorizedHandler: (() => void) | null = null

export function setUnauthorizedHandler(handler: () => void): void {
  unauthorizedHandler = handler
}

function toApiError(error: unknown): ApiError {
  if (error instanceof AxiosError) {
    const body = error.response?.data as ApiResponse<unknown> | undefined
    if (error.response && body && typeof body.code === 'string') {
      return new ApiError(
        error.response.status,
        body.code as ApiErrorCode,
        body.message,
        body.result,
      )
    }
    if (!error.response) {
      return new ApiError(null, 'NETWORK_ERROR', '서버에 연결할 수 없습니다.')
    }
    return new ApiError(error.response.status, 'UNKNOWN_ERROR', error.message)
  }
  return new ApiError(null, 'UNKNOWN_ERROR', '알 수 없는 오류가 발생했습니다.')
}

/**
 * 요청을 보내고 ApiResponse.result 만 돌려준다.
 * result 가 없는 응답(200 + result 생략)은 T 를 void 로 지정한다.
 */
export async function request<T>(config: AxiosRequestConfig): Promise<T> {
  if (tokenStorage.isDemo()) {
    const { respondDemo } = await import('./demo')
    return respondDemo<T>(config)
  }
  try {
    const { data } = await http.request<ApiResponse<T>>(config)
    return data.result as T
  } catch (error) {
    const apiError = toApiError(error)
    if (apiError.code === 'UNAUTHORIZED') {
      unauthorizedHandler?.()
    }
    throw apiError
  }
}

export default http
