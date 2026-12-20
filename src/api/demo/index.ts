// 체험 모드: 서버 없이 예시 데이터로 응답한다.
// http.ts 의 request() 가 체험 중일 때만 이 모듈을 불러오므로, 실제 로그인 사용자에게는 쓰이지 않는다.
// 응답·실패 모양은 서버와 같게 만들어 화면 코드가 체험 여부를 신경 쓰지 않아도 되게 한다.
import type { AxiosRequestConfig } from 'axios'

import type { ApiErrorCode } from '@/types/api'
import type {
  GameAnswerRequest,
  GameAnswerResponse,
  GameClosingRequest,
  GameClosingResponse,
  GameSession,
  GameStartRequest,
  GameStartResponse,
  VideoLetterResult,
} from '@/types/game'
import type { UpdateChildRequest, UpdateMemberRequest } from '@/types/member'
import type { GuardianPinRequest } from '@/types/profile'
import type { TopicSummary, TopicUpsertRequest } from '@/types/topic'

import { ApiError } from '../http'
import * as data from './data'

/** 화면에서 로딩 상태가 보이도록 주는 짧은 지연 */
const DELAY_MS = 300

interface DemoSession {
  placeId: number
  status: GameSession['status']
  closingChoice: GameSession['closingChoice']
  topicTitle: string
  topicEmotion: GameSession['topicEmotion']
  turnNo: number
  /** 현재 턴에서 틀린 횟수 (2번째부터 정답 강조) */
  wrongCount: number
  /** 영상편지 제출 횟수 (무응답 포함) */
  letterAttempts: number
  /** 영상편지에서 쓴 기회 (무응답·얼굴 미인식 제외) */
  letterChancesUsed: number
}

/** 서버 VideoLetterProgress 와 같은 기회 수 */
const LETTER_CHANCES = 3

const sessions = new Map<number, DemoSession>()
let nextSessionId = 100
let nextTopicId = 100

function fail(status: number | null, code: ApiErrorCode, message: string): never {
  throw new ApiError(status, code, message)
}

function notFound(): never {
  return fail(404, 'NOT_FOUND', '요청한 데이터를 찾을 수 없습니다.')
}

function findSession(id: string): DemoSession {
  return sessions.get(Number(id)) ?? notFound()
}

function scriptOf(session: DemoSession) {
  return data.scripts[session.placeId] ?? notFound()
}

function startSession(body: GameStartRequest): GameStartResponse {
  const script = data.scripts[body.placeId] ?? notFound()
  const first = script[0] ?? notFound()
  // 서버처럼 장소의 주제를 하나 고른다 (체험 모드는 첫 번째)
  const topic = data.topics.find((item) => item.place.placeId === body.placeId) ?? notFound()
  const sessionId = nextSessionId++
  sessions.set(sessionId, {
    placeId: body.placeId,
    status: 'CHAT',
    closingChoice: null,
    topicTitle: topic.title,
    topicEmotion: topic.npcEmotion,
    turnNo: 1,
    wrongCount: 0,
    letterAttempts: 0,
    letterChancesUsed: 0,
  })
  return {
    sessionId,
    topicTitle: topic.title,
    topicEmotion: topic.npcEmotion,
    commLevel: data.me.child.commLevel,
    turn: first.turn,
    timings: {
      dialogueTransitionDelayMs: 4500,
      vadSilenceEndMs: 3500,
      noResponseThresholdMs: 12000,
      preSpeechBufferMs: 2000,
      minSpeechMs: 200,
    },
    isFallback: false,
  }
}

const DEMO_TIMINGS = {
  dialogueTransitionDelayMs: 4500,
  vadSilenceEndMs: 3500,
  noResponseThresholdMs: 12000,
  preSpeechBufferMs: 2000,
  minSpeechMs: 200,
}

