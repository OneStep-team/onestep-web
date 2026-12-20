<!--
  SCR-SES-001 짧은 대화 + SCR-SES-002 마무리 (시안 09~13, 15).
  감정 읽기 → 상황 이해 → 반응 고르기 → 마무리 4턴. 주제는 서버가 골라 두었다 (전달사항 2, 1번).
  - 들어오면 GET /game/sessions/{id} 로 현재 턴을 받는다 (마을에서 막 시작했을 때와 새로고침 모두 같은 길)
  - 정답이면 친구의 칭찬을 transitionDelayMs 동안 보여 주고 다음 턴으로
  - 다시 생각해 볼 때(RETRY·UNKNOWN)는 친구의 힌트를 보여 주고, 두 번째부터 정답 선택지를 강조한다 (시안 10)
  - 마무리에서 영상편지를 고르면 인사 음성을 받아 영상편지 화면으로, 마을로 돌아가기는 세션을 끝낸다
  친구 얼굴은 시작 응답의 topicEmotion(친구의 감정)으로 고른다.
-->
<script setup lang="ts">
import { ChevronLeft, ChevronRight } from 'lucide-vue-next'
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { answerTurn, chooseClosing, getGamePlaces, getSession } from '@/api/game'
import { isApiError } from '@/api/http'
import NpcPortrait from '@/components/session/NpcPortrait.vue'
import SessionDone from '@/components/session/SessionDone.vue'
import { ROUTE_NAMES } from '@/constants/routes'
import { useGameStore } from '@/stores/game'
import type { ClosingChoice, GameChoice, GamePlace, GameSession, GameTurn } from '@/types/game'

/** 마무리 버튼은 서버 문구("종료" 등) 대신 시안 문구로 보여 준다 */
const CLOSING_LABELS: Record<ClosingChoice, string> = {
  VIDEO_LETTER: '영상편지 보내기',
  QUIT: '마을로 돌아가기',
}

/** 시안 위쪽 노란 막대 4칸 */
const TURN_COUNT = 4

const route = useRoute()
const router = useRouter()
const game = useGameStore()

const sessionId = Number(route.params.id)

const session = shallowRef<GameSession | null>(null)
const place = shallowRef<GamePlace | null>(null)
const turn = shallowRef<GameTurn | null>(null)
const loadError = ref('')
const done = ref(false)

/** 친구가 하는 말. 정답·힌트 때는 대사 대신 친구의 반응을 보여 준다 */
const reaction = ref('')
/** 다시 생각해 볼 때 아래 작은 안내 (시안 10) */
const hint = ref('')
const chosenIndex = ref<number | null>(null)
const correctIndex = ref<number | null>(null)
const highlightIndex = ref<number | null>(null)
const busy = ref(false)
const closingBusy = ref<ClosingChoice | null>(null)
const actionError = ref('')

let shownAt = performance.now()
let nextTurnTimer: number | undefined

const npcName = computed(() => place.value?.npc?.name ?? session.value?.npcName ?? '친구')
const modelKey = computed(() => place.value?.npc?.modelKey ?? null)
const emotion = computed(() => session.value?.topicEmotion ?? null)
const placeName = computed(() => place.value?.name ?? '')
const isClosing = computed(() => turn.value?.turnRole === 'CLOSING')
const npcLine = computed(() => reaction.value || turn.value?.npcLine || '')

function showTurn(next: GameTurn) {
  turn.value = next
  reaction.value = ''
  hint.value = ''
  chosenIndex.value = null
  correctIndex.value = null
  highlightIndex.value = null
  shownAt = performance.now()
}

function errorMessage(error: unknown, fallback: string) {
  if (isApiError(error) && error.code === 'NETWORK_ERROR') {
    return '서버에 연결할 수 없어요. 잠시 후 다시 시도해 주세요.'
  }
  return isApiError(error) ? error.message : fallback
}

