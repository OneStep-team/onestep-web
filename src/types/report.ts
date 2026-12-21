import type { Emotion, PlaceCode } from './topic'

/** GET /api/reports/weekly 응답. days 는 월요일부터 일요일까지 7개 */
export interface WeeklyReport {
  total: number
  days: number[]
}

export type ReportStatus = 'GENERATING' | 'DONE' | 'FAILED'
export type ReviewStatus = 'DRAFT' | 'APPROVED'
export type OverviewPeriod = '1W' | '4W'

/** GET /api/reports 응답 항목 */
export interface ReportSummary {
  reportId: number
  sessionId: number
  topicTitle: string
  placeName: string | null
  placeCode: PlaceCode | null
  npcEmotion?: Emotion | null
  targetSkill: string | null
  status: ReportStatus
  reviewStatus?: ReviewStatus
  hasAlert?: boolean
  firstTryAccuracy?: number | null
  avgEyeContactRatio?: number | null
  durationSeconds?: number | null
  /** ISO-8601 */
  createdAt: string
}

export interface TurnReviewItem {
  turnNo: number
  promptCode: string
  note: string
}

/** 상담사 HIL 검토·수정본 (guardian_reports.counselor_review) */
export interface CounselorReview {
  reviewStatus: ReviewStatus
  orgName: string | null
  reviewerName: string | null
  syncToGuardian: boolean
  goalStatus: string | null
  goalDetail: string | null
  clinicalAssessment: string | null
  safetyFollowUp: string | null
  nextPlan: string | null
  turns: TurnReviewItem[]
  missionScripts: string[]
}

export interface TurnMetric {
  turnNo: number
  turnRole: string
  firstTryCorrect: boolean
  totalAttempts: number
  promptCode: string
  avgResponseLatencyMs: number | null
  note: string
}

export interface AttemptMetric {
  attemptNo: number
  isGuided: boolean
  targetEmotion: Emotion | null
  detectedEmotion: Emotion | null
  confidence: number | null
  eyeContactRatio: number | null
  speechWordCount: number | null
  speechText: string | null
  isSuccess: boolean
  isBlocked: boolean
  exceptionType: string | null
}

export interface AlertMetric {
  source: AlertSource
  category: AlertCategory
  createdAt: string
}

export interface ClinicalMetrics {
  firstTryAccuracy: number | null
  avgEyeContactRatio: number | null
  avgSpeechWordCount: number | null
  goalStatus: string | null
  goalDetail: string | null
  observedCommFunctions: string[]
  confusedEmotions: string[]
  turns: TurnMetric[]
  videoAttempts: AttemptMetric[]
  alerts: AlertMetric[]
}

/** GET /api/reports/{reportId} 응답 (서버 ReportDetailResponse) */
export interface ReportDetail {
  reportId: number
  sessionId?: number
  status: ReportStatus
  summary: string | null
  homeMission: string | null
  /** AI 가 만든 구조화 리포트. 생성 중이거나 실패하면 null */
  detail: GrowthReportDetail | null
  topicTitle: string
  placeName: string | null
  placeCode: PlaceCode | null
  npcName?: string | null
  npcEmotion?: Emotion | null
  targetSkill: string | null
  durationSeconds?: number | null
  reviewStatus?: ReviewStatus
  reviewerName?: string | null
  reviewedAt?: string | null
  counselorReview?: CounselorReview | null
  clinicalMetrics?: ClinicalMetrics | null
  /** ISO-8601 */
  startedAt: string
}

/** PUT /api/reports/{reportId}/review 요청 */
export interface ReportReviewRequest {
  reviewStatus: ReviewStatus
  orgName?: string | null
  reviewerName?: string | null
  syncToGuardian?: boolean
  goalStatus?: string | null
  goalDetail?: string | null
  clinicalAssessment?: string | null
  safetyFollowUp?: string | null
  nextPlan?: string | null
  turns?: TurnReviewItem[]
  missionScripts?: string[]
}

export interface OverviewChildInfo {
  childId: number
  nickname: string
  age: number
  commLevel: number
}

export interface OverviewEmotionStat {
  emotion: Emotion
  attempts: number
  successRate: number | null
  avgEyeContactRatio: number | null
  confusedWith: Emotion | null
}

export interface LatestHomeMission {
  reportId: number
  title: string
  targetSkill: string | null
  durationMinutes: number
  situationAndPrep: string
}

export interface OverviewSafetyAlert {
  alertId: number
  sessionId: number
  topicTitle: string
  placeName: string | null
  npcEmotion: Emotion | null
  source: AlertSource
  category: AlertCategory
  createdAt: string
}

export interface OverallReview {
  reviewStatus: ReviewStatus
  assessment: string | null
  plan: string | null
  orgName: string | null
  reviewerName: string | null
  reviewedAt: string | null
}

/** GET /api/reports/overview 응답 */
export interface ReportOverview {
  period: OverviewPeriod
  fromDate: string
  toDate: string
  child: OverviewChildInfo | null
  weekly: WeeklyReport
  sessionCount: number
  prevSessionCount: number
  totalMinutes: number
  avgFirstTryAccuracy: number | null
  avgEyeContactRatio: number | null
  eyeContactDelta: number | null
  avgSpeechWordCount: number | null
  emotionStats: OverviewEmotionStat[]
  topConfusedPair: string | null
  latestParentSummary: string | null
  latestHomeMission: LatestHomeMission | null
  recentSessions: ReportSummary[]
  safetyAlerts: OverviewSafetyAlert[]
  aiDraftAssessment: string
  aiDraftPlan: string
  review: OverallReview | null
}

/** PUT /api/reports/overview/review 요청 */
export interface OverallReviewRequest {
  period: OverviewPeriod
  reviewStatus: ReviewStatus
  assessment?: string | null
  plan?: string | null
  orgName?: string | null
  reviewerName?: string | null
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
