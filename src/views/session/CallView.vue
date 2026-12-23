<!--
  SCR-SES-003 영상편지 (영상통화형 좌·우 분할 UI).
  - 왼쪽: 친구 화면(NpcPortrait), 오른쪽: 내 카메라. 판정을 기다리거나 친구 말을 듣는 동안에도 카메라를 켜 둔다
  - 시선 추적 기준(options.npcSide)을 'LEFT' 로 두어 좌·우 배치와 일치시킨다
  - 통화는 끊김 없이 이어지고(continuous), 서버가 finished 를 줄 때만 끝난다. "한 번 더 해 보기" 버튼은 없다
  - 무응답이 5번 이어지면 자리를 비운 것으로 보고 끝낸다. "그만하기"(통화 종료): 통화 중지 → 카메라·마이크 끄기 → 세션 종료
  - 하나만 맞았을 때 칭찬처럼 보이지 않게 failureReason 으로 문구를 고른다
  - 눈맞춤 정도와 정답 표정과 비슷한 정도는 내 화면 하단에 나란한 막대 두 개로 보여 준다(LiveMeter).
    내 얼굴과 두 표시가 한눈에 보이게 하려는 배치다. 참고용이며 "성공"이라고 쓰지 않는다
  - 체험 모드는 카메라를 켜지 않고 몇 초마다 제출한 것처럼 흐름만 보여 준다
-->
<script setup lang="ts">
import { ChevronLeft, Mic, PhoneCall, PhoneOff, RotateCcw, Video } from 'lucide-vue-next'
import { computed, onMounted, reactive, ref, shallowRef, useTemplateRef } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { finishSession, getGamePlaces, getSession } from '@/api/game'
import { isApiError } from '@/api/http'
import LiveMeter from '@/components/session/LiveMeter.vue'
import NpcPortrait from '@/components/session/NpcPortrait.vue'
import SessionDone from '@/components/session/SessionDone.vue'
import { ROUTE_NAMES } from '@/constants/routes'
import {
  attemptMessage,
  OUT_OF_CHANCES_MESSAGE,
  TARGET_EXPRESSION_LABELS,
  tipMessage,
} from '@/mediapipe/messages'
import { useVideoLetterCall, type VideoLetterCallOptions } from '@/mediapipe/useVideoLetterCall'
import { useAuthStore } from '@/stores/auth'
import { useGameStore } from '@/stores/game'
import type { GamePlace, GameSession } from '@/types/game'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const game = useGameStore()

const sessionId = Number(route.params.id)
const closing = game.closingOf(sessionId)

const session = shallowRef<GameSession | null>(null)
const place = shallowRef<GamePlace | null>(null)
const loadError = ref('')
/** 준비 화면에서 연습 시작 전 */
const ready = ref(false)
/** 준비 화면에서 "다음에 할래요"로 끝냄 */
const skipped = ref(false)
const skipError = ref('')
const video = useTemplateRef<HTMLVideoElement>('video')

// 세션을 불러온 뒤 채운다. 통화 함수는 호출될 때 이 값을 읽는다
const options = reactive<VideoLetterCallOptions>({
  sessionId,
  commLevel: 2,
  targetEmotion: 'HAPPY',
  npcSide: 'LEFT',
})
const call = useVideoLetterCall(options)

const npcName = computed(() => place.value?.npc?.name ?? session.value?.npcName ?? '친구')
const modelKey = computed(() => place.value?.npc?.modelKey ?? null)
const remaining = computed(
  () => call.remainingChances.value ?? session.value?.videoLetterRemainingChances ?? null,
)
const isOver = computed(
  () => skipped.value || call.phase.value === 'finished' || call.phase.value === 'stopped',
)
const isCalling = computed(() => !ready.value && call.phase.value === 'calling')
const npcSpeaking = computed(() => isCalling.value && call.turnState.value === 'FEEDBACK')

