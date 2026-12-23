<!--
  SCR-SES-001 짧은 대화 + SCR-SES-002 마무리 (시안 C 하이브리드).
  - 부모(VillageStageLayout.vue)가 유지하는 실시간 3D 마을 + 날씨 배경 위에 투명하게 얹는다.
  - 상반신 리깅 캐릭터(NpcStageCharacter)의 허리선만 대화창 뒤로 자연스럽게 물려
    어깨 잘린 단면 없이 표정·몸짓·빵/손까지 생동감 있게 보여 준다.
  - 1·2턴: 오답·잘 모르겠음 때는 표정을 유지해 감정 읽기를 방해하지 않고, 정답 순간만 활짝 웃었다가 복귀.
  - 3턴(공감 반응) 정답 이후에는 4턴 마무리·완료까지 HAPPY 표정을 유지한다.
-->
<script setup lang="ts">
import { Check, ChevronLeft, ChevronRight, Lightbulb } from 'lucide-vue-next'
import { computed, inject, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { answerTurn, chooseClosing, getGamePlaces, getSession } from '@/api/game'
import { isApiError } from '@/api/http'
import NpcStageCharacter, {
  type NpcMotionState,
} from '@/components/session/NpcStageCharacter.vue'
import { ROUTE_NAMES } from '@/constants/routes'
import { useGameStore } from '@/stores/game'
import type { ClosingChoice, GameChoice, GamePlace, GameSession, GameTurn } from '@/types/game'
import type { Emotion } from '@/types/topic'

import { VILLAGE_STAGE_KEY } from '@/views/child/villageStageContext'

const CLOSING_LABELS: Record<ClosingChoice, string> = {
  VIDEO_LETTER: '영상편지 보내기',
  QUIT: '마을로 돌아가기',
}

const TURN_COUNT = 4

const route = useRoute()
const router = useRouter()
const game = useGameStore()
const stage = inject(VILLAGE_STAGE_KEY, null)

const sessionId = Number(route.params.id)

const session = shallowRef<GameSession | null>(null)
const place = shallowRef<GamePlace | null>(null)
const turn = shallowRef<GameTurn | null>(null)
const loadError = ref('')
const done = ref(false)

/** 친구가 하는 말. 정답일 때는 칭찬 반응을 대사 자리에 보여 준다 */
const reaction = ref('')
/** 다시 생각해 볼 때나 잘 모르겠음일 때의 따뜻한 안내 */
const hint = ref('')
const hintKind = ref<'retry' | 'unknown' | 'blocked' | null>(null)

const chosenIndex = ref<number | null>(null)
const correctIndex = ref<number | null>(null)
const wrongIndex = ref<number | null>(null)
const highlightIndex = ref<number | null>(null)
const nudgedIndex = ref<number | null>(null)
const busy = ref(false)
const closingBusy = ref<ClosingChoice | null>(null)
const actionError = ref('')
const exiting = ref(false)

/** 정답 축하 중 잠깐 HAPPY 표정을 보여 주고, 3턴 정답 이후엔 끝까지 HAPPY 유지 */
const tempHappy = ref(false)
const empathyUnlocked = ref(false)
const transitionDelayMs = ref(0)
const transitionBarActive = ref(false)

const motionState = ref<NpcMotionState>('idle')
const motionNonce = ref(0)
const turnKey = ref(0)

let shownAt = performance.now()
let nextTurnTimer: number | undefined
let idleResetTimer: number | undefined
let nudgeTimer: number | undefined
let revealRaf: number | undefined

const npcName = computed(() => place.value?.npc?.name ?? session.value?.npcName ?? '친구')
const modelKey = computed(() => place.value?.npc?.modelKey ?? null)
const placeCode = computed(() => place.value?.code ?? null)
const placeName = computed(() => place.value?.name ?? '')
const topicEmotion = computed<Emotion>(() => session.value?.topicEmotion ?? 'NEUTRAL')
const isClosing = computed(() => turn.value?.turnRole === 'CLOSING')
const npcLine = computed(() => reaction.value || turn.value?.npcLine || '')

const displayEmotion = computed<Emotion>(() => {
  if (done.value || empathyUnlocked.value || tempHappy.value) {
    return 'HAPPY'
  }
  return topicEmotion.value
})

function triggerMotion(state: NpcMotionState) {
  motionState.value = state
  motionNonce.value += 1
}

function nudgeChoice(index: number) {
  window.clearTimeout(nudgeTimer)
  nudgedIndex.value = index
  nudgeTimer = window.setTimeout(() => {
    nudgedIndex.value = null
  }, 380)
}

function showTurn(next: GameTurn, isInitial = false) {
  window.clearTimeout(nextTurnTimer)
  window.clearTimeout(idleResetTimer)
  window.clearTimeout(nudgeTimer)
  turn.value = next
  turnKey.value += 1
  reaction.value = ''
  hint.value = ''
  hintKind.value = null
  chosenIndex.value = null
  correctIndex.value = null
  wrongIndex.value = null
  highlightIndex.value = null
  nudgedIndex.value = null
  tempHappy.value = false
  transitionBarActive.value = false
  shownAt = performance.now()

  if (next.turnRole === 'CLOSING') {
    triggerMotion('closing')
  } else if (isInitial) {
    triggerMotion('reveal')
  } else {
    triggerMotion('idle')
  }
}

function errorMessage(error: unknown, fallback: string) {
  if (isApiError(error) && error.code === 'NETWORK_ERROR') {
    return '서버에 연결할 수 없어요. 잠시 후 다시 시도해 주세요.'
  }
  return isApiError(error) ? error.message : fallback
}

async function load() {
  loadError.value = ''
  stage?.setDialogueBlur(true)

  // 마을의 웰컴 연출에서 방금 넘어온 경우: 추가 GET 없이 0ms 로 첫 턴 시작
  const pending = game.takeStart(sessionId)
  if (pending) {
    place.value = pending.place
    session.value = {
      sessionId: pending.start.sessionId,
      childId: 0,
      placeId: pending.place.placeId,
      npcName: pending.place.npc?.name ?? '친구',
      status: 'CHAT',
      closingChoice: null,
      topicTitle: pending.start.topicTitle,
      topicEmotion: pending.start.topicEmotion,
      commLevel: pending.start.commLevel,
      turn: pending.start.turn,
      timings: pending.start.timings,
      videoLetterAttemptCount: 0,
      videoLetterRemainingChances: 3,
      videoLetterFinished: false,
      isFallback: pending.start.isFallback,
    }
    showTurn(pending.start.turn, true)
    return
  }

  // 새로고침 / 직접 URL 진입: 서버에서 현재 세션을 불러오고 1인칭 3D 배경을 즉시 맞춤
  try {
    const [current, places] = await Promise.all([getSession(sessionId), getGamePlaces()])
    session.value = current
    place.value = places.find((item) => item.placeId === current.placeId) ?? null
    const key = place.value?.npc?.modelKey
    if (key) {
      await stage?.enterDialogue(key, { instant: true })
    }
    if (current.status === 'READY' || current.status === 'CALL') {
      await router.replace({ name: ROUTE_NAMES.SESSION_CALL, params: { id: sessionId } })
      return
    }
    if (current.status === 'DONE' || !current.turn) {
      done.value = true
      triggerMotion('done')
      return
    }
    if (current.turn.turnRole === 'CLOSING') {
      empathyUnlocked.value = true
    }
    showTurn(current.turn, true)
  } catch (error) {
    loadError.value = errorMessage(error, '대화를 불러오지 못했어요.')
  }
}

async function choose(choice: GameChoice) {
  const current = turn.value
  if (!current || busy.value || correctIndex.value !== null) {
    return
  }
  busy.value = true
  actionError.value = ''
  chosenIndex.value = choice.index
  nudgedIndex.value = null
  try {
    const result = await answerTurn(sessionId, {
      turnNo: current.turnNo,
      choiceIndex: choice.index,
      responseLatencyMs: Math.round(performance.now() - shownAt),
    })
    if (result.result === 'CORRECT') {
      correctIndex.value = choice.index
      wrongIndex.value = null
      highlightIndex.value = null
      nudgedIndex.value = null
      reaction.value = result.npcReaction ?? ''
      hint.value = ''
      hintKind.value = null
      const isEmpathyTurn = current.turnRole === 'REACTION'
      if (isEmpathyTurn) {
        empathyUnlocked.value = true
      } else {
        tempHappy.value = true
      }
      triggerMotion(isEmpathyTurn ? 'correct-final' : 'correct')

      const delayMs =
        result.transitionDelayMs ?? session.value?.timings.dialogueTransitionDelayMs ?? 2500
      transitionDelayMs.value = delayMs
      transitionBarActive.value = false
      revealRaf = window.requestAnimationFrame(() => {
        transitionBarActive.value = true
      })

      const next = result.nextTurn
      if (next) {
        nextTurnTimer = window.setTimeout(() => showTurn(next), delayMs)
      }
    } else if (result.result === 'BLOCKED') {
      chosenIndex.value = null
      hintKind.value = 'blocked'
      hint.value = result.stabilizingMessage ?? '잠깐 쉬었다가 다시 골라 볼까?'
      triggerMotion('idle')
    } else if (result.result === 'UNKNOWN') {
      const showVisualHint = !!result.highlightCorrectChoice
      wrongIndex.value = showVisualHint ? choice.index : null
      highlightIndex.value = showVisualHint ? (result.correctChoiceIndex ?? null) : null
      if (!showVisualHint) {
        nudgeChoice(choice.index)
      }
      hintKind.value = 'unknown'
      hint.value = result.npcReaction ?? '천천히 내 표정을 같이 살펴보자!'
      triggerMotion('unknown')
      shownAt = performance.now()
    } else {
      const showVisualHint = !!result.highlightCorrectChoice
      wrongIndex.value = showVisualHint ? choice.index : null
      highlightIndex.value = showVisualHint ? (result.correctChoiceIndex ?? null) : null
      if (!showVisualHint) {
        nudgeChoice(choice.index)
      }
      hintKind.value = 'retry'
      hint.value = result.npcReaction ?? '천천히 내 표정이랑 이야기를 다시 한번 살펴볼래?'
      triggerMotion('retry')
      shownAt = performance.now()
    }
  } catch (error) {
    chosenIndex.value = null
    if (isApiError(error) && error.code === 'INVALID_STATUS') {
      await load()
      return
    }
    actionError.value = errorMessage(error, '대답을 보내지 못했어요. 다시 골라 주세요.')
  } finally {
    busy.value = false
  }
}

async function close(choice: ClosingChoice) {
  if (closingBusy.value) {
    return
  }
  closingBusy.value = choice
  actionError.value = ''
  try {
    const response = await chooseClosing(sessionId, { choice })
    if (choice === 'VIDEO_LETTER') {
      game.keepClosing(sessionId, response)
      await router.replace({ name: ROUTE_NAMES.SESSION_CALL, params: { id: sessionId } })
      return
    }
    done.value = true
    triggerMotion('done')
  } catch (error) {
    if (isApiError(error) && error.code === 'INVALID_STATUS') {
      await load()
      return
    }
    actionError.value = errorMessage(error, '다음으로 넘어가지 못했어요. 다시 눌러 주세요.')
  } finally {
    closingBusy.value = null
  }
}

async function goBackToVillage() {
  if (exiting.value) {
    return
  }
  exiting.value = true
  window.clearTimeout(nextTurnTimer)
  stage?.setDialogueBlur(false)
  await router.push({ name: ROUTE_NAMES.VILLAGE })
}

const closingChoices = computed(() =>
  (turn.value?.choices ?? []).filter(
    (choice): choice is GameChoice & { closingChoice: ClosingChoice } => !!choice.closingChoice,
  ),
)

function choiceState(choice: GameChoice) {
  if (correctIndex.value === choice.index) {
    return 'correct'
  }
  if (correctIndex.value !== null) {
    return 'dim'
  }
  if (highlightIndex.value === choice.index) {
    return 'highlight'
  }
  if (wrongIndex.value === choice.index) {
    return 'muted'
  }
  if (nudgedIndex.value === choice.index) {
    return 'nudge'
  }
  if (chosenIndex.value === choice.index && busy.value) {
    return 'pending'
  }
  return ''
}

onMounted(load)
onBeforeUnmount(() => {
  window.clearTimeout(nextTurnTimer)
  window.clearTimeout(idleResetTimer)
  window.clearTimeout(nudgeTimer)
  if (revealRaf !== undefined) {
    window.cancelAnimationFrame(revealRaf)
  }
})
</script>

<template>
  <div class="chat">
    <header class="chat__bar">
      <button
        type="button"
        class="chat__back"
        aria-label="마을로 돌아가기"
        :disabled="exiting"
        @click="goBackToVillage"
      >
        <ChevronLeft :size="26" :stroke-width="2.5" aria-hidden="true" />
      </button>

      <h1 v-if="placeName" class="chat__place">{{ placeName }}</h1>

      <ol
        v-if="turn && !done"
        class="chat__steps"
        :aria-label="`${TURN_COUNT}단계 중 ${turn.turnNo}단계`"
      >
        <li
          v-for="index in TURN_COUNT"
          :key="index"
          :class="{ 'chat__step--on': index <= turn.turnNo }"
        />
      </ol>
      <span v-else class="chat__spacer" aria-hidden="true" />
    </header>

    <main class="chat__main">
      <div v-if="loadError" class="chat__load-card" role="alert">
        <p>{{ loadError }}</p>
        <button type="button" class="chat__retry" @click="load">다시 시도</button>
      </div>

      <!-- 완료 화면: 같은 시안 C 무대 위에서 환하게 웃으며 마무리 -->
      <section v-else-if="done" class="chat__stage" aria-live="polite">
        <NpcStageCharacter
          :model-key="modelKey"
          :place="placeCode"
          emotion="HAPPY"
          :name="npcName"
          motion-state="done"
          :motion-nonce="motionNonce"
          :weather="stage?.weather.value?.weatherType ?? 'SUNNY'"
          :time-of-day="stage?.timeOfDay.value ?? 'DAY'"
        />
        <div class="chat__card">
          <div class="chat__badges">
            <span class="chat__name">{{ npcName }}</span>
          </div>
          <h2 class="chat__line">함께해 줘서 고마워!</h2>
          <p class="chat__done-sub">오늘의 대화를 마쳤어요.</p>
          <div class="chat__closing">
            <button
              type="button"
              class="chat__closing-button chat__closing-button--primary"
              :disabled="exiting"
              @click="goBackToVillage"
            >
              마을로 돌아가기
            </button>
          </div>
        </div>
      </section>

      <!-- 대화 화면 -->
      <section v-else-if="turn" class="chat__stage" aria-live="polite">
        <NpcStageCharacter
          :model-key="modelKey"
          :place="placeCode"
          :emotion="displayEmotion"
          :name="npcName"
          :motion-state="motionState"
          :motion-nonce="motionNonce"
          :weather="stage?.weather.value?.weatherType ?? 'SUNNY'"
          :time-of-day="stage?.timeOfDay.value ?? 'DAY'"
        />

        <div class="chat__card">
          <div class="chat__badges">
            <span class="chat__name">{{ npcName }}</span>
            <Transition name="chip-fade">
              <span
                v-if="hint && (hintKind === 'unknown' || highlightIndex !== null)"
                class="chat__hint-chip"
              >
                <Lightbulb :size="14" aria-hidden="true" />
                친구의 힌트
              </span>
            </Transition>
          </div>

          <div class="chat__line-slot">
            <Transition name="line-fade">
              <p :key="`${turnKey}-${npcLine}`" class="chat__line">{{ npcLine }}</p>
            </Transition>
          </div>

          <Transition name="hint-slide">
            <p v-if="hint" class="chat__hint" :class="`chat__hint--${hintKind ?? 'retry'}`">
              {{ hint }}
            </p>
          </Transition>

          <div v-if="isClosing" class="chat__closing">
            <button
              v-for="choice in closingChoices"
              :key="choice.index"
              type="button"
              class="chat__closing-button"
              :class="`chat__closing-button--${choice.closingChoice === 'VIDEO_LETTER' ? 'primary' : 'plain'}`"
              :disabled="closingBusy !== null"
              :aria-busy="closingBusy === choice.closingChoice || undefined"
              @click="close(choice.closingChoice)"
            >
              {{
                closingBusy === choice.closingChoice && choice.closingChoice === 'VIDEO_LETTER'
                  ? '영상편지를 준비하고 있어요'
                  : CLOSING_LABELS[choice.closingChoice]
              }}
            </button>
          </div>

          <ul v-else :key="turnKey" class="chat__choices">
            <li
              v-for="(choice, idx) in turn.choices"
              :key="choice.index"
              class="chat__choice-item"
              :style="{ '--stagger': `${idx * 55}ms` }"
            >
              <button
                type="button"
                class="chat__choice"
                :class="choiceState(choice) && `chat__choice--${choiceState(choice)}`"
                :disabled="busy || correctIndex !== null"
                @click="choose(choice)"
              >
                <span>{{ choice.text }}</span>
                <Check
                  v-if="correctIndex === choice.index"
                  :size="22"
                  :stroke-width="2.6"
                  aria-hidden="true"
                />
                <ChevronRight v-else :size="20" aria-hidden="true" />
              </button>
            </li>
          </ul>

          <div
            v-if="!isClosing"
            class="chat__next-bar"
            :class="{ 'chat__next-bar--visible': correctIndex !== null }"
            :aria-hidden="correctIndex === null || undefined"
          >
            <div class="chat__next-track">
              <div
                class="chat__next-fill"
                :class="{ 'chat__next-fill--run': transitionBarActive }"
                :style="{ transitionDuration: transitionBarActive ? `${transitionDelayMs}ms` : '0ms' }"
              />
            </div>
            <span class="chat__next-label">잠시 뒤 다음 이야기로 넘어가요</span>
          </div>

          <p v-if="actionError" class="chat__error" role="alert">{{ actionError }}</p>
        </div>
      </section>

      <div v-else class="chat__load-card" role="status">대화를 준비하고 있어요</div>
    </main>
  </div>
</template>

<style scoped lang="scss">
@use '@/assets/styles/variables' as *;
@use '@/assets/styles/mixins' as *;

$cream: rgb(253 248 238 / 92%);
$ink: #33291d;

.chat {
  position: absolute;
  inset: 0;
  z-index: 20;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding: max(14px, env(safe-area-inset-top)) max(14px, env(safe-area-inset-left))
    max(18px, env(safe-area-inset-bottom)) max(14px, env(safe-area-inset-right));
  color: $ink;
  overflow: hidden;

  @include desktop {
    padding: max(18px, 2dvh) 32px max(22px, 2.5dvh);
  }

  @include landscape-compact {
    padding: max(8px, env(safe-area-inset-top)) max(12px, env(safe-area-inset-right))
      max(8px, env(safe-area-inset-bottom)) max(12px, env(safe-area-inset-left));
  }
}

.chat__bar {
  position: relative;
  z-index: 30;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-height: 48px;

  @include landscape-compact {
    position: absolute;
    top: max(8px, env(safe-area-inset-top));
    left: max(12px, env(safe-area-inset-left));
    right: max(12px, env(safe-area-inset-right));
    min-height: 36px;
    justify-content: flex-start;
    gap: 8px;
    pointer-events: none;

    > * {
      pointer-events: auto;
    }
  }
}

.chat__back {
  flex: none;
  display: grid;
  place-items: center;
  width: 48px;
  height: 48px;
  border-radius: 50%;
  background: rgb(255 255 255 / 82%);
  border: 1.5px solid #fff;
  backdrop-filter: blur(12px);
  color: $color-text;
  box-shadow: 0 4px 14px rgb(18 48 28 / 12%);
  @include focus-ring;
  transition: background-color 0.15s;

  @media (hover: hover) {
    &:hover:not(:disabled) {
      background: #fff;
    }
  }

  @include landscape-compact {
    width: 38px;
    height: 38px;
  }
}

.chat__place {
  padding: 8px 22px;
  border-radius: 999px;
  background: rgb(255 255 255 / 82%);
  border: 1.5px solid #fff;
  backdrop-filter: blur(12px);
  font-size: clamp(16px, 1.4vw, 20px);
  font-weight: 800;
  color: $color-text;
  box-shadow: 0 4px 14px rgb(18 48 28 / 10%);

  @include landscape-compact {
    padding: 5px 14px;
    font-size: 13.5px;
  }
}

.chat__steps {
  display: flex;
  gap: 6px;
  padding: 11px 14px;
  border-radius: 999px;
  background: rgb(255 255 255 / 80%);
  border: 1.5px solid #fff;
  backdrop-filter: blur(12px);
  box-shadow: 0 4px 14px rgb(18 48 28 / 10%);

  @include landscape-compact {
    margin-left: auto;
    gap: 5px;
    padding: 8px 11px;
  }

  li {
    width: 18px;
    height: 5px;
    border-radius: 999px;
    background: rgb(12 57 38 / 18%);
    transition: background-color 0.3s ease;

    @include landscape-compact {
      width: 14px;
      height: 4px;
    }
  }

  .chat__step--on {
    background: #ffb800;
  }
}

.chat__spacer {
  width: 48px;

  @include landscape-compact {
    margin-left: auto;
  }
}

.chat__main {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-end;
  min-height: 0;
}

.chat__stage {
  width: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-end;
}

.chat__card {
  position: relative;
  z-index: 15;
  margin-top: clamp(-42px, -3.6dvh, -22px);
  width: min(clamp(560px, 62vw, 1080px), 100%);
  padding: clamp(22px, 2.7dvh, 34px) clamp(20px, 2.4vw, 36px) clamp(16px, 2dvh, 26px);
  border-radius: clamp(24px, 2.8dvh, 34px);
  background: $cream;
  backdrop-filter: blur(18px) saturate(1.15);
  border: 2px solid rgb(255 255 255 / 95%);
  box-shadow: 0 14px 38px rgb(28 42 24 / 18%);

  @include landscape-compact {
    margin-top: -16px;
    width: min(760px, 100%);
    padding: 16px 16px 10px;
    border-radius: 18px;
  }
}

.chat__badges {
  position: absolute;
  top: clamp(-24px, -2.2dvh, -18px);
  left: clamp(22px, 2.4vw, 34px);
  display: flex;
  align-items: center;
  gap: 8px;
  pointer-events: none;

  @include landscape-compact {
    top: -16px;
    left: 16px;
    gap: 6px;
  }
}

.chat__name {
  padding: clamp(6px, 0.72dvh, 9px) clamp(20px, 2vw, 28px);
  border-radius: 16px 16px 16px 4px;
  background: #ffd75e;
  border: 1.5px solid #fff3c4;
  font-size: clamp(15.5px, min(1.45vw, 1.95dvh), 21px);
  font-weight: 800;
  color: #3a2a12;
  transform: rotate(-2deg);
  box-shadow: 0 4px 12px rgb(90 62 10 / 18%);

  @include landscape-compact {
    padding: 3px 13px;
    font-size: 12.5px;
    line-height: 1.3;
  }
}

.chat__hint-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: clamp(4px, 0.5dvh, 7px) clamp(12px, 1.1vw, 16px);
  border-radius: 999px;
  background: #fff3c4;
  border: 1px solid #ffd04d;
  font-size: clamp(12px, min(1.05vw, 1.5dvh), 15px);
  font-weight: 800;
  color: #8a5a00;
  box-shadow: 0 3px 10px rgb(138 90 0 / 14%);

  @include landscape-compact {
    padding: 3px 10px;
    font-size: 11.5px;
    line-height: 1.3;
  }
}

