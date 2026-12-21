/** 5감정 (ERD practice_topics.npc_emotion) */
export type Emotion = 'HAPPY' | 'SAD' | 'ANGRY' | 'SURPRISED' | 'NEUTRAL'

/** 장소 코드 (ERD places.code, 3D 오브젝트 매칭용) */
export type PlaceCode = 'PLAYGROUND' | 'BAKERY'

/** GET /api/places 응답 항목 */
export interface Place {
  placeId: number
  code: PlaceCode
  name: string
  npcName: string
}

/** GET /api/topics 응답 항목 (기본 + 본인이 만든 주제) */
export interface TopicSummary {
  topicId: number
  title: string
  placeName: string
  npcEmotion: Emotion
  targetSkill: string
  isDefault: boolean
  /** 기본 연습 주제는 null */
  authorName: string | null
}

/** GET/PUT /api/topics/{topicId} 응답 */
export interface TopicDetail {
  topicId: number
  title: string
  place: {
    placeId: number
    name: string
  }
  npcEmotion: Emotion
  situation: string | null
  targetSkill: string
  difficulty: number | null
  isDefault: boolean
  authorName: string | null
  /** 본인이 만든 커스텀 주제일 때만 true (수정·삭제 버튼 노출 기준) */
  editable: boolean
  /** ISO-8601 */
  createdAt: string
}

/** POST /api/topics, PUT /api/topics/{topicId} 요청 */
export interface TopicUpsertRequest {
  placeId: number
  title: string
  npcEmotion: Emotion
  targetSkill: string
  situation?: string
  difficulty?: number
}

/** POST /api/topics 응답 */
export interface TopicCreateResponse {
  topicId: number
}

/** POST /api/topics/summarize 요청: 선택한 조건·메모(선택)로 AI 초안 및 1턴 미리 보기 생성 */
export interface TopicSummarizeRequest {
  placeId: number
  /** 최대 1000자 (비어 있어도 생성 가능) */
  rawGuardianPrompt?: string
  preferredEmotion?: Emotion
  titleHint?: string
  preferredSkill?: string
  preferredDifficulty?: number
  excludeTitles?: string[]
}

export interface TopicPreviewChoice {
  text: string
  recommended: boolean
}

export interface TopicFirstTurnPreview {
  npcLine: string
  choices: TopicPreviewChoice[]
}

/** POST /api/topics/summarize 응답. blocked 면 폼을 채우지 않고 안정 메시지를 보여 준다 */
export interface TopicDraft {
  title: string | null
  npcEmotion: Emotion | null
  situation: string | null
  targetSkill: string | null
  difficulty: number | null
  blocked: boolean
  stabilizingMessage: string | null
  firstTurnPreview?: TopicFirstTurnPreview | null
  coachingTip?: string | null
}
