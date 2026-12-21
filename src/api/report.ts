import type {
  OverallReviewRequest,
  OverviewPeriod,
  ReportDetail,
  ReportOverview,
  ReportReviewRequest,
  ReportSummary,
  WeeklyReport,
} from '@/types/report'

import { request } from './http'

/** 이번 주 연습 횟수 (GUARDIAN) */
export function getWeeklyReport() {
  return request<WeeklyReport>({ method: 'GET', url: '/reports/weekly' })
}

/** 보호자 대시보드·전문가 종합 리포트 집계 (GUARDIAN) */
export function getReportOverview(period: OverviewPeriod = '1W') {
  return request<ReportOverview>({
    method: 'GET',
    url: '/reports/overview',
    params: { period },
  })
}

/** 종합 경과 리포트 상담사 검토·수정 저장 (GUARDIAN) */
export function saveOverallReview(body: OverallReviewRequest) {
  return request<ReportOverview>({
    method: 'PUT',
    url: '/reports/overview/review',
    data: body,
  })
}

/** 리포트 목록 (GUARDIAN) */
export function getReports() {
  return request<ReportSummary[]>({ method: 'GET', url: '/reports' })
}

/** 리포트 상세 (GUARDIAN) — 403 FORBIDDEN, 404 NOT_FOUND */
export function getReport(reportId: number) {
  return request<ReportDetail>({ method: 'GET', url: `/reports/${reportId}` })
}

/** 회기별 리포트 상담사 검토·수정 저장 (GUARDIAN) */
export function saveReportReview(reportId: number, body: ReportReviewRequest) {
  return request<ReportDetail>({
    method: 'PUT',
    url: `/reports/${reportId}/review`,
    data: body,
  })
}

/** 생성에 실패한 리포트 다시 만들기 (GUARDIAN) — 409 INVALID_STATUS (FAILED 가 아닐 때) */
export function regenerateReport(reportId: number) {
  return request<void>({ method: 'POST', url: `/reports/${reportId}/regenerate` })
}