.chat__line-slot {
  display: grid;
  align-items: center;
  font-size: clamp(18px, min(1.95vw, 2.6dvh), 26px);
  line-height: 1.46;
  min-height: calc(1.46em * 2);

  @include landscape-compact {
    font-size: 14.5px;
    line-height: 1.35;
    min-height: calc(1.35em * 2);
  }
}

.chat__line-slot > .chat__line {
  grid-area: 1 / 1;
  width: 100%;
}

.chat__line {
  font-size: clamp(18px, min(1.95vw, 2.6dvh), 26px);
  font-weight: 800;
  line-height: 1.46;
  white-space: pre-line;
  word-break: keep-all;
  letter-spacing: -0.015em;

  @include landscape-compact {
    font-size: 14.5px;
    line-height: 1.35;
  }
}

.chat__done-sub {
  margin-top: 8px;
  font-size: clamp(15px, min(1.35vw, 1.85dvh), 19px);
  font-weight: 600;
  color: #6b625a;
}

.chat__hint {
  margin-top: clamp(10px, 1.25dvh, 16px);
  padding: clamp(10px, 1.15dvh, 15px) clamp(14px, 1.5vw, 20px);
  border-radius: 16px;
  background: #fff8df;
  border: 1.5px solid #ffe08a;
  font-size: clamp(14.5px, min(1.35vw, 1.85dvh), 20px);
  font-weight: 700;
  line-height: 1.45;
  color: #6b4e16;
  word-break: keep-all;

  &--unknown {
    background: #fff6d2;
    border-color: #ffd04d;
  }

  &--blocked {
    background: #eef6f0;
    border-color: #c8dfd0;
    color: $color-text;
  }

  @include landscape-compact {
    margin-top: 5px;
    padding: 4px 10px;
    border-radius: 10px;
    font-size: 11.5px;
    line-height: 1.32;
  }
}

