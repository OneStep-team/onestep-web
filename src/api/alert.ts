import type { AlertListQuery, AlertListResponse } from '@/types/report'

import { request } from './http'

/** 위험 알림 목록 (GUARDIAN). checked 생략 시 전체 */
export function getAlerts(query: AlertListQuery = {}) {
  return request<AlertListResponse>({ method: 'GET', url: '/alerts', params: query })
}

/** 알림 확인 처리 (GUARDIAN) — 403 FORBIDDEN, 404 NOT_FOUND */
export function checkAlert(alertId: number) {
  return request<void>({ method: 'PATCH', url: `/alerts/${alertId}/check` })
}
