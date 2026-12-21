// 아동 학습 흐름(장소·날씨·학습 세션·짧은 대화·영상편지) 타입.
// onestep-server dev 233fc65 (PR #83, #86, #87, #90, #91) 의 /api/game/** DTO 를 옮겼다. MEMBER 토큰으로 호출한다.
import type { CommLevel } from './member'
import type { Emotion, PlaceCode } from './topic'

/** GET /api/game/weather */
export type WeatherType = 'SUNNY' | 'CLOUDY' | 'RAINY' | 'SNOWY'

/** 시간대 (브라우저 시각 + 서버 Open-Meteo isDay 조합) */
export type TimeOfDay = 'DAY' | 'SUNSET' | 'NIGHT'

export interface Weather {
  weatherType: WeatherType
  temperature: number | null
  regionName: string | null
  /** 동네 미설정·외부 API 실패로 기본값(맑음)을 돌려줬으면 true */
  isDefault: boolean
  /** Open-Meteo is_day (true: 낮, false: 밤, 미수신: null/undefined) */
  isDay?: boolean | null
}

/** GET /api/game/places 응답 항목: 장소와 그곳의 NPC. 주제는 세션을 시작할 때 서버가 고른다 */
export interface GamePlace {
  placeId: number
  code: PlaceCode
  name: string
  npc: GameNpc | null
}

export interface GameNpc {
  npcId: number
  name: string
  /** 캐릭터 에셋 키 (예: npc_minsu) */
  modelKey: string
}

/** 대화 턴 역할: 감정 읽기 → 상황 이해 → 반응 고르기 → 마무리 */
export type TurnRole = 'EMOTION' | 'SITUATION' | 'REACTION' | 'CLOSING'

export type ClosingChoice = 'VIDEO_LETTER' | 'QUIT'

export interface GameChoice {
  /** 1부터 센다 (실제 서버 응답 확인) */
  index: number
  text: string
  /** 서버가 이모지를 내려주지만 화면에는 쓰지 않는다 (디자인 원칙: 이모지 아이콘 금지) */
  emoji?: string
  /** CLOSING 턴의 선택지에만 있다 */
  closingChoice?: ClosingChoice
}

export interface GameTurn {
  turnNo: number
  turnRole: TurnRole
  npcLine: string
  choices: GameChoice[]
}

/** 의사소통 수준별 대기 시간. 서버가 계산해서 준다 */
export interface GameTimings {
  /** 정답 후 칭찬을 보여 주고 다음 턴으로 넘어가기까지 */
  dialogueTransitionDelayMs: number
  /** 영상편지: 말이 끝났다고 판단하는 침묵 길이 */
  vadSilenceEndMs: number
  /** 영상편지: 이 시간 동안 말이 없으면 NO_RESPONSE */
  noResponseThresholdMs: number
  preSpeechBufferMs: number
  minSpeechMs: number
}

/** POST /api/game/sessions 요청. 장소만 보내면 서버가 주제를 골라 바로 대화를 시작한다 */
export interface GameStartRequest {
  childId: number
  placeId: number
}

/** POST /api/game/sessions 응답 (201) */
export interface GameStartResponse {
  sessionId: number
  topicTitle: string
  /** 친구(NPC)의 감정. 대화 화면의 친구 표정으로 쓴다 */
  topicEmotion: Emotion
  commLevel: CommLevel
  turn: GameTurn
  timings: GameTimings
  /** AI 가 실패해 장소 기본 대본으로 대신했으면 true */
  isFallback: boolean
}

/** 학습 세션 단계 (ERD learning_sessions.status) */
export type SessionStatus = 'CHAT' | 'READY' | 'CALL' | 'DONE'

/** GET /api/game/sessions/{id}: 새로고침 후 이어 하기용 */
export interface GameSession {
  sessionId: number
  childId: number
  placeId: number
  npcName: string
  status: SessionStatus
  closingChoice: ClosingChoice | null
  topicTitle: string
  topicEmotion: Emotion
  commLevel: CommLevel
  turn: GameTurn | null
  timings: GameTimings
  /** 무응답·얼굴 미인식을 포함한 전체 제출 횟수 */
  videoLetterAttemptCount: number
  /** 남은 기회 (무응답·얼굴 미인식은 차감하지 않는다) */
  videoLetterRemainingChances: number
  videoLetterFinished: boolean
  isFallback: boolean
}

