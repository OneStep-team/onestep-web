import assert from 'node:assert/strict'
import { test } from 'node:test'

import { classifyBlendshapes } from '../src/mediapipe/client/emotionClassifier.js'
import { createSessionTracker } from '../src/mediapipe/client/eyeContactTracker.js'
import type { FrameMetrics } from '../src/mediapipe/client/useVideoLetterAi.js'
import {
  createLiveGuide,
  expressionCloseness,
  GOOD_LEVEL,
  type LiveGuide,
} from '../src/mediapipe/liveGuide.ts'
import type { Emotion } from '../src/types/topic.ts'

const smile = (score: number) => [
  { categoryName: 'mouthSmileLeft', score },
  { categoryName: 'mouthSmileRight', score },
]

function run(
  guide: ReturnType<typeof createLiveGuide>,
  frame: FrameMetrics,
  from: number,
  ms: number,
) {
  const seen: LiveGuide[] = []
  for (let t = from; t <= from + ms; t += 33) {
    seen.push(guide.update(frame, 'LISTENING', t))
  }
  return seen
}

const face = (extra: Partial<FrameMetrics>): FrameMetrics => ({
  faceDetected: true,
  isLookingAtNpc: true,
  expressionCue: 'NONE',
  ...extra,
})

test('초록 칸은 실제 표정 판정(isExpressionOk)과 같을 때만 켜진다', () => {
  const tracker = createSessionTracker({ targetEmotion: 'HAPPY' })
  for (let score = 0; score <= 1; score += 0.05) {
    tracker.reset()
    const frame = tracker.pushFrame({
      timestampMs: 0,
      faceDetected: true,
      blendshapes: smile(score),
      landmarks: null,
    } as never) as FrameMetrics
    const last = run(
      createLiveGuide(() => 'HAPPY'),
      frame,
      0,
      6000,
    ).at(-1)!
    assert.equal(last.expression >= GOOD_LEVEL, frame.isExpressionOk, `smile ${score}`)
  }
})

test('다른 표정이 뚜렷하면 목표 표정 칸이 적게 찬다', () => {
  const emotions: Emotion[] = ['SAD', 'ANGRY', 'SURPRISED', 'NEUTRAL']
  const { scores } = classifyBlendshapes(smile(0.9)) as { scores: FrameMetrics['emotionScores'] }
  for (const target of emotions) {
    assert.ok(
      expressionCloseness(face({ emotionScores: scores, isExpressionOk: false }), target) < 0.2,
    )
  }
})

test('눈맞춤은 바라보면 차고, 시선이 잠깐 튀어도 그대로다', () => {
  const guide = createLiveGuide(() => 'HAPPY')
  assert.equal(run(guide, face({}), 0, 3000).at(-1)!.eye, 5)
  assert.ok(run(guide, face({ isLookingAtNpc: false }), 3033, 200).at(-1)!.eye >= GOOD_LEVEL)
  assert.ok(run(guide, face({ isLookingAtNpc: false }), 3300, 5000).at(-1)!.eye <= 1)
})

test('경계값에서 흔들려도 칸이 깜빡이지 않는다', () => {
  const guide = createLiveGuide(() => 'HAPPY')
  const changes = new Set<LiveGuide>()
  for (let i = 0; i < 300; i += 1) {
    const frame = face({ isExpressionOk: false, emotionScores: { HAPPY: i % 2 ? 0.14 : 0.2 } })
    const next = guide.update(frame, 'LISTENING', i * 33)
    if (i > 150) changes.add(next)
  }
  assert.equal(changes.size, 1)
})

test('도움말은 이어질 때만 나오고, 말하는 중과 친구가 말하는 중에는 나오지 않는다', () => {
  const guide = createLiveGuide(() => 'HAPPY')
  const frame = face({ isExpressionOk: false, expressionCue: 'RAISE_MOUTH_CORNERS' })
  assert.equal(run(guide, frame, 0, 1200).at(-1)!.tip, 'NONE')
  assert.equal(run(guide, frame, 1233, 600).at(-1)!.tip, 'RAISE_MOUTH_CORNERS')
  const held = guide.update(frame, 'FEEDBACK', 2000)
  assert.equal(held.tip, 'NONE')
  assert.equal(held.eye, guide.update(face({ isLookingAtNpc: false }), 'EVALUATING', 9000).eye)
  for (let t = 9033; t < 13000; t += 33) {
    assert.equal(guide.update(frame, 'SPEAKING', t).tip, 'NONE')
  }
  assert.equal(
    guide.update({ faceDetected: false, noFaceAlert: true }, 'SPEAKING', 13000).tip,
    'FACE',
  )
})

test('얼굴이 다시 보이면 얼굴 안내를 바로 지우고, 인식이 잠깐 끊겨도 표정 안내는 이어진다', () => {
  const guide = createLiveGuide(() => 'HAPPY')
  assert.equal(guide.update({ faceDetected: false, noFaceAlert: true }, 'LISTENING', 0).tip, 'FACE')
  let tip = ''
  for (let i = 1; i < 90; i += 1) {
    // 다섯 프레임마다 인식이 끊기고, 표정 안내 두 가지가 번갈아 나온다
    const frame: FrameMetrics =
      i % 5 === 0
        ? { faceDetected: false, noFaceAlert: false }
        : face({
            isExpressionOk: false,
            expressionCue: i % 2 ? 'RAISE_MOUTH_CORNERS' : 'RELAX_FACE',
          })
    tip = guide.update(frame, 'LISTENING', i * 33).tip
    if (i === 1) assert.equal(tip, 'NONE')
  }
  assert.ok(tip === 'RAISE_MOUTH_CORNERS' || tip === 'RELAX_FACE')
})
