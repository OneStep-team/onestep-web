/**
 * 통화 중 아이가 보고 따라 할 표정·눈맞춤 표시 (SCR-SES-003).
 * - 매 프레임 값은 튀므로 천천히 오르고 더 천천히 내려가게 다듬어 0~5칸으로 바꾼다.
 * - 표정이 GOOD_LEVEL 이상이 되는 것은 실시간 판정(isExpressionOk)과 같은 기준일 때뿐이다.
 *   그래도 말까지 함께 보는 최종 판정은 서버가 하므로 "성공"이라고 쓰지 않는다.
 * - 도움말은 한 번에 하나만, 잠깐 스친 표정에는 바뀌지 않게 보여 준다. 말하는 동안에는 얼굴이 안 보일 때만 알린다.
 */
import type { ExpressionCue } from './client/types.js'
import type { FrameMetrics, TurnState } from './client/useVideoLetterAi.js'
import type { Emotion } from '../types/topic'

export const MAX_LEVEL = 5
/** 이 칸부터 "잘 맞음"으로 보여 준다 */
export const GOOD_LEVEL = 4

export type GuideTip = 'NONE' | 'FACE' | 'EYE' | Exclude<ExpressionCue, 'NONE' | 'FACE_NOT_VISIBLE'>

export interface LiveGuide {
  /** 정답 표정과 비슷한 정도 0~5 */
  expression: number
  /** 최근에 친구를 바라본 정도 0~5 */
  eye: number
  tip: GuideTip
}

export const EMPTY_GUIDE: LiveGuide = { expression: 0, eye: 0, tip: 'NONE' }

/** 다듬는 빠르기(ms). 클수록 천천히 변한다 */
const RISE_MS = 500
/** 말할 때 입이 움직여도 바로 떨어지지 않게 더 천천히 내린다 */
const FALL_MS = 1500
/** 한동안 프레임이 없었을 때 한 번에 튀지 않게 */
const MAX_FRAME_GAP_MS = 250
/** 같은 도움말이 이만큼 이어져야 보여 준다 / 필요 없어진 뒤 이만큼 지나면 지운다 */
const TIP_SHOW_MS = 1500
const TIP_HIDE_MS = 600
/** 목표가 아닐 때 채울 수 있는 최대치 (GOOD_LEVEL 에 닿지 않는다) */
const UNMATCHED_MAX = 0.66
/** 감정으로 인정되는 최소 점수 (emotionClassifier 의 무표정 보정 기준) */
const ACTIVE_SCORE = 0.3

/** 한 프레임이 정답 표정과 얼마나 비슷한지 0~1 */
export function expressionCloseness(frame: FrameMetrics, target: Emotion) {
  if (!frame.faceDetected) {
    return 0
  }
  const scores = frame.emotionScores ?? {}
  const score = scores[target] ?? 0
  if (frame.isExpressionOk) {
    return 0.8 + 0.2 * clamp01((score - ACTIVE_SCORE) / ACTIVE_SCORE)
  }
  // 다른 표정이 더 뚜렷하면 그 점수를 넘어야 하므로 그만큼 덜 채운다
  const others = Object.entries(scores).map(([key, value]) => (key === target ? 0 : value))
  return UNMATCHED_MAX * clamp01(score / Math.max(ACTIVE_SCORE, ...others))
}

export function createLiveGuide(target: () => Emotion) {
  let expression = 0
  let eye = 0
  let last: number | null = null
  let guide = EMPTY_GUIDE
  let pending: GuideTip = 'NONE'
  let pendingSince = 0
  /** 도움말의 종류(표정·눈맞춤·얼굴)가 정해진 때. 표정 안내끼리 오갈 때는 다시 재지 않는다 */
  let kindSince = 0

  function nextTip(wanted: GuideTip, now: number): GuideTip {
    if (kindOf(wanted) !== kindOf(pending)) {
      kindSince = now
    }
    if (wanted !== pending) {
      pending = wanted
      pendingSince = now
    }
    // 얼굴이 2초 동안 안 보였을 때만 오는 알림이라 바로 보여 준다
    if (wanted === 'FACE' || wanted === guide.tip) {
      return wanted
    }
    // 이미 표정을 안내하고 있으면 새 안내가 이어질 때만 문구를 바꾼다
    if (kindOf(wanted) === kindOf(guide.tip)) {
      return now - pendingSince >= TIP_SHOW_MS ? wanted : guide.tip
    }
    if (now - kindSince >= (wanted === 'NONE' ? TIP_HIDE_MS : TIP_SHOW_MS)) {
      return wanted
    }
    // 얼굴이 다시 보이면 얼굴 안내는 곧바로 지운다
    return guide.tip === 'FACE' ? 'NONE' : guide.tip
  }

  function pickTip(frame: FrameMetrics, turn: TurnState, levels: Omit<LiveGuide, 'tip'>): GuideTip {
    if (!frame.faceDetected) {
      // 인식이 한두 프레임 끊긴 것이면 하던 안내를 이어 간다
      return frame.noFaceAlert ? 'FACE' : pending
    }
    if (turn !== 'LISTENING') {
      return 'NONE'
    }
    const cue = frame.expressionCue
    if (levels.expression < GOOD_LEVEL && cue && cue !== 'NONE' && cue !== 'FACE_NOT_VISIBLE') {
      return cue
    }
    return levels.eye <= 2 && frame.isLookingAtNpc === false ? 'EYE' : 'NONE'
  }

  return {
    /** 새 프레임을 반영한다. 보이는 값이 그대로면 같은 객체를 돌려준다 */
    update(frame: FrameMetrics, turn: TurnState, now: number): LiveGuide {
      const dt = last === null ? 0 : Math.min(MAX_FRAME_GAP_MS, Math.max(0, now - last))
      last = now
      // 친구가 생각하거나 말하는 동안은 재지 않는 시간이라 마지막 모습을 그대로 둔다
      if (turn !== 'LISTENING' && turn !== 'SPEAKING') {
        pending = 'NONE'
        if (guide.tip !== 'NONE') {
          guide = { ...guide, tip: 'NONE' }
        }
        return guide
      }
      expression = approach(expression, expressionCloseness(frame, target()), dt)
      eye = approach(eye, frame.faceDetected && frame.isLookingAtNpc ? 1 : 0, dt)
      const levels = {
        expression: toLevel(expression, guide.expression),
        eye: toLevel(eye, guide.eye),
      }

      const tip = nextTip(pickTip(frame, turn, levels), now)

      if (levels.expression !== guide.expression || levels.eye !== guide.eye || tip !== guide.tip) {
        guide = { ...levels, tip }
      }
      return guide
    },
  }
}

function kindOf(tip: GuideTip) {
  return tip === 'NONE' || tip === 'FACE' || tip === 'EYE' ? tip : 'EXPRESSION'
}

function approach(from: number, to: number, dt: number) {
  return from + (to - from) * (1 - Math.exp(-dt / (to > from ? RISE_MS : FALL_MS)))
}

/** 경계에서 칸이 깜빡이지 않게 켜는 값과 끄는 값을 다르게 둔다 */
function toLevel(value: number, current: number) {
  let level = current
  while (level < MAX_LEVEL && value >= (level + 1) / MAX_LEVEL - 0.04) {
    level += 1
  }
  while (level > 0 && value < level / MAX_LEVEL - 0.12) {
    level -= 1
  }
  return level
}

function clamp01(value: number) {
  return Math.max(0, Math.min(1, value))
}
