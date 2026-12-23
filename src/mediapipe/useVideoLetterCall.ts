/**
 * 영상편지 통화 (SCR-SES-003). mediapipe-client 를 감싸 서버 제출·종료·카메라 정리를 한곳에서 맡는다.
 * 프론트 전달사항 2 (12/20) 기준:
 * - 말이 끝나거나(onAutoSpeechEnded) 무응답(onNoResponse)이면 같은 handleAttempt 로 서버에 보내고,
 *   피드백 음성을 끝까지 들려준 뒤 서버의 finished 를 돌려준다. false 면 카메라를 켠 채 다음 시도를 듣는다.
 * - 종료는 finished 로만 판단한다 (attemptNo 는 무응답을 포함한 순번이라 3을 넘을 수 있다).
 * - 판정을 기다리거나 피드백을 재생하는 동안 카메라를 끄거나 영상을 숨기지 않는다.
 * - mediapipe-client 는 카메라·마이크를 끄지 않으므로 통화가 끝나면(finished, 그만하기, 화면 이탈) 여기서 끈다.
 * - 원본 영상은 서버로 보내지 않는다 (NF1305). 측정값과 말한 구간 음성만 보낸다.
 */
import { onBeforeUnmount, readonly, ref, shallowRef } from 'vue'

import { finishSession, getCoachingPack, getSession, submitVideoLetter } from '@/api/game'
import { isApiError } from '@/api/http'
import type { CommLevel } from '@/types/member'
import type { Emotion } from '@/types/topic'
import type { FeedbackAudio, VideoLetterMetadata, VideoLetterResult } from '@/types/game'

import { createLiveGuide, EMPTY_GUIDE, type LiveGuide } from './liveGuide'
import { endingOf, type CallEnding } from './messages'
import type {
  FrameMetrics,
  TurnMetrics,
  TurnState,
  VideoLetterAi,
} from './client/useVideoLetterAi.js'
import type { NpcSide } from './client/types.js'

/** 피드백 음성 음량 (NF1307: 0.5 이하) */
const FEEDBACK_VOLUME = 0.45
/** 말이 없거나 얼굴이 안 보이는 시도가 이만큼 이어지면 자리를 비운 것으로 보고 통화를 끝낸다 */
const MAX_AWAY_ATTEMPTS = 5
/** 체험 모드: 카메라 없이 이 간격으로 말한 것처럼 제출한다 */
const DEMO_ATTEMPT_MS = 4000
/** 체험 모드: 표정·눈맞춤 표시를 예시로 움직이는 간격 */
const DEMO_FRAME_MS = 100

/** 체험 모드에서 보내는 측정값 (서버로 가지 않고 체험 응답이 돌아온다) */
const DEMO_METRICS: TurnMetrics = {
  detectedEmotion: 'HAPPY',
  confidence: 0.8,
  peakConfidence: 0.9,
  targetMatchRatio: 70,
  targetMatchedDurationMs: 1500,
  eyeContactRatio: 80,
  facePresenceRatio: 100,
  emotionScores: {},
  isExpressionOk: true,
  expressionCue: 'NONE',
  exceptionType: null,
}

export type CallPhase =
  /** 카메라 권한·얼굴 인식 모델 준비 */
  | 'preparing'
  /** 통화 중 (듣기·말하기·판정·피드백은 turnState 로 구분) */
  | 'calling'
  /** 성공·차단·기회 소진으로 끝남 */
  | 'finished'
  /** 그만하기로 끝남 */
  | 'stopped'
  /** 카메라를 쓸 수 없음 */
  | 'unavailable'

export interface VideoLetterCallOptions {
  sessionId: number
  commLevel: CommLevel
  targetEmotion: Emotion
  /** 아이 화면 기준 친구가 있는 쪽 (눈맞춤 판정). 위아래로 나눈 화면이면 TOP */
  npcSide?: NpcSide
}

/** 서버 metadata 파트로 보낼 값만 고른다 */
function toMetadata(metrics: TurnMetrics): VideoLetterMetadata {
  const metadata: VideoLetterMetadata = {
    confidence: metrics.confidence,
    peakConfidence: metrics.peakConfidence,
    targetMatchRatio: metrics.targetMatchRatio,
    eyeContactRatio: metrics.eyeContactRatio,
    isExpressionOk: metrics.isExpressionOk,
    expressionCue: metrics.expressionCue,
    targetMatchedDurationMs: Math.round(metrics.targetMatchedDurationMs),
    facePresenceRatio: metrics.facePresenceRatio,
    emotionScores: metrics.emotionScores,
  }
  if (metrics.detectedEmotion) {
    metadata.detectedEmotion = metrics.detectedEmotion
  }
  if (metrics.exceptionType) {
    metadata.exceptionType = metrics.exceptionType
  }
  if (typeof metrics.speechStartLatencyMs === 'number') {
    metadata.speechStartLatencyMs = Math.round(metrics.speechStartLatencyMs)
  }
  if (typeof metrics.speechDurationMs === 'number') {
    metadata.speechDurationMs = Math.round(metrics.speechDurationMs)
  }
  if (typeof metrics.lowVolumeDetected === 'boolean') {
    metadata.lowVolumeDetected = metrics.lowVolumeDetected
  }
  return metadata
}