/** 준비 화면 아래 안내 */
const readyHint = computed(() => {
  if (auth.isDemo) {
    return '카메라가 켜지지 않는 체험 화면이에요.'
  }
  return closing?.speechHintText ?? '친구를 보면서 마음을 담아 말해 보세요.'
})

const TURN_LABELS: Partial<Record<string, string>> = {
  CALIBRATING: '얼굴을 확인하고 있어요',
  LISTENING: '듣고 있어요. 편하게 말해 보세요',
  SPEAKING: '말하는 중이에요',
  EVALUATING: '친구가 생각하고 있어요',
  FEEDBACK: '친구가 이야기하고 있어요',
}
const turnLabel = computed(() => TURN_LABELS[call.turnState.value] ?? '')

/** 통화 중 따라 해 볼 표정·눈맞춤 도움말 (한 번에 하나) */
const liveNotice = computed(() => tipMessage(call.guide.value.tip, npcName.value))
const targetLabel = computed(() => TARGET_EXPRESSION_LABELS[options.targetEmotion])
/** 아이의 표정·눈맞춤을 재지 않는 동안 */
const guidePaused = computed(
  () => call.turnState.value !== 'LISTENING' && call.turnState.value !== 'SPEAKING',
)

const result = computed(() => call.lastResult.value)
const resultMessage = computed(() => (result.value ? attemptMessage(result.value) : ''))

const done = computed(() => {
  if (skipped.value || call.phase.value === 'stopped') {
    return { title: '오늘의 연습을 마쳤어요', message: '다음에 또 친구를 만나러 와요.' }
  }
  switch (call.ending.value) {
    case 'SUCCESS':
      return {
        title: '함께해 줘서 고마워!',
        message: closing?.successText ?? resultMessage.value ?? '마음이 잘 전해졌어요!',
      }
    case 'BLOCKED':
      return {
        title: '잠깐 쉬어 갈까요?',
        message: result.value?.stabilizingMessage ?? '오늘은 여기까지 해요.',
      }
    case 'AWAY':
      return { title: '잠깐 쉬어 갈까요?', message: '준비가 되면 다시 만나러 와요.' }
    default:
      return { title: '오늘도 잘했어요', message: OUT_OF_CHANCES_MESSAGE }
  }
})

/** 이름 뒤에 받침에 맞춰 '와/과' 를 붙인다 */
function withAnd(name: string) {
  const last = name.charCodeAt(name.length - 1)
  const hangul = last >= 0xac00 && last <= 0xd7a3
  return name + (hangul && (last - 0xac00) % 28 !== 0 ? '과' : '와')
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
    options.commLevel = current.commLevel
    options.targetEmotion = current.topicEmotion
    if (current.status === 'CHAT') {
      await router.replace({ name: ROUTE_NAMES.SESSION_CHAT, params: { id: sessionId } })
      return
    }
    if (current.status === 'DONE' || current.videoLetterFinished) {
      skipped.value = true
      if (current.status !== 'DONE') {
        void call.save()
      }
      return
    }
    ready.value = true
    if (!auth.isDemo) {
      void call.prepareVoices()
    }
  } catch (error) {
    loadError.value = errorMessage(error, '영상편지를 불러오지 못했어요.')
  }
}

async function begin() {
  ready.value = false
  if (auth.isDemo) {
    call.startDemo()
    return
  }
  const element = video.value
  if (!element) {
    return
  }
  await call.start(element)
  // 친구 인사를 먼저 들려준다. 재생 중에는 아이 말로 오인하지 않는다
  if (call.phase.value === 'calling' && closing?.greetingAudioBase64) {
    await call.speak([
      {
        kind: 'GREETING',
        text: closing.greetingText ?? '',
        audioBase64: closing.greetingAudioBase64,
        mimeType: closing.audioMimeType ?? 'audio/mpeg',
      },
    ])
  }
}

/** 준비 화면의 "다음에 할래요": 영상편지 없이 세션을 끝낸다 */
async function skip() {
  skipError.value = ''
  try {
    await finishSession(sessionId)
    skipped.value = true
  } catch (error) {
    skipError.value = errorMessage(error, '끝내지 못했어요. 다시 눌러 주세요.')
  }
}

