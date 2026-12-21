// useVideoLetterAi.js (onestep-ai af6c000) 중 이 프로젝트에서 쓰는 부분의 타입
import type { ClientEmotion, ClientException, ExpressionCue, NpcSide } from './types.js'

export type TurnState =
  | 'IDLE'
  | 'CALIBRATING'
  | 'LISTENING'
  | 'SPEAKING'
  | 'EVALUATING'
  | 'FEEDBACK'
  | 'ENDED'

/** 한 번의 말하기(또는 무응답) 구간을 요약한 측정값 */
export interface TurnMetrics {
  detectedEmotion: ClientEmotion | null
  confidence: number
  peakConfidence: number
  /** 0~100 */
  targetMatchRatio: number
  targetMatchedDurationMs: number
  /** 0~100 */
  eyeContactRatio: number
  /** 0~100 */
  facePresenceRatio: number
  emotionScores: Partial<Record<ClientEmotion, number>>
  isExpressionOk: boolean
  expressionCue: ExpressionCue
  exceptionType: ClientException | null
  speechStartLatencyMs?: number | null
  speechDurationMs?: number | null
  lowVolumeDetected?: boolean
}

export interface TurnPayload {
  metrics: TurnMetrics
  audioBlob: Blob | null
}

/** 매 프레임 실시간 값. 참고용이며 최종 판정이 아니다 */
export interface FrameMetrics {
  faceDetected: boolean
  noFaceAlert?: boolean
  detectedEmotion?: ClientEmotion | null
  confidence?: number
  isLookingAtNpc?: boolean
  isExpressionOk?: boolean
  expressionCue?: ExpressionCue
}

/** 콜백이 돌려주는 값. finished 가 true 면 통화를 끝내고, false 면 다음 시도를 듣는다 */
export interface AttemptOutcome {
  finished: boolean
}

export interface HandsFreeOptions {
  videoElement: HTMLVideoElement
  audioStream?: MediaStream | null
  commLevel?: 1 | 2 | 3
  targetEmotion?: ClientEmotion
  npcSide?: NpcSide
  mirrorX?: boolean
  continuous?: boolean
  coachingPack?: FeedbackClip[] | null
  liveVoiceCoaching?: boolean
  liveCoachingHoldMs?: number
  liveCoachingCooldownMs?: number
  liveCoachingMaxPerTurn?: number
  liveCoachingVolume?: number
  fallbackToSpeechSynthesis?: boolean
  onFrame?: ((metrics: FrameMetrics) => void) | null
  onVolume?: ((level: number) => void) | null
  onSpeechStarted?: (() => void) | null
  onAutoSpeechEnded?: ((payload: TurnPayload) => Promise<AttemptOutcome> | AttemptOutcome) | null
  onNoResponse?: ((metrics: TurnMetrics) => Promise<AttemptOutcome> | AttemptOutcome) | null
  onTurnStateChange?: ((state: TurnState) => void) | null
}

export interface FeedbackClip {
  kind?: string
  text?: string
  audioBase64: string | null
  mimeType?: string
}

export interface PlayAudioOptions {
  fallbackToSpeechSynthesis?: boolean
}

export interface SpeakFeedbackOptions {
  volume?: number
  fallbackToSpeechSynthesis?: boolean
  force?: boolean
}

export interface PreloadOptions {
  wasmPath?: string
  modelAssetPath?: string
  delegate?: 'GPU' | 'CPU'
}

export interface VideoLetterAi {
  preloadFaceLandmarker(options?: PreloadOptions): Promise<unknown>
  startHandsFreeSession(options: HandsFreeOptions): Promise<void>
  /** 통화를 멈춘다. 카메라·마이크는 끄지 않으므로 화면에서 트랙을 멈춰야 한다 */
  stopCall(): Promise<TurnPayload>
  /** NPC 음성 재생 중에는 아이 말로 오인하지 않게 VAD 를 멈춘다. 음량은 0.5 이하로 제한된다 */
  playFeedbackAudioSequence(
    clips: FeedbackClip[] | FeedbackClip,
    volume?: number,
    options?: PlayAudioOptions,
  ): Promise<void>
  setCoachingPack(clips: FeedbackClip[]): void
  speakFeedback(textOrCue: string, options?: SpeakFeedbackOptions): Promise<boolean>
  stopFeedbackAudio(): void
  setNpcSpeaking(speaking: boolean): void
  isRunning(): boolean
  getTurnState(): TurnState
}

export declare function preloadFaceLandmarker(options?: PreloadOptions): Promise<unknown>
export declare function useVideoLetterAi(): VideoLetterAi