.chat__choices {
  display: grid;
  gap: clamp(8px, 1dvh, 13px);
  margin-top: clamp(12px, 1.65dvh, 22px);

  @include landscape-compact {
    grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
    margin-top: 8px;
    gap: 8px;
  }
}

.chat__choice-item {
  animation: choice-enter 0.34s cubic-bezier(0.22, 1, 0.36, 1) both;
  animation-delay: var(--stagger, 0ms);
}

.chat__choice {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  width: 100%;
  min-height: clamp(44px, 5.5dvh, 64px);
  padding: clamp(8px, 1dvh, 14px) clamp(18px, 1.8vw, 26px) clamp(8px, 1dvh, 14px)
    clamp(20px, 2vw, 28px);
  border-radius: clamp(20px, 2.4dvh, 28px);
  border: 2px solid rgb(255 255 255 / 72%);
  background: #f1e9da;
  font-size: clamp(15.5px, min(1.45vw, 2dvh), 21px);
  font-weight: 700;
  text-align: left;
  color: $ink;
  transition:
    background-color 0.2s,
    border-color 0.2s,
    opacity 0.2s,
    transform 0.14s,
    box-shadow 0.2s;
  @include focus-ring;

  @include landscape-compact {
    min-height: 42px;
    padding: 5px 10px 5px 12px;
    gap: 6px;
    border-radius: 13px;
    font-size: 12.5px;
    line-height: 1.28;
    word-break: keep-all;

    svg {
      width: 15px;
      height: 15px;
    }
  }

  svg {
    flex: none;
    color: #8c8378;
  }

  &:hover:not(:disabled) {
    background: #ebe0cb;
    transform: translateY(-1px);
  }

  &:active:not(:disabled) {
    transform: translateY(1px);
  }

  &:disabled {
    cursor: default;
  }

  &--pending {
    opacity: 0.72;
  }

  &--dim {
    opacity: 0.38;
  }

  &--nudge {
    animation: gentle-nudge 0.36s ease;
  }

  &--muted {
    background: #eceae5;
    border-color: transparent;
    color: #8c857d;
    opacity: 0.62;
    animation: gentle-nudge 0.36s ease;
  }

  &--highlight {
    border-color: #ffc93c;
    background: #fff3cc;
    animation: hint-pulse 1.5s ease-in-out infinite;
  }

  &--correct {
    border-color: $color-accent;
    background: #e3f4e5;
    color: #164e31;
    animation: choice-pop 0.36s cubic-bezier(0.22, 1, 0.36, 1);

    svg {
      color: $color-accent;
    }
  }
}