function goBack() {
  if (isCalling.value) {
    void call.stop()
    return
  }
  router.push({ name: ROUTE_NAMES.VILLAGE })
}

onMounted(load)
</script>

<template>
  <div class="call" :class="{ 'call--over': isOver }">
    <header class="call__bar">
      <div class="call__bar-left">
        <button
          type="button"
          class="call__back"
          :aria-label="isCalling ? '그만하기' : '마을로 돌아가기'"
          @click="goBack"
        >
          <ChevronLeft :size="26" :stroke-width="2.2" aria-hidden="true" />
        </button>
        <h1 v-if="!isOver" class="call__title">영상편지</h1>
        <span v-if="isCalling" class="call__live-badge" role="status">
          <i class="call__live-dot" aria-hidden="true" />
          {{ withAnd(npcName) }} 통화 중
        </span>
      </div>

      <p
        v-if="!ready && !isOver && session && remaining !== null"
        class="call__chances"
        aria-live="polite"
      >
        <span>남은 기회</span>
        <span
          v-for="index in 3"
          :key="index"
          class="call__chance"
          :class="{ 'call__chance--used': index > remaining }"
          aria-hidden="true"
        />
        <span class="call__sr">{{ remaining }}번</span>
      </p>
    </header>

    <main class="call__main">
      <div v-if="loadError" class="call__notice" role="alert">
        <p>{{ loadError }}</p>
        <button type="button" class="call__btn call__btn--primary" @click="load">
          <RotateCcw :size="18" aria-hidden="true" />
          다시 시도
        </button>
      </div>

      <SessionDone
        v-else-if="isOver"
        class="call__done"
        :model-key="modelKey"
        :npc-name="npcName"
        :place="place?.code ?? null"
        :emotion="call.ending.value === 'SUCCESS' ? 'HAPPY' : 'NEUTRAL'"
        :title="done.title"
        :message="done.message"
        :class="{ 'call__done--celebrate': result?.playEndingAnimation }"
      >
        <div v-if="call.saveFailed.value" class="call__notice" role="alert">
          <p>연습 기록을 저장하지 못했어요.</p>
          <button type="button" class="call__btn call__btn--primary" @click="call.save">
            <RotateCcw :size="18" aria-hidden="true" />
            다시 저장
          </button>
        </div>
      </SessionDone>

      <section v-else-if="session" class="call__stage">
        <div class="call__split">
          <!-- 왼쪽 타일: 친구(NPC) 화면 -->
          <div class="call__tile call__tile--npc" :class="{ 'is-speaking': npcSpeaking }">
            <NpcPortrait
              shape="call"
              hide-name
              :model-key="modelKey"
              :emotion="session.topicEmotion"
              :name="npcName"
              :place="place?.code ?? null"
            />
            <span v-if="npcSpeaking" class="call__badge call__badge--speaking">말하는 중</span>
            <p v-if="isCalling && result?.npcReaction && !result.isBlocked" class="call__caption">
              {{ result.npcReaction }}
            </p>
            <span class="call__nametag">{{ npcName }}</span>
          </div>

          <!-- 오른쪽 타일: 내 카메라 화면 -->
          <div class="call__tile call__tile--me">
            <!-- 판정·피드백 중에도 영상을 숨기지 않는다 -->
            <video
              v-show="!ready && !auth.isDemo && call.phase.value !== 'unavailable'"
              ref="video"
              class="call__video"
              playsinline
              muted
              aria-label="내 얼굴"
            />
            <div
              v-if="ready || auth.isDemo || call.phase.value === 'unavailable'"
              class="call__placeholder"
            >
              <span class="call__placeholder-icon" aria-hidden="true">
                <Video :size="36" :stroke-width="1.8" />
              </span>
              <span>내 얼굴이 보일 자리</span>
              <span v-if="isCalling && auth.isDemo" class="call__placeholder-note">
                표정·눈맞춤 표시는 예시로 움직여요
              </span>
            </div>

            <!-- 안내 자리는 하나: 도움말이 있으면 상태 대신 보여 준다. 얼굴을 가리지 않게 위에 둔다 -->
            <span
              v-if="isCalling && (liveNotice || turnLabel)"
              class="call__badge call__badge--state"
              :class="{ 'call__badge--tip': liveNotice }"
              role="status"
            >
              {{ liveNotice || turnLabel }}
            </span>

            <span class="call__nametag call__nametag--me">
              나
              <span v-if="isCalling" class="call__volume" aria-hidden="true">
                <span :style="{ transform: `scaleX(${call.volume.value})` }" />
              </span>
            </span>

            <!-- 하단 막대 두 개: 눈맞춤·표정 정도를 한눈에 -->
            <div v-if="isCalling" class="call__guide" :class="{ 'is-paused': guidePaused }">
              <LiveMeter label="눈맞춤" :level="call.guide.value.eye" />
              <LiveMeter :label="targetLabel" :level="call.guide.value.expression" />
            </div>
          </div>
        </div>

        <!-- 하단 영상통화 안내 및 컨트롤 바 -->
        <div class="call__dock" aria-live="polite">
          <div class="call__prompt">
            <template v-if="ready">
              <h2 class="call__heading">{{ npcName }}에게 한마디 해 볼까요?</h2>
              <p class="call__sub">{{ readyHint }}</p>
              <p v-if="skipError" class="call__error" role="alert">{{ skipError }}</p>
            </template>

            <template v-else-if="call.phase.value === 'unavailable'">
              <h2 class="call__heading">카메라를 켤 수 없어요</h2>
              <p class="call__sub">
                브라우저에서 카메라와 마이크를 허용하고 다시 시도하거나, 다음에 해 주세요.
              </p>
            </template>

            <template v-else-if="call.phase.value === 'preparing'">
              <h2 class="call__heading">카메라를 준비하고 있어요</h2>
              <p class="call__sub">잠시만 기다려 주세요.</p>
            </template>

            <template v-else>
              <h2 class="call__heading">
                {{ resultMessage || closing?.greetingText || `${npcName}에게 한마디 해 볼까요?` }}
              </h2>
              <p v-if="result?.showModelAnswer && result.modelAnswerSpeech" class="call__model">
                <strong>이렇게 말해 볼까요?</strong>
                {{
                  result.modelAnswerExpressionGuide
                    ? `${result.modelAnswerExpressionGuide}로 `
                    : ''
                }}"{{ result.modelAnswerSpeech }}"
              </p>
              <p v-if="call.notice.value" class="call__error" role="alert">
                {{ call.notice.value }}
              </p>
            </template>
          </div>

          <div class="call__controls">
            <template v-if="ready">
              <button type="button" class="call__btn call__btn--ghost" @click="skip">
                다음에 할래요
              </button>
              <button type="button" class="call__btn call__btn--primary" @click="begin">
                <PhoneCall :size="18" aria-hidden="true" />
                영상통화 시작
              </button>
            </template>

            <template v-else-if="call.phase.value === 'unavailable'">
              <button type="button" class="call__btn call__btn--ghost" @click="skip">
                다음에 할래요
              </button>
              <button type="button" class="call__btn call__btn--primary" @click="begin">
                <RotateCcw :size="18" aria-hidden="true" />
                다시 시도
              </button>
            </template>

            <template v-else>
              <span
                class="call__mic"
                :class="{ 'is-active': call.volume.value > 0.08 }"
                :style="{ '--level': call.volume.value }"
                aria-hidden="true"
              >
                <Mic :size="20" />
              </span>
              <button
                type="button"
                class="call__btn call__btn--hangup"
                aria-label="그만하기"
                @click="call.stop()"
              >
                <PhoneOff :size="19" aria-hidden="true" />
                통화 종료
              </button>
            </template>
          </div>
        </div>
      </section>

      <p v-else class="call__notice" role="status">영상편지를 준비하고 있어요</p>
    </main>
  </div>
