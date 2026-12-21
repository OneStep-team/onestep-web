// 체험 모드 예시 데이터. 화면 문구는 디자인 시안(Onestep-Review)에 맞췄다.
// 응답 모양은 서버 DTO 타입으로 검사해서, 서버와 어긋나면 type-check 에서 드러나게 한다.
import type { GamePlace, GameTurn, Weather } from '@/types/game'
import type { MemberMe } from '@/types/member'
import type { ProfilesResponse } from '@/types/profile'
import type { AlertListResponse, ReportDetail, ReportSummary, WeeklyReport } from '@/types/report'
import type { Place, TopicDetail } from '@/types/topic'

export const DEMO_PIN = '1234'

export const profiles: ProfilesResponse = {
  guardian: { name: '보호자' },
  children: [{ childId: 1, nickname: '하루' }],
}

export const me: MemberMe = {
  email: 'demo@onestep.example',
  name: '보호자',
  phone: null,
  region: { name: '서울특별시 강남구', lat: 37.5172, lon: 127.0473 },
  createdAt: '2026-12-01T10:00:00',
  child: {
    childId: 1,
    nickname: '하루',
    birthDate: '2019-03-12',
    age: 7,
    commLevel: 2,
    interests: '그네, 공룡',
  },
}

export const weather: Weather = {
  weatherType: 'SUNNY',
  temperature: 21,
  regionName: '서울특별시 강남구',
  isDefault: false,
}

export const places: Place[] = [
  { placeId: 1, code: 'PLAYGROUND', name: '놀이터', npcName: '민수' },
  { placeId: 2, code: 'BAKERY', name: '빵집', npcName: '지유' },
]

const SKILL = {
  READ: '감정 읽기',
  COMFORT: '위로하기',
  WAIT: '기다리기',
} as const

/** 체험 중 보호자가 만들고 고칠 수 있도록 바뀌는 목록 */
export const topics: TopicDetail[] = [
  {
    topicId: 1,
    title: '혼자 그네를 탔어요',
    place: { placeId: 1, name: '놀이터' },
    npcEmotion: 'HAPPY',
    situation: '민수가 처음으로 혼자 그네를 탔어요.',
    targetSkill: SKILL.READ,
    difficulty: 1,
    isDefault: true,
    authorName: null,
    editable: false,
    createdAt: '2026-12-01T10:00:00',
  },
  {
    topicId: 2,
    title: '빵을 떨어뜨렸어요',
    place: { placeId: 2, name: '빵집' },
    npcEmotion: 'SAD',
    situation: '지유가 사 온 빵을 바닥에 떨어뜨렸어요.',
    targetSkill: SKILL.COMFORT,
    difficulty: 1,
    isDefault: true,
    authorName: null,
    editable: false,
    createdAt: '2026-12-01T10:00:00',
  },
  {
    topicId: 3,
    title: '차례를 기다려요',
    place: { placeId: 1, name: '놀이터' },
    npcEmotion: 'NEUTRAL',
    situation: '미끄럼틀 앞에 친구들이 줄을 서 있어요.',
    targetSkill: SKILL.WAIT,
    difficulty: 2,
    isDefault: true,
    authorName: null,
    editable: false,
    createdAt: '2026-12-01T10:00:00',
  },
]

export function gamePlaces(): GamePlace[] {
  return places.map((place) => ({
    placeId: place.placeId,
    code: place.code,
    name: place.name,
    npc: {
      npcId: place.placeId,
      name: place.npcName,
      modelKey: place.code === 'PLAYGROUND' ? 'npc_minsu' : 'npc_jiyu',
    },
  }))
}

/** 대본 한 턴: 턴, 정답 선택지 번호, 정답 반응. 선택지 번호는 서버처럼 1부터 센다 */
export interface ScriptTurn {
  turn: GameTurn
  correctIndex: number
  praise: string
  /** 1차 오답 시 말로만 들려주는 부드러운 힌트 (정답 단어 직접 노출 금지) */
  softHint?: string
  /** 2차 이상 오답 시 버튼 강조와 함께 주는 직접 힌트 */
  strongHint?: string
}

const UNKNOWN_TEXT = '잘 모르겠어'