/** POST /api/game/sessions/{id}/answers 요청 */
export interface GameAnswerRequest {
  /** 1~3 */
  turnNo: number
  choiceIndex: number
  /** 직접 입력 (최대 255자, F1330). 있으면 서버가 안전 검사를 먼저 한다 */
  freeText?: string
  responseLatencyMs?: number
}

export type AnswerResult = 'CORRECT' | 'RETRY' | 'UNKNOWN' | 'BLOCKED'

/** POST /api/game/sessions/{id}/answers 응답. result 에 따라 채워지는 필드가 다르다 */
export interface GameAnswerResponse {
  result: AnswerResult
  /** CORRECT·RETRY·UNKNOWN */
  npcReaction?: string
  /** RETRY·UNKNOWN 2차 시도부터 true: 정답 선택지를 강조 */
  highlightCorrectChoice?: boolean
  correctChoiceIndex?: number
  /** CORRECT: 다음 턴 (마지막이면 CLOSING 턴) */
  nextTurn?: GameTurn
  transitionDelayMs?: number
  /** BLOCKED: 위험 발화 감지 시 안정 메시지 */
  stabilizingMessage?: string
}

/** POST /api/game/sessions/{id}/closing 요청 */
export interface GameClosingRequest {
  choice: ClosingChoice
}

/**
 * POST /api/game/sessions/{id}/closing, /finish 응답
 * QUIT → status DONE, VIDEO_LETTER → status READY 와 인사 음성
 */
export interface GameClosingResponse {
  status: SessionStatus
  greetingText?: string
  greetingAudioBase64?: string
  speechHintText?: string
  successText?: string
  audioMimeType?: string
}

/** 코칭 음성 (GET /api/game/sessions/{id}/coaching-pack 항목, 영상편지 응답의 feedbackAudios 항목) */
export interface FeedbackAudio {
  kind: string
  text: string
  audioBase64: string
  mimeType: string
}

/** 영상편지 예외: 얼굴 미검출, 무응답 (무응답이면 음성 파일을 보내지 않는다) */
export type VideoLetterException = 'NO_FACE' | 'NO_RESPONSE'

/**
 * POST /api/game/sessions/{id}/video-letters 의 metadata 파트.
 * 원본 영상은 보내지 않고 MediaPipe 측정값만 보낸다 (NF1305).
 */
export interface VideoLetterMetadata {
  detectedEmotion?: Emotion
  /** 0~1 */
  confidence?: number
  /** 0~1 */
  peakConfidence?: number
  /** 0~100 */
  targetMatchRatio?: number
  /** 0~100 */
  eyeContactRatio?: number
  isExpressionOk?: boolean
  expressionCue?: string
  exceptionType?: VideoLetterException
  speechStartLatencyMs?: number
  speechDurationMs?: number
  targetMatchedDurationMs?: number
  /** 0~100 */
  facePresenceRatio?: number
  lowVolumeDetected?: boolean
  emotionScores?: Partial<Record<Emotion, number>>
}

/**
 * 영상편지 판정 결과. 표정과 말이 둘 다 맞아야 성공(NONE)이다.
 * 하나만 맞았을 때 칭찬 문구가 정답처럼 보이지 않도록 이 값으로 문구를 고른다.
 */
export type VideoLetterFailureReason =
  | 'NONE'
  | 'EXPRESSION_MISMATCH'
  | 'SPEECH_MISMATCH'
  | 'BOTH_MISMATCH'
  | 'NO_FACE'
  | 'NO_RESPONSE'
  | 'SAFETY_BLOCKED'

/** POST /api/game/sessions/{id}/video-letters 응답 */
export interface VideoLetterResult {
  /** 무응답·얼굴 미인식을 포함한 전체 순번이라 3을 넘을 수 있다. 종료 판단에 쓰지 않는다 */
  attemptNo: number
  isSuccess: boolean
  /** 서버가 문자열로 내려주므로 모르는 값이 올 수 있다 */
  failureReason: VideoLetterFailureReason | (string & {}) | null
  npcReaction: string | null
  expressionCoachingText: string | null
  feedbackAudios: FeedbackAudio[]
  /** 2차 실패·NO_RESPONSE 일 때만 true: 모범 답안 표시 */
  showModelAnswer: boolean
  modelAnswerExpressionGuide: string | null
  modelAnswerSpeech: string | null
  playEndingAnimation: boolean
  isBlocked: boolean
  stabilizingMessage: string | null
  /** 남은 기회 (무응답·얼굴 미인식은 차감하지 않는다) */
  remainingChances: number
  /** 성공·차단·기회 소진 중 하나면 true. 종료는 이 값으로만 판단한다 */
  finished: boolean
}