</template>

<style scoped lang="scss">
@use '@/assets/styles/variables' as *;
@use '@/assets/styles/mixins' as *;

.call {
  height: 100dvh;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: radial-gradient(circle at 20% 0%, #243b31 0%, #16231d 55%, #111b17 100%);
  color: #f4f7f5;

  &--over {
    overflow-y: auto;
  }
}

.call__bar {
  flex: none;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  height: 60px;
  padding: env(safe-area-inset-top) max(16px, env(safe-area-inset-right)) 0
    max(16px, env(safe-area-inset-left));

  @include landscape-compact {
    height: 44px;
    padding: max(4px, env(safe-area-inset-top)) max(12px, env(safe-area-inset-right)) 0
      max(12px, env(safe-area-inset-left));
  }
}

.call__bar-left {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.call__back {
  flex: none;
  display: grid;
  place-items: center;
  width: 42px;
  height: 42px;
  border-radius: 50%;
  background: rgb(255 255 255 / 12%);
  color: #fff;
  transition: background-color 0.15s;
  @include focus-ring;

  &:hover {
    background: rgb(255 255 255 / 20%);
  }

  @include landscape-compact {
    width: 34px;
    height: 34px;
  }
}

.call__title {
  font-size: 18px;
  font-weight: 800;
  white-space: nowrap;

  @include landscape-compact {
    font-size: 15px;
  }
}

.call__live-badge {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 5px 12px;
  border-radius: 999px;
  background: rgb(47 168 102 / 24%);
  border: 1px solid rgb(120 226 164 / 35%);
  font-size: 13px;
  font-weight: 700;
  color: #d6fbe4;
  white-space: nowrap;

  @include landscape-compact {
    padding: 3px 10px;
    font-size: 12px;
  }
}

.call__live-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #6ee89a;
  animation: live-pulse 1.6s ease-in-out infinite;

  @include reduced-motion {
    animation: none;
  }
}

.call__chances {
  flex: none;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 12px;
  border-radius: 999px;
  background: rgb(255 255 255 / 10%);
  border: 1px solid rgb(255 255 255 / 14%);
  font-size: 13px;
  font-weight: 700;
  color: #e4ede7;

  @include landscape-compact {
    padding: 4px 10px;
    font-size: 12px;
  }
}

.call__chance {
  width: 11px;
  height: 11px;
  border-radius: 50%;
  background: #ffd15c;

  &--used {
    background: rgb(255 255 255 / 24%);
  }
}

.call__sr {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
}

.call__main {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 8px max(18px, env(safe-area-inset-right)) max(18px, env(safe-area-inset-bottom))
    max(18px, env(safe-area-inset-left));

  @include landscape-compact {
    padding: 4px max(14px, env(safe-area-inset-right)) max(10px, env(safe-area-inset-bottom))
      max(14px, env(safe-area-inset-left));
  }
}

.call__done {
  width: 100%;
  max-width: 440px;
  margin: auto 0;

  @include landscape-compact {
    max-width: 660px;
  }
}

.call__stage {
  width: 100%;
  max-width: 1280px;
  height: 100%;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: clamp(10px, 1.8dvh, 18px);

  @include landscape-compact {
    gap: 8px;
  }
}

.call__split {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: clamp(10px, 1.6vw, 20px);

  @include landscape-compact {
    gap: 10px;
  }
}

.call__tile {
  position: relative;
  min-width: 0;
  min-height: 0;
  border-radius: 22px;
  overflow: hidden;
  border: 2px solid rgb(255 255 255 / 12%);
  background: #21302a;
  box-shadow: 0 14px 34px rgb(0 0 0 / 28%);
  transition:
    border-color 0.25s ease,
    box-shadow 0.25s ease;

  @include landscape-compact {
    border-radius: 16px;
  }

  &.is-speaking {
    border-color: #6ee89a;
    box-shadow:
      0 0 0 4px rgb(110 232 154 / 22%),
      0 14px 34px rgb(0 0 0 / 32%);
  }
}

.call__video {
  width: 100%;
  height: 100%;
  object-fit: cover;
  // 거울처럼 보이게
  transform: scaleX(-1);
}

.call__placeholder {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  background: linear-gradient(160deg, #25362f 0%, #1d2b25 100%);
  font-size: 15px;
  font-weight: 600;
  color: #b7c8bf;

  @include landscape-compact {
    gap: 8px;
    font-size: 13px;
  }
}

.call__placeholder-icon {
  display: grid;
  place-items: center;
  width: 72px;
  height: 72px;
  border-radius: 50%;
  background: rgb(255 255 255 / 10%);
  color: #d7e5dd;

  @include landscape-compact {
    width: 54px;
    height: 54px;
  }
}

.call__placeholder-note {
  font-size: 12.5px;
  font-weight: 500;
}

.call__badge {
  position: absolute;
  left: 14px;
  top: 14px;
  padding: 6px 12px;
  border-radius: 999px;
  font-size: 13px;
  font-weight: 700;
  backdrop-filter: blur(10px);

  @include landscape-compact {
    left: 10px;
    top: 10px;
    padding: 4px 10px;
    font-size: 12px;
  }

  &--speaking {
    background: #1f7a49;
    color: #fff;
  }

  &--state {
    background: rgb(16 32 25 / 72%);
    border: 1px solid rgb(255 255 255 / 18%);
    color: #e9f6ee;
  }

  &--tip {
    background: #ffd75e;
    border-color: transparent;
    color: #3a2a12;
  }
}

.call__caption {
  position: absolute;
  left: 14px;
  right: 14px;
  bottom: 54px;
  padding: 10px 14px;
  border-radius: 16px;
  background: rgb(255 253 246 / 94%);
  color: #2e2a24;
  font-size: 14px;
  font-weight: 700;
  line-height: 1.4;
  word-break: keep-all;
  box-shadow: 0 8px 20px rgb(0 0 0 / 20%);

  @include landscape-compact {
    bottom: 42px;
    padding: 6px 10px;
    font-size: 12px;
    border-radius: 12px;
  }
}

.call__guide {
  position: absolute;
  inset: auto 0 0;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 24px;
  padding: 44px 22px 18px;
  // 상자 없이 글자만 읽히게 바닥을 살짝 어둡게 깐다
  background: linear-gradient(to top, rgb(10 20 15 / 78%), rgb(10 20 15 / 46%) 55%, transparent);

  // 친구가 생각하거나 말하는 동안에는 재지 않으므로 표시만 흐리게 둔다
  > * {
    transition: opacity 0.3s;
  }

  &.is-paused > * {
    opacity: 0.55;
  }

  @include landscape-compact {
    gap: 16px;
    padding: 28px 14px 12px;
  }
}

.call__nametag {
  position: absolute;
  left: 14px;
  bottom: 14px;
  padding: 5px 14px;
  border-radius: 999px;
  background: rgb(16 28 22 / 68%);
  border: 1px solid rgb(255 255 255 / 18%);
  backdrop-filter: blur(8px);
  font-size: 13.5px;
  font-weight: 800;
  color: #fff;

  @include landscape-compact {
    left: 10px;
    bottom: 10px;
    padding: 3px 10px;
    font-size: 12px;
  }
}

// 내 이름표는 하단 바와 겹치지 않게 오른쪽 위에 둔다
.call__nametag--me {
  left: auto;
  right: 14px;
  top: 14px;
  bottom: auto;
  display: inline-flex;
  align-items: center;
  gap: 8px;

  @include landscape-compact {
    left: auto;
    right: 10px;
    top: 10px;
    bottom: auto;
  }
}

.call__volume {
  width: 44px;
  height: 6px;
  border-radius: 999px;
  background: rgb(255 255 255 / 26%);
  overflow: hidden;

  span {
    display: block;
    height: 100%;
    background: #82e894;
    transform-origin: left;
    transition: transform 0.1s linear;

    @include reduced-motion {
      transition: none;
    }
  }
}

.call__dock {
  flex: none;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 14px 20px;
  border-radius: 22px;
  background: rgb(255 255 255 / 9%);
  border: 1px solid rgb(255 255 255 / 14%);
  backdrop-filter: blur(14px);

  @include landscape-compact {
    gap: 12px;
    padding: 9px 14px;
    border-radius: 16px;
  }
}

.call__prompt {
  min-width: 0;
  flex: 1;
}

.call__heading {
  font-size: clamp(16px, 1.45vw, 20px);
  font-weight: 800;
  line-height: 1.3;
  color: #fff;
  word-break: keep-all;

  @include landscape-compact {
    font-size: 14.5px;
  }
}

.call__sub {
  margin-top: 4px;
  font-size: 13.5px;
  font-weight: 500;
  line-height: 1.4;
  color: #c5d4cb;

  @include landscape-compact {
    margin-top: 2px;
    font-size: 12px;
  }
}

.call__model {
  margin-top: 6px;
  display: inline-block;
  padding: 6px 12px;
  border-radius: 12px;
  background: rgb(255 232 153 / 18%);
  border: 1px solid rgb(255 220 120 / 35%);
  font-size: 13px;
  line-height: 1.4;
  color: #fff3cc;

  strong {
    margin-right: 6px;
    font-weight: 800;
    color: #ffd96a;
  }

  @include landscape-compact {
    margin-top: 4px;
    padding: 4px 9px;
    font-size: 11.5px;
  }
}

.call__controls {
  flex: none;
  display: flex;
  align-items: center;
  gap: 10px;

  @include landscape-compact {
    gap: 8px;
  }
}

.call__mic {
  display: grid;
  place-items: center;
  width: 48px;
  height: 48px;
  border-radius: 50%;
  background: rgb(255 255 255 / 12%);
  color: #dce9e1;
  transition:
    background-color 0.15s,
    box-shadow 0.15s;

  &.is-active {
    background: rgb(47 168 102 / 34%);
    color: #9bf7b6;
    box-shadow: 0 0 0 5px rgb(110 232 154 / 20%);
  }

  @include landscape-compact {
    width: 40px;
    height: 40px;
  }
}

.call__btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  height: 50px;
  padding: 0 22px;
  border-radius: 999px;
  font-size: 15px;
  font-weight: 800;
  white-space: nowrap;
  transition:
    background-color 0.15s,
    transform 0.12s;
  @include focus-ring;

  &:active {
    transform: translateY(1px);
  }

  @include landscape-compact {
    height: 40px;
    padding: 0 16px;
    font-size: 13.5px;
    gap: 6px;
  }

  &--primary {
    background: #2fa866;
    color: #fff;

    &:hover {
      background: #269156;
    }
  }

  &--ghost {
    background: rgb(255 255 255 / 12%);
    color: #eef5f1;

    &:hover {
      background: rgb(255 255 255 / 20%);
    }
  }

  &--hangup {
    background: #dc4545;
    color: #fff;

    &:hover {
      background: #c23535;
    }
  }
}

.call__error {
  margin-top: 6px;
  font-size: 13px;
  font-weight: 700;
  color: #ffb3b3;
}

.call__notice {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16px;
  font-size: 16px;
  font-weight: 600;
  text-align: center;
  color: #e4ede7;
}

// 완료 카드(밝은 배경) 안의 저장 실패 안내
.call__done .call__notice {
  margin-top: 16px;
  color: #2e2a24;
}

// 성공 + playEndingAnimation: 친구 얼굴이 한 번 통 튄다
.call__done--celebrate :deep(.npc-portrait__face) {
  animation: call-cheer 0.9s ease-out 2;

  @include reduced-motion {
    animation: none;
  }
}

@keyframes live-pulse {
  0%,
  100% {
    opacity: 1;
    transform: scale(1);
  }

  50% {
    opacity: 0.45;
    transform: scale(0.82);
  }
}

@keyframes call-cheer {
  0%,
  100% {
    transform: translateY(0);
  }

  40% {
    transform: translateY(-6%);
  }
}
</style>
