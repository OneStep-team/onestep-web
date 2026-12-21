export type ClientEmotion = 'HAPPY' | 'SAD' | 'ANGRY' | 'SURPRISED' | 'NEUTRAL'
export type ClientException = 'NO_FACE' | 'NO_RESPONSE'
export type ExpressionCue =
  | 'NONE'
  | 'RAISE_MOUTH_CORNERS'
  | 'SOFTEN_BROWS_AND_MOUTH'
  | 'FURROW_BROWS'
  | 'OPEN_EYES_AND_MOUTH'
  | 'RELAX_FACE'
  | 'FACE_NOT_VISIBLE'
export type NpcSide = 'LEFT' | 'RIGHT' | 'TOP' | 'BOTTOM' | 'CENTER'

export declare const EMOTIONS: readonly ClientEmotion[]
export declare const EXCEPTION_TYPES: Readonly<Record<ClientException, ClientException>>
export declare const EXPRESSION_CUES: Readonly<Record<ExpressionCue, ExpressionCue>>
export declare const EXPRESSION_CUE_TEXTS: Readonly<Record<ExpressionCue, string>>
export declare const NPC_SIDES: readonly NpcSide[]
