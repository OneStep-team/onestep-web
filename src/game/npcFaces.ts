// 대화·영상편지 화면의 친구 얼굴 (감정 5가지). 서버 modelKey(npc_minsu) 와 감정(HAPPY) 으로 고른다.
import type { Emotion } from '@/types/topic'

const FACES = import.meta.glob<string>('@/assets/images/character/faces/*.webp', {
  eager: true,
  import: 'default',
})

/** modelKey 를 모르면 null. 감정 그림이 없으면 무표정(NEUTRAL)으로 */
export function npcFace(modelKey: string | null | undefined, emotion: Emotion | null | undefined) {
  if (!modelKey) {
    return null
  }
  const name = modelKey.replace(/^npc_/, '')
  const pick = (key: string) =>
    FACES[`/src/assets/images/character/faces/${name}-${key.toLowerCase()}.webp`]
  return pick(emotion ?? 'NEUTRAL') ?? pick('NEUTRAL') ?? null
}
