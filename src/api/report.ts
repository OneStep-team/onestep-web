import type { ReportDetail, ReportSummary, WeeklyReport } from '@/types/report'

import { request } from './http'

/** 이번 주 연습 횟수 (GUARDIAN) */
export function getWeeklyReport() {
  return request<WeeklyReport>({ method: 'GET', url: '/reports/weekly' })
}

/** 리포트 목록 (GUARDIAN) */
export function getReports() {
  return request<ReportSummary[]>({ method: 'GET', url: '/reports' })
}

/** 리포트 상세 (GUARDIAN) — 403 FORBIDDEN, 404 NOT_FOUND */
export function getReport(reportId: number) {
  return request<ReportDetail>({ method: 'GET', url: `/reports/${reportId}` })
}

/** 생성에 실패한 리포트 다시 만들기 (GUARDIAN) — 409 INVALID_STATUS (FAILED 가 아닐 때) */
export function regenerateReport(reportId: number) {
  return request<void>({ method: 'POST', url: `/reports/${reportId}/regenerate` })
}