export function useVideoLetterCall(options: VideoLetterCallOptions) {
  const phase = ref<CallPhase>('preparing')
  const turnState = ref<TurnState>('IDLE')
  /** 가장 최근 시도의 서버 응답 */
  const lastResult = shallowRef<VideoLetterResult | null>(null)
  const remainingChances = ref<number | null>(null)
  const ending = ref<CallEnding | null>(null)
  /** 아이가 보고 따라 할 표정·눈맞춤 정도. 참고용이며 "성공"으로 보여 주지 않는다 */
  const guide = shallowRef<LiveGuide>(EMPTY_GUIDE)
  const liveGuide = createLiveGuide(() => options.targetEmotion)
  const volume = ref(0)
  /** 제출 실패 등 화면에 잠깐 보여 줄 안내 */
  const notice = ref('')
  /** 세션 종료(연습 기록 저장)가 실패함. 완료 화면에서 다시 저장할 수 있다 */
  const saveFailed = ref(false)

  let ai: VideoLetterAi | null = null
  let stream: MediaStream | null = null
  let finishRequested = false
  let awayAttempts = 0
  let disposed = false
  let demoTimer: number | undefined
  let demoFrameTimer: number | undefined
  let coachingPack: Promise<FeedbackAudio[]> | null = null

  /**
   * 통화 중 바로 들려줄 음성(친구 목소리의 표정 코칭, 안내 목소리의 얼굴 위치 안내)을 미리 받는다.
   * 처음 만들 때 몇 초 걸리므로 준비 화면에서 부른다. 못 받으면 화면 글자로만 안내한다.
   */
  function prepareVoices() {
    coachingPack ??= getCoachingPack(options.sessionId).catch(() => [])
    return coachingPack
  }

  function stopTracks() {
    stream?.getTracks().forEach((track) => track.stop())
    stream = null
  }

  /** 서버 세션을 끝낸다 (리포트 생성 시작). 여러 경로에서 불려도 한 번만 보낸다 */
  async function requestFinish() {
    if (finishRequested) {
      return
    }
    finishRequested = true
    try {
      await finishSession(options.sessionId)
      saveFailed.value = false
    } catch {
      finishRequested = false
      saveFailed.value = true
    }
  }

  /** 시도 처리 중에 통화를 끝낸다. 이어서 { finished: true } 를 돌려주면 client 가 듣기를 멈춘다 */
  async function endCall(end: CallEnding | null) {
    ending.value = end
    phase.value = end ? 'finished' : 'stopped'
    window.clearInterval(demoFrameTimer)
    stopTracks()
    await requestFinish()
    return { finished: true }
  }

  /** 응답을 못 받은 사이 서버에서 이미 끝난 세션인지 확인한다 */
  async function isAlreadyFinished(error: unknown) {
    if (!isApiError(error) || error.code !== 'INVALID_STATUS') {
      return false
    }
    const session = await getSession(options.sessionId).catch(() => null)
    return session?.status === 'DONE' || session?.videoLetterFinished === true
  }

  async function handleAttempt(metrics: TurnMetrics, audio: Blob | null) {
    if (disposed) {
      return { finished: true }
    }
    notice.value = ''
    let result: VideoLetterResult
    try {
      result = await submitVideoLetter(options.sessionId, toMetadata(metrics), audio ?? undefined)
    } catch (error) {
      if (await isAlreadyFinished(error)) {
        return endCall(null)
      }
      awayAttempts = audio ? 0 : awayAttempts + 1
      if (awayAttempts >= MAX_AWAY_ATTEMPTS) {
        return endCall('AWAY')
      }
      // 제출이 실패해도 통화는 이어 간다. 다음 시도를 다시 듣는다
      notice.value =
        isApiError(error) && error.code === 'NETWORK_ERROR'
          ? '서버에 연결할 수 없어요. 한 번 더 말해 볼까요?'
          : '잠깐 문제가 생겼어요. 한 번 더 말해 볼까요?'
      return { finished: false }
    }
    if (disposed) {
      return { finished: true }
    }
    lastResult.value = result
    remainingChances.value = result.remainingChances

    if (!result.isBlocked && result.feedbackAudios.length > 0) {
      await speak(result.feedbackAudios)
    }
    if (result.finished) {
      return endCall(endingOf(result))
    }
    const away = result.failureReason === 'NO_FACE' || result.failureReason === 'NO_RESPONSE'
    awayAttempts = away ? awayAttempts + 1 : 0
    return awayAttempts >= MAX_AWAY_ATTEMPTS ? endCall('AWAY') : { finished: false }
  }

  /** 친구 음성을 끝까지 들려준다. 통화 중에는 그동안 아이 말로 오인하지 않게 VAD 를 멈춘다 */
  async function speak(clips: FeedbackAudio[]) {
    if (ai) {
      await ai.playFeedbackAudioSequence(clips, FEEDBACK_VOLUME)
      return
    }
    for (const clip of clips) {
      await new Promise<void>((resolve) => {
        const audio = new Audio(`data:${clip.mimeType || 'audio/mpeg'};base64,${clip.audioBase64}`)
        audio.volume = FEEDBACK_VOLUME
        audio.onended = () => resolve()
        audio.onerror = () => resolve()
        audio.play().catch(() => resolve())
      })
    }
  }

  function showFrame(frame: FrameMetrics) {
    guide.value = liveGuide.update(frame, turnState.value, performance.now())
  }

  /** 체험 모드의 예시: 첫 시도에서는 표정이 조금 모자라고, 결과를 들은 뒤 정답 표정에 가까워진다 */
  function playDemoFrames() {
    let score = 0
    demoFrameTimer = window.setInterval(() => {
      score = Math.min(lastResult.value ? 0.7 : 0.2, score + 0.02)
      showFrame({
        faceDetected: true,
        emotionScores: { [options.targetEmotion]: score },
        isLookingAtNpc: true,
        isExpressionOk: score >= 0.35,
        expressionCue: 'NONE',
      })
    }, DEMO_FRAME_MS)
  }

  /** 체험 모드: 카메라를 켜지 않고, 몇 초마다 말한 것처럼 제출해 화면 흐름을 보여 준다 */
  function startDemo() {
    phase.value = 'calling'
    turnState.value = 'LISTENING'
    const tick = () => {
      demoTimer = window.setTimeout(async () => {
        if (disposed || phase.value !== 'calling') {
          return
        }
        turnState.value = 'EVALUATING'
        const { finished } = await handleAttempt(DEMO_METRICS, new Blob(['demo']))
        if (!finished && phase.value === 'calling') {
          turnState.value = 'LISTENING'
          tick()
        }
      }, DEMO_ATTEMPT_MS)
    }
    tick()
    playDemoFrames()
  }

  /** 카메라·마이크를 켜고 통화를 시작한다 */
  async function start(videoElement: HTMLVideoElement) {
    phase.value = 'preparing'
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
        audio: { echoCancellation: true, noiseSuppression: true },
      })
    } catch {
      phase.value = 'unavailable'
      return
    }
    if (disposed) {
      stopTracks()
      return
    }
    videoElement.srcObject = stream
    videoElement.muted = true
    await videoElement.play().catch(() => undefined)

    // 얼굴 인식 모델(수 MB)은 이 화면에서만 불러온다
    const client = await import('./client/useVideoLetterAi.js')
    ai = client.useVideoLetterAi()
    try {
      await ai.preloadFaceLandmarker({
        wasmPath: `${import.meta.env.BASE_URL}wasm`,
      })
    } catch {
      phase.value = 'unavailable'
      stopTracks()
      return
    }
    if (disposed) {
      stopTracks()
      return
    }
    // NF1305: 녹음·업로드에는 오디오 트랙만 넘겨 원본 영상이 서버로 나가지 않게 한다
    const audioTracks = stream.getAudioTracks()
    const audioOnlyStream = audioTracks.length > 0 ? new MediaStream(audioTracks) : null
    phase.value = 'calling'
    const current = ai
    void prepareVoices().then((clips) => current.setCoachingPack(clips))
    await ai.startHandsFreeSession({
      videoElement,
      audioStream: audioOnlyStream,
      commLevel: options.commLevel,
      targetEmotion: options.targetEmotion,
      npcSide: options.npcSide ?? 'LEFT',
      continuous: true,
      onTurnStateChange: (state) => {
        turnState.value = state
      },
      onFrame: showFrame,
      onVolume: (level) => {
        volume.value = level
      },
      onAutoSpeechEnded: ({ metrics, audioBlob }) => handleAttempt(metrics, audioBlob),
      onNoResponse: (metrics) => handleAttempt(metrics, null),
    })
  }

  /** 그만하기: 통화 중지 → 카메라·마이크 끄기 → 세션 종료(리포트 생성) */
  async function stop() {
    if (phase.value === 'finished' || phase.value === 'stopped') {
      return
    }
    phase.value = 'stopped'
    window.clearTimeout(demoTimer)
    window.clearInterval(demoFrameTimer)
    await ai?.stopCall().catch(() => undefined)
    stopTracks()
    await requestFinish()
  }

  /** 화면을 떠날 때: 통화와 카메라만 정리한다 (세션 종료는 그만하기·finished 에서만) */
  function dispose() {
    disposed = true
    window.clearTimeout(demoTimer)
    window.clearInterval(demoFrameTimer)
    void ai?.stopCall().catch(() => undefined)
    stopTracks()
  }

  onBeforeUnmount(dispose)

  return {
    phase: readonly(phase),
    turnState: readonly(turnState),
    lastResult,
    remainingChances: readonly(remainingChances),
    ending: readonly(ending),
    guide,
    volume: readonly(volume),
    notice: readonly(notice),
    saveFailed: readonly(saveFailed),
    save: requestFinish,
    prepareVoices,
    start,
    startDemo,
    speak,
    stop,
    dispose,
  }
}
