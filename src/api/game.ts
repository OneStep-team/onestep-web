// 아동 학습 흐름 API (onestep-server /api/game/**, MEMBER 또는 GUARDIAN 토큰)
import type {
  FeedbackAudio,
  GameAnswerRequest,
  GameAnswerResponse,
  GameClosingRequest,
  GameClosingResponse,
  GamePlace,
  GameSession,
  GameStartRequest,
  GameStartResponse,
  VideoLetterMetadata,
  VideoLetterResult,
  Weather,
} from '@/types/game'

import { request } from './http'

/** AI 를 기다리는 요청(마무리 인사 음성, 코칭 음성, 영상편지 판정)은 서버 대기 시간보다 길게 */
const AI_TIMEOUT_MS = 35_000

/** 보호자 동네 날씨. 실패해도 서버가 기본값(맑음)을 준다 */
export function getWeather() {
  return request<Weather>({ method: 'GET', url: '/game/weather' })
}

/** 마을 장소 목록과 장소별 NPC */
export function getGamePlaces() {
  return request<GamePlace[]>({ method: 'GET', url: '/game/places' })
}

/** 학습 세션 시작 — 201. 장소만 보내면 주제 선택 없이 첫 턴과 대기 시간을 받는다 */
export function startSession(body: GameStartRequest) {
  return request<GameStartResponse>({ method: 'POST', url: '/game/sessions', data: body })
}

/** 진행 중인 세션 상태 (새로고침 후 이어 하기) — 403, 404 */
export function getSession(sessionId: number) {
  return request<GameSession>({ method: 'GET', url: `/game/sessions/${sessionId}` })
}

/** 짧은 대화 응답 — 409 INVALID_STATUS (CHAT 단계가 아닐 때) */
export function answerTurn(sessionId: number, body: GameAnswerRequest) {
  return request<GameAnswerResponse>({
    method: 'POST',
    url: `/game/sessions/${sessionId}/answers`,
    data: body,
  })
}

/** 마무리 선택: 영상편지로 가거나(READY) 끝내기(DONE) */
export function chooseClosing(sessionId: number, body: GameClosingRequest) {
  return request<GameClosingResponse>({
    method: 'POST',
    url: `/game/sessions/${sessionId}/closing`,
    data: body,
    timeout: AI_TIMEOUT_MS,
  })
}

/** 영상편지 코칭 음성 묶음. 친구마다 목소리가 달라 세션마다 새로 받는다 */
export function getCoachingPack(sessionId: number) {
  return request<FeedbackAudio[]>({
    method: 'GET',
    url: `/game/sessions/${sessionId}/coaching-pack`,
    timeout: AI_TIMEOUT_MS,
  })
}

/**
 * 영상편지 1회 제출 (multipart: metadata JSON + audio WebM)
 * 무응답(NO_RESPONSE)이면 audio 없이 보낸다. 원본 영상은 보내지 않는다 (NF1305).
 * 413 PAYLOAD_TOO_LARGE (10MB 초과)
 */
function audioFilename(mimeType: string): string {
  const lower = mimeType.toLowerCase()
  if (lower.includes('mp4') || lower.includes('m4a')) return 'voice.mp4'
  if (lower.includes('ogg')) return 'voice.ogg'
  if (lower.includes('wav')) return 'voice.wav'
  if (lower.includes('mpeg') || lower.includes('mp3')) return 'voice.mp3'
  return 'voice.webm'
}

export function submitVideoLetter(sessionId: number, metadata: VideoLetterMetadata, audio?: Blob) {
  const form = new FormData()
  form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }))
  if (audio) {
    form.append('audio', audio, audioFilename(audio.type))
  }
  return request<VideoLetterResult>({
    method: 'POST',
    url: `/game/sessions/${sessionId}/video-letters`,
    data: form,
    timeout: AI_TIMEOUT_MS,
  })
}

/** 학습 세션 종료 (DONE). 서버가 이어서 리포트를 만든다 */
export function finishSession(sessionId: number) {
  return request<GameClosingResponse>({ method: 'POST', url: `/game/sessions/${sessionId}/finish` })
}