.chat__next-bar {
  margin-top: 10px;
  height: 18px;
  display: flex;
  align-items: center;
  gap: 10px;
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
  transition: opacity 0.2s ease;

  &--visible {
    opacity: 1;
    visibility: visible;
  }

  @include landscape-compact {
    position: absolute;
    left: 16px;
    right: 16px;
    bottom: 3px;
    height: 4px;
    margin-top: 0;
  }
}

.chat__next-track {
  flex: 1;
  height: 6px;
  border-radius: 999px;
  background: rgb(48 124 85 / 16%);
  overflow: hidden;

  @include landscape-compact {
    height: 4px;
  }
}

.chat__next-fill {
  width: 0%;
  height: 100%;
  border-radius: 999px;
  background: $color-accent;
  transition-property: width;
  transition-timing-function: linear;

  &--run {
    width: 100%;
  }
}

.chat__next-label {
  font-size: 12px;
  font-weight: 700;
  color: $color-accent-strong;
  white-space: nowrap;

  @include landscape-compact {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
}

.chat__closing {
  display: grid;
  gap: 10px;
  margin-top: 18px;

  @include landscape-compact {
    grid-template-columns: 1fr 1fr;
    gap: 8px;
    margin-top: 8px;
  }
}

.chat__closing-button {
  height: clamp(50px, 6dvh, 66px);
  border-radius: clamp(16px, 2dvh, 22px);
  font-size: clamp(16px, min(1.5vw, 2.05dvh), 21px);
  font-weight: 700;
  @include focus-ring;

  @include landscape-compact {
    height: 42px;
    border-radius: 13px;
    font-size: 13.5px;
  }

  &--primary {
    background: $color-accent-strong;
    color: #fff;

    &:hover:not(:disabled) {
      background: #1f6340;
    }
  }

  &--plain {
    background: #ede9e0;
    color: $ink;

    &:hover:not(:disabled) {
      background: #e3ded3;
    }
  }

  &:disabled {
    cursor: default;
    opacity: 0.72;
  }
}

.chat__error {
  margin-top: 12px;
  font-size: 14px;
  font-weight: 600;
  color: $color-danger;
}

.chat__load-card {
  margin-bottom: 30vh;
  padding: 20px 24px;
  border-radius: 22px;
  background: $cream;
  backdrop-filter: blur(14px);
  border: 1.5px solid #fff;
  font-size: 16px;
  font-weight: 700;
  text-align: center;
  box-shadow: 0 12px 28px rgb(28 42 24 / 15%);
}

.chat__retry {
  display: block;
  margin: 12px auto 0;
  padding: 9px 20px;
  border-radius: 14px;
  background: $color-accent-strong;
  color: #fff;
  font-weight: 700;
  @include focus-ring;
}

.line-fade-enter-active {
  transition: opacity 0.2s ease 0.04s;
}

.line-fade-leave-active {
  transition: opacity 0.14s ease;
  pointer-events: none;
}

.line-fade-enter-from,
.line-fade-leave-to {
  opacity: 0;
}

.chip-fade-enter-active,
.chip-fade-leave-active {
  transition:
    opacity 0.18s ease,
    transform 0.18s ease;
}

.chip-fade-enter-from,
.chip-fade-leave-to {
  opacity: 0;
  transform: translateY(3px);
}

.hint-slide-enter-active,
.hint-slide-leave-active {
  transition:
    opacity 0.24s ease,
    transform 0.24s cubic-bezier(0.22, 1, 0.36, 1);
}

.hint-slide-enter-from,
.hint-slide-leave-to {
  opacity: 0;
  transform: translateY(6px);
}

@keyframes choice-enter {
  from {
    opacity: 0;
    transform: translateY(10px);
  }

  to {
    opacity: 1;
    transform: translateY(0);
  }
}

@keyframes choice-pop {
  0% {
    transform: scale(1);
  }

  40% {
    transform: scale(1.025);
  }

  100% {
    transform: scale(1);
  }
}

@keyframes gentle-nudge {
  0%,
  100% {
    transform: translateX(0);
  }

  30% {
    transform: translateX(-3px);
  }

  70% {
    transform: translateX(3px);
  }
}

@keyframes hint-pulse {
  0%,
  100% {
    box-shadow: 0 0 0 0 rgb(255 201 60 / 32%);
  }

  50% {
    box-shadow: 0 0 0 5px rgb(255 201 60 / 0%);
  }
}

@include reduced-motion {
  .chat__choice-item,
  .chat__choice--nudge,
  .chat__choice--muted,
  .chat__choice--highlight,
  .chat__choice--correct {
    animation: none;
  }

  .chat__next-bar,
  .chat__next-fill,
  .line-fade-enter-active,
  .line-fade-leave-active,
  .chip-fade-enter-active,
  .chip-fade-leave-active {
    transition: none;
  }
}
</style>