async function load() {
  loadError.value = ''
  try {
    const [current, places] = await Promise.all([getSession(sessionId), getGamePlaces()])
    session.value = current
    place.value = places.find((item) => item.placeId === current.placeId) ?? null
    if (current.status === 'READY' || current.status === 'CALL') {
      await router.replace({ name: ROUTE_NAMES.SESSION_CALL, params: { id: sessionId } })
      return
    }
    if (current.status === 'DONE' || !current.turn) {
      done.value = true
      return
    }
    showTurn(current.turn)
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
  try {
    const result = await answerTurn(sessionId, {
      turnNo: current.turnNo,
      choiceIndex: choice.index,
      responseLatencyMs: Math.round(performance.now() - shownAt),
    })
    if (result.result === 'CORRECT') {
      correctIndex.value = choice.index
      reaction.value = result.npcReaction ?? ''
      hint.value = ''
      const next = result.nextTurn
      if (next) {
        nextTurnTimer = window.setTimeout(
          () => showTurn(next),
          result.transitionDelayMs ?? session.value?.timings.dialogueTransitionDelayMs ?? 4000,
        )
      }
    } else if (result.result === 'BLOCKED') {
      chosenIndex.value = null
      hint.value = result.stabilizingMessage ?? '잠깐 쉬었다가 다시 골라 볼까?'
    } else {
      hint.value = result.npcReaction ?? '다시 한번 생각해 볼래?'
      highlightIndex.value = result.highlightCorrectChoice
        ? (result.correctChoiceIndex ?? null)
        : null
      shownAt = performance.now()
    }
  } catch (error) {
    chosenIndex.value = null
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
  } catch (error) {
    actionError.value = errorMessage(error, '다음으로 넘어가지 못했어요. 다시 눌러 주세요.')
  } finally {
    closingBusy.value = null
  }
}

/** 마무리 턴의 선택지는 서버가 준 closingChoice 로 영상편지·끝내기를 가른다 */
const closingChoices = computed(() =>
  (turn.value?.choices ?? []).filter(
    (choice): choice is GameChoice & { closingChoice: ClosingChoice } => !!choice.closingChoice,
  ),
)

function choiceState(choice: GameChoice) {
  if (correctIndex.value === choice.index) {
    return 'correct'
  }
  if (highlightIndex.value === choice.index) {
    return 'highlight'
  }
  if (chosenIndex.value === choice.index && busy.value) {
    return 'pending'
  }
  return ''
}

onMounted(load)
onBeforeUnmount(() => window.clearTimeout(nextTurnTimer))
</script>

<template>
  <div class="chat">
    <div class="chat__backdrop" aria-hidden="true" />
    <header class="chat__bar">
      <button
        type="button"
        class="chat__back"
        aria-label="마을로 돌아가기"
        @click="router.push({ name: ROUTE_NAMES.VILLAGE })"
      >
        <ChevronLeft :size="30" :stroke-width="2.4" aria-hidden="true" />
      </button>
      <h1 class="chat__title">{{ placeName }}</h1>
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
    </header>

    <main class="chat__main">
      <p v-if="loadError" class="chat__load-error" role="alert">
        {{ loadError }}
        <button type="button" class="chat__retry" @click="load">다시 시도</button>
      </p>

      <SessionDone
        v-else-if="done"
        :model-key="modelKey"
        :npc-name="npcName"
        :place="place?.code ?? null"
      />

      <section v-else-if="turn" class="chat__stage" aria-live="polite">
        <NpcPortrait
          :model-key="modelKey"
          :emotion="emotion"
          :name="npcName"
          :place="place?.code ?? null"
        />
        <div class="chat__card">
          <p class="chat__line">{{ npcLine }}</p>
          <p v-if="hint" class="chat__hint">{{ hint }}</p>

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

          <ul v-else class="chat__choices">
            <li v-for="choice in turn.choices" :key="choice.index">
              <button
                type="button"
                class="chat__choice"
                :class="choiceState(choice) && `chat__choice--${choiceState(choice)}`"
                :disabled="busy || correctIndex !== null"
                @click="choose(choice)"
              >
                {{ choice.text }}
                <ChevronRight :size="22" aria-hidden="true" />
              </button>
            </li>
          </ul>

          <p v-if="actionError" class="chat__error" role="alert">{{ actionError }}</p>
        </div>
      </section>

      <p v-else class="chat__loading" role="status">대화를 준비하고 있어요</p>
    </main>
  </div>
</template>

<style scoped lang="scss">
@use '@/assets/styles/variables' as *;
@use '@/assets/styles/mixins' as *;

$cream: #fdf8ee;
$ink: #33291d;

.chat {
  position: relative;
  min-height: 100dvh;
  overflow: hidden;
  color: $ink;
}

// 시안의 흐린 장소 배경. 장소 사진이 없어 들판 배경을 흐리게 쓴다
.chat__backdrop {
  position: fixed;
  inset: -40px;
  z-index: -1;
  background: url('@/assets/images/bg/meadow.jpg') center / cover no-repeat;
  filter: blur(18px) saturate(1.05) brightness(0.92);
}

.chat__bar {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  height: 64px;
  padding: max(8px, env(safe-area-inset-top)) 16px 0;
  max-width: 560px;
  margin: 0 auto;
}

.chat__back {
  position: absolute;
  left: 8px;
  display: grid;
  place-items: center;
  width: 48px;
  height: 48px;
  border-radius: 50%;
  color: #fff;
  filter: drop-shadow(0 1px 3px rgb(0 0 0 / 30%));
  @include focus-ring;
}

.chat__title {
  font-size: 21px;
  font-weight: 800;
  color: #fff;
  text-shadow: 0 1px 4px rgb(0 0 0 / 30%);
}

.chat__steps {
  position: absolute;
  right: 18px;
  display: flex;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;

  li {
    width: 16px;
    height: 4px;
    border-radius: 2px;
    background: rgb(255 255 255 / 80%);
  }

  .chat__step--on {
    background: #ffd04d;
  }
}

.chat__main {
  display: flex;
  justify-content: center;
  padding: 24px 16px 32px;

  @include tablet {
    padding-top: 40px;
  }
}

.chat__stage {
  width: 100%;
  max-width: 420px;
}

.chat__card {
  position: relative;
  margin-top: -1px;
  padding: 36px 20px 22px;
  border-radius: 28px;
  background: $cream;
  box-shadow: 0 10px 30px rgb(40 30 10 / 16%);
}

.chat__line {
  font-size: 25px;
  font-weight: 800;
  line-height: 1.35;
  white-space: pre-line;
  word-break: keep-all;
}

.chat__hint {
  margin-top: 12px;
  font-size: 15px;
  font-weight: 500;
  line-height: 1.5;
  color: #6b625a;
}

.chat__choices {
  display: grid;
  gap: 10px;
  margin: 22px 0 0;
  padding: 0;
  list-style: none;
}

.chat__choice {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  min-height: 56px;
  padding: 10px 18px 10px 22px;
  border-radius: 28px;
  border: 2px solid transparent;
  background: #f1e9da;
  font-size: 17px;
  font-weight: 700;
  text-align: left;
  color: $ink;
  transition:
    background-color 0.15s,
    border-color 0.15s;
  @include focus-ring;

  svg {
    flex: none;
    color: #8c8378;
  }

  &:hover:not(:disabled) {
    background: #ebe0cb;
  }

  &:disabled {
    cursor: default;
  }

  &--pending {
    opacity: 0.7;
  }

  // 두 번째로 다시 생각할 때 정답 강조
  &--highlight {
    border-color: #ffc93c;
    background: #fff3cc;
  }

  &--correct {
    border-color: $color-accent;
    background: #e3f4e5;

    svg {
      color: $color-accent;
    }
  }
}

.chat__closing {
  display: grid;
  gap: 12px;
  margin-top: 24px;
}

.chat__closing-button {
  height: 56px;
  border-radius: 18px;
  font-size: 17px;
  font-weight: 700;
  @include focus-ring;

  &--primary {
    background: $color-accent-strong;
    color: #fff;

    &:hover:not(:disabled) {
      background: #1f6340;
    }
  }

  &--plain {
    background: #f1f3f2;
    color: $ink;

    &:hover:not(:disabled) {
      background: #e6e9e7;
    }
  }

  &:disabled {
    cursor: default;
    opacity: 0.75;
  }
}

.chat__error {
  margin-top: 14px;
  font-size: 14px;
  font-weight: 600;
  color: $color-danger;
}

.chat__loading,
.chat__load-error {
  margin-top: 30vh;
  padding: 18px 22px;
  border-radius: 20px;
  background: $cream;
  font-size: 16px;
  font-weight: 600;
  text-align: center;
}

.chat__retry {
  display: block;
  margin: 12px auto 0;
  padding: 8px 18px;
  border-radius: 14px;
  background: $color-accent-strong;
  color: #fff;
  font-weight: 700;
  @include focus-ring;
}

:deep(.session-done) {
  max-width: 420px;
}
</style>