/** 장소별 4턴 대본 (감정 읽기 → 상황 이해 → 반응 고르기 → 마무리) */
export const scripts: Record<number, ScriptTurn[]> = {
  1: [
    {
      turn: {
        turnNo: 1,
        turnRole: 'EMOTION',
        npcLine: '나 혼자 그네를 탔어!\n내 기분이 어때 보여?',
        choices: [
          { index: 1, text: '기뻐 보여' },
          { index: 2, text: '슬퍼 보여' },
          { index: 3, text: UNKNOWN_TEXT },
        ],
      },
      correctIndex: 1,
      praise: '맞아, 나 정말 기뻐!',
      softHint: '음, 내 눈이랑 입 모양을 한 번 더 자세히 살펴볼래?',
      strongHint: '내 입꼬리가 위로 올라가서 활짝 웃고 있어! 어떤 기분일까?',
    },
    {
      turn: {
        turnNo: 2,
        turnRole: 'SITUATION',
        npcLine: '내가 왜 기쁠까?',
        choices: [
          { index: 1, text: '그네가 고장 나서' },
          { index: 2, text: '혼자 그네를 타서' },
          { index: 3, text: UNKNOWN_TEXT },
        ],
      },
      correctIndex: 2,
      praise: '응, 처음으로 혼자 탔거든!',
      softHint: '조금 다른 이야기야! 방금 내가 놀이터에서 뭘 해냈다고 했는지 떠올려 볼래?',
      strongHint: '아까 내가 처음으로 혼자 그네를 탔다고 했어! 그 보기를 찾아볼까?',
    },
    {
      turn: {
        turnNo: 3,
        turnRole: 'REACTION',
        npcLine: '다음엔 더 높이 타 볼래!',
        choices: [
          { index: 1, text: '멋지다! 응원할게.' },
          { index: 2, text: '같이 타자!' },
          { index: 3, text: UNKNOWN_TEXT },
        ],
      },
      correctIndex: 1,
      praise: '고마워, 힘이 난다!',
      softHint: '고마운 말이지만, 더 높이 타 보려는 친구한테 힘을 주는 말을 골라 볼래?',
      strongHint: '혼자 더 높이 타 보려는 친구에게는 멋지다고 응원해 주면 힘이 나!',
    },
    {
      turn: {
        turnNo: 4,
        turnRole: 'CLOSING',
        npcLine: '응원해 줘서 고마워!',
        choices: [
          { index: 1, text: '영상편지 보내기', closingChoice: 'VIDEO_LETTER' },
          { index: 2, text: '마을로 돌아가기', closingChoice: 'QUIT' },
        ],
      },
      correctIndex: 1,
      praise: '',
    },
  ],
  2: [
    {
      turn: {
        turnNo: 1,
        turnRole: 'EMOTION',
        npcLine: '빵을 바닥에 떨어뜨렸어.\n내 기분이 어때 보여?',
        choices: [
          { index: 1, text: '신나 보여' },
          { index: 2, text: '슬퍼 보여' },
          { index: 3, text: UNKNOWN_TEXT },
        ],
      },
      correctIndex: 2,
      praise: '응, 조금 슬퍼.',
      softHint: '내 눈썹이랑 입 모양을 천천히 다시 살펴볼래?',
      strongHint: '눈썹이 아래로 처지고 울상인 걸 보면 지금 기분이 어떨까?',
    },
    {
      turn: {
        turnNo: 2,
        turnRole: 'SITUATION',
        npcLine: '내가 왜 슬플까?',
        choices: [
          { index: 1, text: '빵을 떨어뜨려서' },
          { index: 2, text: '빵이 맛있어서' },
          { index: 3, text: UNKNOWN_TEXT },
        ],
      },
      correctIndex: 1,
      praise: '맞아, 아끼던 빵이었어.',
      softHint: '방금 내 빵에 어떤 일이 생겼는지 천천히 다시 떠올려 볼래?',
      strongHint: '아끼던 빵을 바닥에 떨어뜨려서 속상한 거야! 그 보기를 찾아볼까?',
    },
    {
      turn: {
        turnNo: 3,
        turnRole: 'REACTION',
        npcLine: '이제 먹을 빵이 없어...',
        choices: [
          { index: 1, text: '괜찮아? 내 빵 나눠 줄게.' },
          { index: 2, text: '난 배불러.' },
          { index: 3, text: UNKNOWN_TEXT },
        ],
      },
      correctIndex: 1,
      praise: '정말? 기분이 나아졌어!',
      softHint: '먹을 빵이 없어 속상한 친구의 마음을 따뜻하게 달래 주는 말을 골라 볼래?',
      strongHint: '빵을 떨어뜨려 속상한 친구에게 괜찮냐고 물어보고 나눠 주면 기분이 나아질 거야!',
    },
    {
      turn: {
        turnNo: 4,
        turnRole: 'CLOSING',
        npcLine: '위로해 줘서 고마워!',
        choices: [
          { index: 1, text: '영상편지 보내기', closingChoice: 'VIDEO_LETTER' },
          { index: 2, text: '마을로 돌아가기', closingChoice: 'QUIT' },
        ],
      },
      correctIndex: 1,
      praise: '',
    },
  ],
}

