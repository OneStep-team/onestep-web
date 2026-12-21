import type { InjectionKey, Ref } from 'vue'

import type { NpcScreenState } from '@/game/village/World'
import type { GamePlace, TimeOfDay, Weather } from '@/types/game'

export interface VillageStageContext {
  ready: Ref<boolean>
  walking: Ref<boolean>
  npcTags: Ref<NpcScreenState[]>
  defaultNames: Ref<Record<string, string>>
  places: Ref<GamePlace[] | null>
  weather: Ref<Weather | null>
  timeOfDay: Ref<TimeOfDay>
  talkError: Ref<string>
  startingTalk: Ref<boolean>
  inDialogue: Ref<boolean>
  toggleView: () => void
  resetView: () => void
  npcName: (modelKey: string) => string
  startTalkWithNearNpc: () => Promise<void>
  enterDialogue: (modelKey: string, options?: { instant?: boolean }) => Promise<void>
  exitDialogue: (options?: { instant?: boolean }) => Promise<void>
  setDialogueBlur: (blurred: boolean) => void
}

export const VILLAGE_STAGE_KEY: InjectionKey<VillageStageContext> = Symbol('village-stage')