/** 새로고침 후 이어 하기 (GET /game/sessions/{id}) */
function sessionOf(id: string): GameSession {
  const session = findSession(id)
  const place = data.places.find((item) => item.placeId === session.placeId) ?? notFound()
  return {
    sessionId: Number(id),
    childId: data.me.child.childId,
    placeId: session.placeId,
    npcName: place.npcName,
    status: session.status,
    closingChoice: session.closingChoice,
    topicTitle: session.topicTitle,
    topicEmotion: session.topicEmotion,
    commLevel: data.me.child.commLevel,
    turn: session.status === 'CHAT' ? (scriptOf(session)[session.turnNo - 1]?.turn ?? null) : null,
    timings: DEMO_TIMINGS,
    videoLetterAttemptCount: session.letterAttempts,
    videoLetterRemainingChances: Math.max(0, LETTER_CHANCES - session.letterChancesUsed),
    videoLetterFinished: false,
    isFallback: false,
  }
}

function answer(id: string, body: GameAnswerRequest): GameAnswerResponse {
  const session = findSession(id)
  const script = scriptOf(session)
  const current = script[body.turnNo - 1]
  if (!current || body.turnNo !== session.turnNo || current.turn.turnRole === 'CLOSING') {
    return fail(409, 'INVALID_STATUS', '학습 세션 단계가 맞지 않습니다.')
  }
  if (body.choiceIndex === current.correctIndex) {
    session.turnNo += 1
    session.wrongCount = 0
    return {
      result: 'CORRECT',
      npcReaction: current.praise,
      nextTurn: script[session.turnNo - 1]?.turn,
      transitionDelayMs: 4500,
    }
  }
  session.wrongCount += 1
  const highlight = session.wrongCount >= 2
  const isUnknown =
    current.turn.choices.find((choice) => choice.index === body.choiceIndex)?.text === '잘 모르겠어'
  return {
    result: isUnknown ? 'UNKNOWN' : 'RETRY',
    npcReaction: isUnknown ? '괜찮아. 내 얼굴을 같이 볼까?' : '음, 다시 한번 생각해 볼래?',
    highlightCorrectChoice: highlight,
    ...(highlight ? { correctChoiceIndex: current.correctIndex } : {}),
  }
}

function close(id: string, body: GameClosingRequest): GameClosingResponse {
  const session = findSession(id)
  session.closingChoice = body.choice
  if (body.choice === 'QUIT') {
    session.status = 'DONE'
    return { status: 'DONE' }
  }
  session.status = 'READY'
  return {
    status: 'READY',
    greetingText: '나에게 한마디 해 줄래?',
    speechHintText: '웃는 얼굴로 "멋지다!"라고 말해 봐.',
    successText: '마음이 잘 전해졌어!',
  }
}

/**
 * 체험 모드 영상편지: 첫 기회는 말만 맞은 것(EXPRESSION_MISMATCH)으로, 두 번째는 성공으로 돌려준다.
 * 무응답(음성 없음)은 기회를 차감하지 않는다.
 */
function submitLetter(id: string, body: unknown): VideoLetterResult {
  const session = findSession(id)
  session.status = 'CALL'
  session.letterAttempts += 1
  const noResponse = body instanceof FormData && !body.has('audio')
  if (!noResponse) {
    session.letterChancesUsed += 1
  }
  const isSuccess = !noResponse && session.letterChancesUsed >= 2
  const remainingChances = Math.max(0, LETTER_CHANCES - session.letterChancesUsed)
  return {
    attemptNo: session.letterAttempts,
    isSuccess,
    failureReason: noResponse ? 'NO_RESPONSE' : isSuccess ? 'NONE' : 'EXPRESSION_MISMATCH',
    npcReaction: isSuccess ? '함께해 줘서 고마워!' : '고마워! 웃는 얼굴로 한 번 더 말해 줄래?',
    expressionCoachingText: isSuccess ? null : '입꼬리를 살짝 올려 볼까?',
    feedbackAudios: [],
    showModelAnswer: noResponse || session.letterChancesUsed >= 2,
    modelAnswerExpressionGuide: '웃는 얼굴',
    modelAnswerSpeech: '멋지다!',
    playEndingAnimation: isSuccess,
    isBlocked: false,
    stabilizingMessage: null,
    remainingChances,
    finished: isSuccess || remainingChances === 0,
  }
}