export const weekly: WeeklyReport = { total: 5, days: [1, 1, 0, 1, 0, 1, 1] }

export const reports: ReportSummary[] = [
  {
    reportId: 3,
    sessionId: 3,
    topicTitle: '혼자 그네를 탔어요',
    placeName: '놀이터',
    placeCode: 'PLAYGROUND',
    npcEmotion: 'HAPPY',
    targetSkill: SKILL.READ,
    status: 'DONE',
    reviewStatus: 'DRAFT',
    hasAlert: false,
    firstTryAccuracy: 100,
    avgEyeContactRatio: 82,
    durationSeconds: 245,
    createdAt: '2026-12-14T16:20:00',
  },
  {
    reportId: 2,
    sessionId: 2,
    topicTitle: '빵을 떨어뜨렸어요',
    placeName: '빵집',
    placeCode: 'BAKERY',
    npcEmotion: 'SAD',
    targetSkill: SKILL.COMFORT,
    status: 'DONE',
    reviewStatus: 'DRAFT',
    hasAlert: true,
    firstTryAccuracy: 66.7,
    avgEyeContactRatio: 74,
    durationSeconds: 252,
    createdAt: '2026-12-12T15:05:00',
  },
  {
    reportId: 1,
    sessionId: 1,
    topicTitle: '차례를 기다려요',
    placeName: '놀이터',
    placeCode: 'PLAYGROUND',
    npcEmotion: 'NEUTRAL',
    targetSkill: SKILL.WAIT,
    status: 'FAILED',
    reviewStatus: 'DRAFT',
    hasAlert: false,
    firstTryAccuracy: 100,
    avgEyeContactRatio: null,
    durationSeconds: 180,
    createdAt: '2026-12-09T17:40:00',
  },
]

const demoReportReviews = new Map<number, import('@/types/report').CounselorReview>()
const demoOverallReviews = new Map<
  import('@/types/report').OverviewPeriod,
  import('@/types/report').OverallReview
>()

export function saveDemoReportReview(
  reportId: number,
  body: import('@/types/report').ReportReviewRequest,
) {
  const summary = reports.find((r) => r.reportId === reportId)
  if (!summary || summary.status !== 'DONE') {
    return null
  }
  summary.reviewStatus = body.reviewStatus
  const saved: import('@/types/report').CounselorReview = {
    reviewStatus: body.reviewStatus,
    orgName: body.orgName ?? null,
    reviewerName: body.reviewerName ?? null,
    syncToGuardian: body.syncToGuardian ?? true,
    goalStatus: body.goalStatus ?? null,
    goalDetail: body.goalDetail ?? null,
    clinicalAssessment: body.clinicalAssessment ?? null,
    safetyFollowUp: body.safetyFollowUp ?? null,
    nextPlan: body.nextPlan ?? null,
    turns: body.turns ?? [],
    missionScripts: body.missionScripts ?? [],
  }
  demoReportReviews.set(reportId, saved)
  return reportDetail(reportId)
}

