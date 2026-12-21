/** 라우트 이름 (요구사항 정의서 화면 목록 기준) */
export const ROUTE_NAMES = {
  START: 'start', // 시작 화면 (시안 1·7번, 요구사항 문서에 없음)
  LOGIN: 'login', // SCR-AUTH-001
  SIGNUP: 'signup', // SCR-AUTH-002
  PROFILES: 'profiles', // SCR-AUTH-003
  VILLAGE: 'village', // SCR-VIL-001
  SESSION_CHAT: 'session-chat', // SCR-SES-001, 002
  SESSION_CALL: 'session-call', // SCR-SES-003
  GUARDIAN_REPORTS: 'guardian-reports', // SCR-GRD-001
  GUARDIAN_REPORT_DETAIL: 'guardian-report-detail', // 시안 17 대화 기록 (보호자 회기 요약)
  GUARDIAN_REPORT_EXPERT: 'guardian-report-expert', // 전문가 리포트 (종합 경과 · 회기별 상세 HIL)
  GUARDIAN_ALERTS: 'guardian-alerts', // 위험 알림 목록 (시안 메뉴 '알림')
  GUARDIAN_TOPICS: 'guardian-topics', // SCR-GRD-002
  GUARDIAN_TOPIC_NEW: 'guardian-topic-new', // SCR-GRD-004 (등록)
  GUARDIAN_TOPIC_DETAIL: 'guardian-topic-detail', // SCR-GRD-003
  GUARDIAN_TOPIC_EDIT: 'guardian-topic-edit', // SCR-GRD-004 (수정)
  GUARDIAN_MYPAGE: 'guardian-mypage', // SCR-GRD-005
  NOT_FOUND: 'not-found', // SCR-CMN-001
} as const