function topicSummaries(): TopicSummary[] {
  return data.topics.map((topic) => ({
    topicId: topic.topicId,
    title: topic.title,
    placeName: topic.place.name,
    npcEmotion: topic.npcEmotion,
    targetSkill: topic.targetSkill,
    isDefault: topic.isDefault,
    authorName: topic.authorName,
  }))
}

function upsertTopic(body: TopicUpsertRequest, topicId?: number) {
  const place = data.places.find((item) => item.placeId === body.placeId) ?? notFound()
  const fields = {
    title: body.title,
    place: { placeId: place.placeId, name: place.name },
    npcEmotion: body.npcEmotion,
    situation: body.situation ?? null,
    targetSkill: body.targetSkill,
    difficulty: body.difficulty ?? null,
  }
  if (topicId === undefined) {
    const created = {
      ...fields,
      topicId: nextTopicId++,
      isDefault: false,
      authorName: data.me.name,
      editable: true,
      createdAt: new Date().toISOString(),
    }
    data.topics.push(created)
    return { topicId: created.topicId }
  }
  const topic = editableTopic(topicId)
  Object.assign(topic, fields)
  return topic
}

function editableTopic(topicId: number) {
  const topic = data.topics.find((item) => item.topicId === topicId) ?? notFound()
  if (!topic.editable) {
    return fail(403, 'FORBIDDEN', '접근 권한이 없습니다.')
  }
  return topic
}

function deleteTopic(topicId: number) {
  const topic = editableTopic(topicId)
  data.topics.splice(data.topics.indexOf(topic), 1)
}

function checkAlert(alertId: number) {
  const alert = data.alerts.alerts.find((item) => item.alertId === alertId) ?? notFound()
  if (!alert.isChecked) {
    alert.isChecked = true
    data.alerts.uncheckedCount -= 1
  }
}

type Body = unknown

interface Route {
  method: string
  path: RegExp
  handle: (params: string[], body: Body, query: Record<string, unknown>) => unknown
}