export function reportOverview(
  period: import('@/types/report').OverviewPeriod = '1W',
): import('@/types/report').ReportOverview {
  const is4W = period === '4W'
  return {
    period,
    fromDate: is4W ? '2026-11-17' : '2026-12-08',
    toDate: '2026-12-14',
    child: {
      childId: me.child.childId,
      nickname: me.child.nickname,
      age: me.child.age,
      commLevel: me.child.commLevel,
    },
    weekly,
    sessionCount: is4W ? 12 : 3,
    prevSessionCount: is4W ? 9 : 2,
    totalMinutes: is4W ? 49 : 11,
    avgFirstTryAccuracy: is4W ? 81.5 : 88.9,
    avgEyeContactRatio: is4W ? 74.2 : 78.0,
    eyeContactDelta: is4W ? 6.8 : 4.5,
    avgSpeechWordCount: is4W ? 2.9 : 3.2,
    emotionStats: [
      { emotion: 'HAPPY', attempts: is4W ? 4 : 2, successRate: 92, avgEyeContactRatio: 82, confusedWith: null },
      { emotion: 'NEUTRAL', attempts: is4W ? 3 : 1, successRate: 80, avgEyeContactRatio: 74, confusedWith: 'SAD' },
      { emotion: 'SURPRISED', attempts: is4W ? 2 : 0, successRate: 75, avgEyeContactRatio: 72, confusedWith: null },
      { emotion: 'ANGRY', attempts: is4W ? 2 : 0, successRate: 67, avgEyeContactRatio: 68, confusedWith: 'SURPRISED' },
      { emotion: 'SAD', attempts: is4W ? 3 : 2, successRate: 50, avgEyeContactRatio: 74, confusedWith: 'NEUTRAL' },
    ],
    topConfusedPair: '슬픔 · 차분함',
    latestParentSummary:
      '이번 주에는 기쁜 상황에서 친구의 표정을 안정적으로 읽고 먼저 반응했습니다. 슬픈 상황에서는 힌트가 있을 때 위로하는 말을 차분하게 이어가는 모습이 확인되었습니다.',
    latestHomeMission: {
      reportId: 3,
      title: '표정 맞히기 놀이',
      targetSkill: SKILL.READ,
      durationMinutes: 5,
      situationAndPrep: '그림책 한 권을 준비해 입꼬리와 눈썹 모양을 비교해 봅니다.',
    },
    recentSessions: reports,
    safetyAlerts: [
      {
        alertId: 1,
        sessionId: 2,
        topicTitle: '빵을 떨어뜨렸어요',
        placeName: '빵집',
        npcEmotion: 'SAD',
        source: 'SHORT_CHAT',
        category: 'ANXIETY',
        createdAt: '2026-12-12T15:10:00',
      },
    ],
    aiDraftAssessment: is4W
      ? '최근 4주간 총 12회기 연습이 진행되었습니다. 평균 대화 1차 정반응률 81.5%, 평균 눈맞춤 비율 74.2%(+6.8%p)로 전반적인 비언어 주의 집중이 향상되었습니다.'
      : '최근 1주간 총 3회기 연습이 진행되었습니다. 평균 대화 1차 정반응률 88.9%, 평균 눈맞춤 비율 78.0%(+4.5%p)로 긍정 정서에서 안정적인 수행을 보입니다.',
    aiDraftPlan:
      '차기 회기에는 슬픔·차분함 표정 단서 비교와 짧은 위로 문장 자발 산출을 중심으로 단계적 촉구 소거(V→Vis→I)를 권장합니다.',
    review: demoOverallReviews.get(period) ?? null,
  }
}

export function saveDemoOverallReview(body: import('@/types/report').OverallReviewRequest) {
  const existing = demoOverallReviews.get(body.period)
  demoOverallReviews.set(body.period, {
    reviewStatus: body.reviewStatus,
    assessment: body.assessment ?? null,
    plan: body.plan ?? null,
    orgName: body.orgName ?? null,
    reviewerName: body.reviewerName ?? null,
    reviewedAt: body.reviewStatus === 'APPROVED' ? new Date().toISOString() : (existing?.reviewedAt ?? null),
  })
  return reportOverview(body.period)
}

