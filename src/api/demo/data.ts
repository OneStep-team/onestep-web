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
    status: 'DONE',
    createdAt: '2026-12-14T16:20:00',
  },
  {
    reportId: 2,
    sessionId: 2,
    topicTitle: '빵을 떨어뜨렸어요',
    status: 'DONE',
    createdAt: '2026-12-12T15:05:00',
  },
  {
    reportId: 1,
    sessionId: 1,
    topicTitle: '차례를 기다려요',
    status: 'FAILED',
    createdAt: '2026-12-09T17:40:00',
  },
]

export function reportDetail(reportId: number): ReportDetail | null {
  const summary = reports.find((report) => report.reportId === reportId)
  if (!summary) {
    return null
  }
  const done = summary.status === 'DONE'
  return {
    reportId,
    status: summary.status,
    summary: done ? '친구의 표정을 잘 살폈어요. 웃는 얼굴을 보고 기쁜 마음을 알아봤어요.' : null,
    homeMission: done ? '그림책 속 인물의 표정을 보고 기분을 말해 보기' : null,
    detail: done
      ? {
          sessionOverview: '놀이터에서 민수와 4턴 대화를 마치고 영상편지까지 보냈어요.',
          parentStrengthSummary: '친구의 표정을 보고 첫 시도에 감정을 맞혔어요.',
          receptiveCognitiveAnalysis: null,
          expressiveNonverbalAnalysis: null,
          counselorClinicalImpression: null,
          safetyObservation: null,
          homeMissions: [
            {
              title: '표정 맞히기 놀이',
              targetSkill: SKILL.READ,
              situationAndPrep: '그림책 한 권을 준비해요.',
              parentScriptExample: '이 친구는 지금 어떤 기분일까?',
              coachingTip: '눈과 입 모양을 함께 가리켜 주세요.',
              durationMinutes: 10,
            },
          ],
          nextSessionPlan: {
            recommendedEmotion: 'SAD',
            recommendedTargetSkill: SKILL.COMFORT,
            commLevelGuidance: null,
            therapistFocusPoints: null,
          },
        }
      : null,
    topicTitle: summary.topicTitle,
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
