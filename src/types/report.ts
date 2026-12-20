import type { Emotion } from './topic'

/** GET /api/reports/weekly 응답. days 는 월요일부터 일요일까지 7개 */
export interface WeeklyReport {
  total: number
  days: number[]
}

export type ReportStatus = 'GENERATING' | 'DONE' | 'FAILED'

/** GET /api/reports 응답 항목 */
export interface ReportSummary {
  reportId: number
  sessionId: number
  topicTitle: string
  status: ReportStatus
  /** ISO-8601 */
  createdAt: string
}

/** GET /api/reports/{reportId} 응답 (서버 ReportDetailResponse) */
export interface ReportDetail {
  reportId: number
  status: ReportStatus
  summary: string | null
  homeMission: string | null
  /** AI 가 만든 구조화 리포트. 생성 중이거나 실패하면 null */
  detail: GrowthReportDetail | null
  topicTitle: string
  /** ISO-8601 */
  startedAt: string
}

/** onestep-ai GrowthReportDetail (상담 보고서 양식) */
export interface GrowthReportDetail {
  sessionOverview: string | null
  parentStrengthSummary: string | null
  receptiveCognitiveAnalysis: string | null
  expressiveNonverbalAnalysis: string | null
  counselorClinicalImpression: string | null
  safetyObservation: string | null
  homeMissions: HomeMission[]
  nextSessionPlan: NextSessionPlan | null
}

export interface HomeMission {
  title: string
  targetSkill: string
  situationAndPrep: string
  parentScriptExample: string
  coachingTip: string
  durationMinutes: number
}

export interface NextSessionPlan {
  recommendedEmotion: Emotion | null
  recommendedTargetSkill: string | null
  commLevelGuidance: string | null
  therapistFocusPoints: string | null
}

export type AlertSource = 'SHORT_CHAT' | 'VIDEO_LETTER'
export type AlertCategory = 'SELF_HARM' | 'VIOLENCE' | 'ANXIETY'

export interface GuardianAlert {
  alertId: number
  sessionId: number
  source: AlertSource
  category: AlertCategory
  isChecked: boolean
  /** ISO-8601 */
  createdAt: string
}

/** GET /api/alerts 응답 */
export interface AlertListResponse {
  uncheckedCount: number
  alerts: GuardianAlert[]
}

/** GET /api/alerts 쿼리. checked 생략 시 전체 */
export interface AlertListQuery {
  checked?: boolean
}