export function reportDetail(reportId: number): ReportDetail | null {
  const summary = reports.find((report) => report.reportId === reportId)
  if (!summary) {
    return null
  }
  const done = summary.status === 'DONE'
  const savedReview = demoReportReviews.get(reportId) ?? null
  return {
    reportId,
    sessionId: summary.sessionId,
    status: summary.status,
    summary: done ? '친구의 표정을 잘 살폈어요. 웃는 얼굴을 보고 기쁜 마음을 알아봤어요.' : null,
    homeMission: done ? '그림책 속 인물의 표정을 보고 기분을 말해 보기' : null,
    detail: done
      ? {
          sessionOverview: `${summary.placeName ?? '놀이터'}에서 대화를 마치고 영상편지를 완료했습니다.`,
          parentStrengthSummary:
            reportId === 2
              ? '아끼는 빵을 떨어뜨려 속상한 상황에서 지유의 마음을 알아차리고, 힌트를 참고해 차분한 위로 말을 건넸습니다.'
              : '친구의 표정을 보고 첫 시도에 감정을 정확히 읽고, 밝은 목소리로 축하하는 말을 이어 갔습니다.',
          receptiveCognitiveAnalysis: '짧은 대화 1~3턴에서 상황 단서를 활용해 감정을 이해하고 반응을 선택했습니다.',
          expressiveNonverbalAnalysis: '영상편지에서 시선을 유지하며 목표 표정과 짧은 문장을 함께 산출했습니다.',
          counselorClinicalImpression:
            reportId === 2
              ? '수용 이해는 양호하나 슬픔과 차분함을 구분하는 단계에서 언어적 촉구가 일부 필요했습니다.'
              : '긍정 정서 상황에서 수용·표현 모두 독립 수행이 안정적으로 나타났습니다.',
          safetyObservation:
            reportId === 2
              ? '짧은 대화 중 불안 범주 발화가 1건 감지되어 안정화 문구로 전환하고 보호자 알림을 기록했습니다.'
              : '대화 및 영상편지 전반에서 안전 특이사항은 관찰되지 않았습니다.',
          homeMissions: [
            {
              title: reportId === 2 ? '거울 보며 슬픈 표정 맞추기' : '표정 맞히기 놀이',
              targetSkill: summary.targetSkill ?? SKILL.READ,
              situationAndPrep: '그림책 한 권을 준비해요.',
              parentScriptExample:
                reportId === 2
                  ? '내가 지금 어떤 표정일까? 입꼬리랑 눈썹을 같이 볼까?'
                  : '이 친구는 지금 어떤 기분일까?',
              coachingTip: '눈과 입 모양을 함께 가리켜 주세요.',
              durationMinutes: 5,
            },
          ],
          nextSessionPlan: {
            recommendedEmotion: 'SAD',
            recommendedTargetSkill: SKILL.COMFORT,
            commLevelGuidance: '현재 표현 2단계를 유지하며 5초 대기 후 최소 단서를 제공해 주세요.',
            therapistFocusPoints: '슬픔과 차분함의 미세한 표정 차이를 대조해 보는 활동이 권장됩니다.',
          },
        }
      : null,
    topicTitle: summary.topicTitle,
    placeName: summary.placeName,
    placeCode: summary.placeCode,
    npcName: summary.placeCode === 'BAKERY' ? '지유' : '민수',
    npcEmotion: summary.npcEmotion ?? 'HAPPY',
    targetSkill: summary.targetSkill,
    durationSeconds: summary.durationSeconds ?? 240,
    reviewStatus: savedReview?.reviewStatus ?? summary.reviewStatus ?? 'DRAFT',
    reviewerName: savedReview?.reviewerName ?? null,
    reviewedAt: savedReview?.reviewStatus === 'APPROVED' ? '2026-12-14T18:00:00' : null,
    counselorReview: savedReview,
    clinicalMetrics: done
      ? {
          firstTryAccuracy: summary.firstTryAccuracy ?? 100,
          avgEyeContactRatio: summary.avgEyeContactRatio ?? 78,
          avgSpeechWordCount: 3.0,
          goalStatus: reportId === 2 ? '부분 달성' : '달성',
          goalDetail: reportId === 2 ? '수용 2/3 독립, 표현 2차 충족' : '수용 3/3 독립, 표현 1차 충족',
          observedCommFunctions: ['감정 명명', '원인 추론', `${summary.targetSkill ?? '공감'} 표현`],
          confusedEmotions: reportId === 2 ? ['슬픔 ↔ 차분함'] : [],
          turns: [
            { turnNo: 1, turnRole: 'EMOTION', firstTryCorrect: true, totalAttempts: 1, promptCode: 'I', avgResponseLatencyMs: 2800, note: '단서 기반 독립 정반응' },
            { turnNo: 2, turnRole: 'SITUATION', firstTryCorrect: true, totalAttempts: 1, promptCode: 'I', avgResponseLatencyMs: 3600, note: '사건-감정 인과 연결 양호' },
            { turnNo: 3, turnRole: 'REACTION', firstTryCorrect: reportId !== 2, totalAttempts: reportId === 2 ? 2 : 1, promptCode: reportId === 2 ? 'V' : 'I', avgResponseLatencyMs: 4900, note: reportId === 2 ? '언어적 힌트 제공 후 정반응' : '독립 정반응' },
          ],
          videoAttempts: [
            {
              attemptNo: 1,
              isGuided: false,
              targetEmotion: summary.npcEmotion ?? 'HAPPY',
              detectedEmotion: reportId === 2 ? 'NEUTRAL' : (summary.npcEmotion ?? 'HAPPY'),
              confidence: reportId === 2 ? 0.64 : 0.91,
              eyeContactRatio: reportId === 2 ? 74 : 82,
              speechWordCount: 3,
              speechText: reportId === 2 ? '지유야 괜찮아, 같이 줍자' : '민수야 정말 멋지다',
              isSuccess: true,
              isBlocked: false,
              exceptionType: null,
            },
          ],
          alerts: reportId === 2 ? [{ source: 'SHORT_CHAT', category: 'ANXIETY', createdAt: '2026-12-12T15:10:00' }] : [],
        }
      : null,
    startedAt: summary.createdAt,
  }
}

export const alerts: AlertListResponse = {
  uncheckedCount: 1,
  alerts: [
    {
      alertId: 1,
      sessionId: 2,
      source: 'SHORT_CHAT',
      category: 'ANXIETY',
      isChecked: false,
      createdAt: '2026-12-12T15:10:00',
    },
  ],
}
