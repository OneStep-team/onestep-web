// 영상편지 판정 문구 (프론트 전달사항 2, 4번). "틀렸다"는 표현은 쓰지 않는다.
import type { VideoLetterResult } from '@/types/game'
import type { Emotion } from '@/types/topic'

import type { GuideTip } from './liveGuide'

/** 통화 중 표정 표시의 이름 */
export const TARGET_EXPRESSION_LABELS: Record<Emotion, string> = {
  HAPPY: '기쁜 표정',
  SAD: '슬픈 표정',
  ANGRY: '화난 표정',
  SURPRISED: '놀란 표정',
  NEUTRAL: '편안한 표정',
}

const TIP_MESSAGES: Record<Exclude<GuideTip, 'EYE'>, string> = {
  NONE: '',
  FACE: '얼굴이 화면에 보이게 해 주세요',
  RAISE_MOUTH_CORNERS: '입꼬리를 살짝 올려 볼까요?',
  SOFTEN_BROWS_AND_MOUTH: '입꼬리를 살짝 내려 볼까요?',
  FURROW_BROWS: '눈썹을 살짝 찡그려 볼까요?',
  OPEN_EYES_AND_MOUTH: '눈을 크게 뜨고 입을 벌려 볼까요?',
  RELAX_FACE: '얼굴에 힘을 살짝 빼 볼까요?',
}

/** 통화 중 표정·눈맞춤 도움말 한 줄 */
export function tipMessage(tip: GuideTip, npcName: string) {
  return tip === 'EYE' ? `${npcName} 얼굴을 한번 볼까요?` : TIP_MESSAGES[tip]
}

const FAILURE_MESSAGES: Record<string, string> = {
  NONE: '마음이 잘 전해졌어요!',
  EXPRESSION_MISMATCH: '말은 잘했어요. 표정을 한 번 더 해 볼까요?',
  SPEECH_MISMATCH: '표정은 잘했어요. 말을 한 번 더 해 볼까요?',
  BOTH_MISMATCH: '표정과 말을 같이 해 볼까요?',
  NO_FACE: '얼굴이 화면에 보이게 해 주세요',
  NO_RESPONSE: '편하게 한 문장만 말해 볼까요?',
}

const FALLBACK_MESSAGE = '한 번 더 해 볼까요?'

/** 한 번의 시도 결과 아래에 보여 줄 문구 */
export function attemptMessage(result: VideoLetterResult) {
  if (result.isBlocked || result.failureReason === 'SAFETY_BLOCKED') {
    return result.stabilizingMessage ?? '잠깐 쉬었다가 다시 이야기해요.'
  }
  if (result.isSuccess) {
    return FAILURE_MESSAGES.NONE ?? FALLBACK_MESSAGE
  }
  return (result.failureReason && FAILURE_MESSAGES[result.failureReason]) || FALLBACK_MESSAGE
}

/** 통화가 끝난 이유. finished 일 때만 쓴다 */
export type CallEnding = 'SUCCESS' | 'BLOCKED' | 'OUT_OF_CHANCES' | 'AWAY'

export function endingOf(result: VideoLetterResult): CallEnding {
  if (result.isSuccess) {
    return 'SUCCESS'
  }
  return result.isBlocked ? 'BLOCKED' : 'OUT_OF_CHANCES'
}

export const OUT_OF_CHANCES_MESSAGE = '오늘도 용기 내서 말해 줘서 고마워요. 다음에 또 만나요!'