/** 서버 API 가운데 체험에서 쓰는 것만. 나머지(가입·비밀번호·PIN 변경·탈퇴)는 막는다 */
const routes: Route[] = [
  { method: 'GET', path: /^\/profiles$/, handle: () => data.profiles },
  {
    method: 'POST',
    path: /^\/profiles\/guardian$/,
    handle: (_, body) => {
      if ((body as GuardianPinRequest).pin !== data.DEMO_PIN) {
        return fail(401, 'PIN_MISMATCH', `체험 모드 PIN은 ${data.DEMO_PIN} 입니다.`)
      }
      return { accessToken: 'demo-guardian', role: 'GUARDIAN' }
    },
  },
  { method: 'GET', path: /^\/members\/me$/, handle: () => data.me },
  // 내 정보 고치기는 체험 중에만 바뀐다 (새로고침하면 처음 값)
  {
    method: 'PUT',
    path: /^\/members\/me$/,
    handle: (_, body) => Object.assign(data.me, body as UpdateMemberRequest),
  },
  {
    method: 'PUT',
    path: /^\/members\/me\/children\/\d+$/,
    handle: (_, body) => Object.assign(data.me.child, body as UpdateChildRequest),
  },
  { method: 'GET', path: /^\/game\/weather$/, handle: () => data.weather },
  { method: 'GET', path: /^\/game\/places$/, handle: () => data.gamePlaces() },
  {
    method: 'POST',
    path: /^\/game\/sessions$/,
    handle: (_, body) => startSession(body as GameStartRequest),
  },
  {
    method: 'POST',
    path: /^\/game\/sessions\/(\d+)\/answers$/,
    handle: ([id = ''], body) => answer(id, body as GameAnswerRequest),
  },
  {
    method: 'POST',
    path: /^\/game\/sessions\/(\d+)\/closing$/,
    handle: ([id = ''], body) => close(id, body as GameClosingRequest),
  },
  {
    method: 'GET',
    path: /^\/game\/sessions\/(\d+)\/coaching-pack$/,
    handle: ([id = '']) => {
      findSession(id)
      return []
    },
  },
  {
    method: 'POST',
    path: /^\/game\/sessions\/(\d+)\/video-letters$/,
    handle: ([id = ''], body) => submitLetter(id, body),
  },
  {
    method: 'POST',
    path: /^\/game\/sessions\/(\d+)\/finish$/,
    handle: ([id = '']) => {
      findSession(id).status = 'DONE'
      return { status: 'DONE' }
    },
  },
  {
    method: 'GET',
    path: /^\/game\/sessions\/(\d+)$/,
    handle: ([id = '']) => sessionOf(id),
  },
  { method: 'GET', path: /^\/places$/, handle: () => data.places },
  { method: 'GET', path: /^\/topics$/, handle: () => topicSummaries() },
  {
    method: 'GET',
    path: /^\/topics\/(\d+)$/,
    handle: ([id]) => data.topics.find((item) => item.topicId === Number(id)) ?? notFound(),
  },
  {
    method: 'POST',
    path: /^\/topics$/,
    handle: (_, body) => upsertTopic(body as TopicUpsertRequest),
  },
  {
    method: 'PUT',
    path: /^\/topics\/(\d+)$/,
    handle: ([id], body) => upsertTopic(body as TopicUpsertRequest, Number(id)),
  },
  { method: 'DELETE', path: /^\/topics\/(\d+)$/, handle: ([id]) => deleteTopic(Number(id)) },
  {
    method: 'POST',
    path: /^\/topics\/summarize$/,
    handle: () => ({
      title: '모래성을 함께 쌓아요',
      npcEmotion: 'HAPPY',
      situation: '친구와 모래놀이터에서 모래성을 쌓는 상황',
      targetSkill: '함께 놀기',
      difficulty: 1,
      blocked: false,
      stabilizingMessage: null,
    }),
  },
  { method: 'GET', path: /^\/reports\/weekly$/, handle: () => data.weekly },
  { method: 'GET', path: /^\/reports$/, handle: () => data.reports },
  {
    method: 'GET',
    path: /^\/reports\/(\d+)$/,
    handle: ([id]) => data.reportDetail(Number(id)) ?? notFound(),
  },
  {
    method: 'POST',
    path: /^\/reports\/(\d+)\/regenerate$/,
    handle: ([id]) => {
      const report = data.reports.find((item) => item.reportId === Number(id)) ?? notFound()
      if (report.status !== 'FAILED') {
        return fail(409, 'INVALID_STATUS', '생성에 실패한 리포트만 다시 만들 수 있습니다.')
      }
      report.status = 'DONE'
    },
  },
  {
    method: 'GET',
    path: /^\/alerts$/,
    handle: (_, __, query) => {
      const checked = query.checked
      if (typeof checked !== 'boolean') {
        return data.alerts
      }
      return {
        ...data.alerts,
        alerts: data.alerts.alerts.filter((item) => item.isChecked === checked),
      }
    },
  },
  {
    method: 'PATCH',
    path: /^\/alerts\/(\d+)\/check$/,
    handle: ([id]) => checkAlert(Number(id)),
  },
]

function wait(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/** http.ts 의 request() 와 같은 계약: 성공하면 result, 실패하면 ApiError */
export async function respondDemo<T>(config: AxiosRequestConfig): Promise<T> {
  await wait(DELAY_MS)
  const method = (config.method ?? 'GET').toUpperCase()
  const url = config.url ?? ''
  const query = (config.params ?? {}) as Record<string, unknown>
  for (const route of routes) {
    const match = route.method === method ? route.path.exec(url) : null
    if (match) {
      return route.handle(match.slice(1), config.data, query) as T
    }
  }
  return fail(null, 'UNKNOWN_ERROR', '체험 모드에서는 사용할 수 없는 기능이에요.')
}
