// 보호자 화면에서 함께 쓰는 표시용 값
import type { Emotion, PlaceCode } from '@/types/topic'

/** 친구의 감정 (시안 20: 기쁨) */
export const EMOTION_LABELS: Record<Emotion, string> = {
  HAPPY: '기쁨',
  SAD: '슬픔',
  ANGRY: '화남',
  SURPRISED: '놀람',
  NEUTRAL: '평온',
}

export const EMOTIONS = Object.keys(EMOTION_LABELS) as Emotion[]

/**
 * 목표 기술 선택지. 서버는 100자 이내 자유 문자열이라, 기본 주제(시드)에 쓰인 값을 모아 둔다.
 * 수정할 주제의 값이 목록에 없으면 화면에서 선택지에 덧붙인다.
 */
export const TARGET_SKILLS = [
  '감정 읽기',
  '감정 공감',
  '위로하기',
  '축하하기',
  '공감하기',
  '함께 화내주기',
  '놀람 반응하기',
  '차례 기다리기',
  '정중한 거절',
  '인사하기',
] as const

/** 장소마다 만나는 친구 (서버 places ↔ NPC modelKey) */
export const PLACE_NPC: Record<PlaceCode, string> = {
  PLAYGROUND: 'npc_minsu',
  BAKERY: 'npc_jiyu',
}

/** 장소 이름으로 친구를 찾는다 (주제 목록·리포트에는 장소 이름만 온다) */
export function npcOfPlaceName(placeName: string | null | undefined) {
  if (!placeName) {
    return null
  }
  if (placeName.includes('놀이터')) {
    return PLACE_NPC.PLAYGROUND
  }
  if (placeName.includes('빵집')) {
    return PLACE_NPC.BAKERY
  }
  return null
}

/** "12월 8일 – 14일" 처럼 이번 주(월~일) 기간 */
export function weekRangeLabel(today = new Date()) {
  const monday = new Date(today)
  monday.setDate(today.getDate() - ((today.getDay() + 6) % 7))
  const sunday = new Date(monday)
  sunday.setDate(monday.getDate() + 6)
  const first = `${monday.getMonth() + 1}월 ${monday.getDate()}일`
  const last =
    sunday.getMonth() === monday.getMonth()
      ? `${sunday.getDate()}일`
      : `${sunday.getMonth() + 1}월 ${sunday.getDate()}일`
  return `${first} – ${last}`
}

/** ISO 시각을 "12월 8일 오후 3:20" 으로 */
export function dateTimeLabel(iso: string) {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) {
    return ''
  }
  return date.toLocaleString('ko-KR', {
    month: 'long',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

/** 의사소통 수준 (회원가입과 같은 설명) */
export const COMM_LEVEL_LABELS: Record<1 | 2 | 3, string> = {
  1: '1단계 · 단어나 그림으로 표현해요',
  2: '2단계 · 짧은 문장으로 말해요',
  3: '3단계 · 대화하며 이유도 설명해요',
}
