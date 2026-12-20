<!--
  SCR-SES-003 영상편지 (시안 14 준비, 15 완료). 전달사항 2 (12/20) 3~6번 기준.
  - 위: 친구 얼굴, 아래: 내 카메라. 판정을 기다리거나 친구 말을 듣는 동안에도 카메라를 켜 둔다
  - 통화는 끊김 없이 이어지고(continuous), 서버가 finished 를 줄 때만 끝난다. "한 번 더 해 보기" 버튼은 없다
  - 무응답이 계속돼도 끝나지 않으므로 "그만하기"를 둔다: 통화 중지 → 카메라·마이크 끄기 → 세션 종료
  - 하나만 맞았을 때 칭찬처럼 보이지 않게 failureReason 으로 문구를 고른다. 실시간 표정은 참고로만 보여 준다
  - 체험 모드는 카메라를 켜지 않고 몇 초마다 제출한 것처럼 흐름만 보여 준다
-->
<script setup lang="ts">
import { ChevronLeft, Video } from 'lucide-vue-next'
import { computed, onMounted, reactive, ref, shallowRef, useTemplateRef } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { finishSession, getGamePlaces, getSession } from '@/api/game'
import { isApiError } from '@/api/http'
import NpcPortrait from '@/components/session/NpcPortrait.vue'
import SessionDone from '@/components/session/SessionDone.vue'
import { ROUTE_NAMES } from '@/constants/routes'
import { attemptMessage, OUT_OF_CHANCES_MESSAGE } from '@/mediapipe/messages'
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
/** 준비 화면(시안 14)에서 연습 시작 전 */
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
  npcSide: 'TOP',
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

/** 시안 14 아래 안내 */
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

/** 실시간 표정은 참고용. 성공으로 보이지 않게 얼굴이 보이는지만 알려 준다 */
const liveNotice = computed(() => {
  const frame = call.liveFrame.value
  if (!frame || auth.isDemo) {
    return ''
  }
  if (!frame.faceDetected) {
    return '얼굴이 화면에 보이게 해 주세요'
  }
  return frame.isLookingAtNpc === false ? `${npcName.value}를 바라봐 주세요` : ''
})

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
    default:
      return { title: '오늘도 잘했어요', message: OUT_OF_CHANCES_MESSAGE }
  }
})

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
      return
    }
    ready.value = true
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

async function stopCall() {
  try {
    await call.stop()
  } catch {
    // 카메라는 이미 꺼졌다. 종료 요청만 실패했으므로 완료 화면은 그대로 보여 준다
  }
}

function goBack() {
  if (isCalling.value) {
    void stopCall()
    return
  }
  router.push({ name: ROUTE_NAMES.VILLAGE })
}

onMounted(load)
</script>

<template>
  <div class="call">
    <header class="call__bar">
      <button
        type="button"
        class="call__back"
        :aria-label="isCalling ? '그만하기' : '마을로 돌아가기'"
        @click="goBack"
      >
        <ChevronLeft :size="30" :stroke-width="2.2" aria-hidden="true" />
      </button>
      <h1 v-if="!isOver" class="call__title">영상편지</h1>
    </header>

    <main class="call__main">
      <p v-if="loadError" class="call__notice" role="alert">
        {{ loadError }}
        <button type="button" class="call__button call__button--primary" @click="load">
          다시 시도
        </button>
      </p>

      <SessionDone
        v-else-if="isOver"
        :model-key="modelKey"
        :npc-name="npcName"
        :place="place?.code ?? null"
        :emotion="call.ending.value === 'SUCCESS' ? 'HAPPY' : 'NEUTRAL'"
        :title="done.title"
        :message="done.message"
        :class="{ 'call__done--celebrate': result?.playEndingAnimation }"
      />

      <section v-else-if="session" class="call__stage">
        <div class="call__split">
          <NpcPortrait
            shape="panel"
            :model-key="modelKey"
            :emotion="session.topicEmotion"
            :name="npcName"
            :place="place?.code ?? null"
          />
          <div class="call__me">
            <!-- 판정·피드백 중에도 영상을 숨기지 않는다 (전달사항 6번) -->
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
              <Video :size="46" :stroke-width="1.8" aria-hidden="true" />
              <span>내 얼굴이 보일 자리</span>
            </div>
            <span v-if="isCalling && turnLabel" class="call__state" role="status">
              {{ turnLabel }}
            </span>
            <span v-if="isCalling" class="call__volume" aria-hidden="true">
              <span :style="{ transform: `scaleX(${call.volume.value})` }" />
            </span>
          </div>
        </div>

        <!-- 시안 14 준비 화면 -->
        <div v-if="ready" class="call__panel">
          <h2 class="call__heading">{{ npcName }}에게 한마디 해 볼까요?</h2>
          <p class="call__sub">{{ readyHint }}</p>
          <button type="button" class="call__button call__button--primary" @click="begin">
            연습 시작
          </button>
          <button type="button" class="call__button call__button--plain" @click="skip">
            다음에 할래요
          </button>
          <p v-if="skipError" class="call__error" role="alert">{{ skipError }}</p>
        </div>

        <div v-else-if="call.phase.value === 'unavailable'" class="call__panel">
          <h2 class="call__heading">카메라를 켤 수 없어요</h2>
          <p class="call__sub">
            브라우저에서 카메라와 마이크를 허용하고 다시 시도하거나, 다음에 해 주세요.
          </p>
          <button type="button" class="call__button call__button--primary" @click="begin">
            다시 시도
          </button>
          <button type="button" class="call__button call__button--plain" @click="skip">
            다음에 할래요
          </button>
        </div>

        <div v-else class="call__panel" aria-live="polite">
          <p v-if="call.phase.value === 'preparing'" class="call__sub">카메라를 준비하고 있어요</p>
          <template v-else>
            <h2 class="call__heading">
              {{ resultMessage || closing?.greetingText || `${npcName}에게 한마디 해 볼까요?` }}
            </h2>
            <p v-if="result?.npcReaction && !result.isBlocked" class="call__sub">
              {{ npcName }}: {{ result.npcReaction }}
            </p>
            <p v-if="result?.showModelAnswer && result.modelAnswerSpeech" class="call__model">
              <strong>이렇게 말해 볼까요?</strong>
              {{
                result.modelAnswerExpressionGuide ? `${result.modelAnswerExpressionGuide}로 ` : ''
              }}"{{ result.modelAnswerSpeech }}"
            </p>
            <p v-if="liveNotice" class="call__live">{{ liveNotice }}</p>
            <p v-if="call.notice.value" class="call__error" role="alert">
              {{ call.notice.value }}
            </p>
          </template>
          <p v-if="remaining !== null" class="call__chances">
            남은 기회
            <span
              v-for="index in 3"
              :key="index"
              class="call__chance"
              :class="{ 'call__chance--used': index > remaining }"
              aria-hidden="true"
            />
            <span class="call__sr">{{ remaining }}번</span>
          </p>
          <button type="button" class="call__button call__button--plain" @click="stopCall">
            그만하기
          </button>
        </div>
      </section>

      <p v-else class="call__notice" role="status">영상편지를 준비하고 있어요</p>
    </main>
  </div>
</template>

<style scoped lang="scss">
@use '@/assets/styles/variables' as *;
@use '@/assets/styles/mixins' as *;

$ink: #2e2a24;

.call {
  min-height: 100dvh;
  background: #fff;
  color: $ink;
}

.call__bar {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  height: 60px;
  max-width: 560px;
  margin: 0 auto;
  padding-top: env(safe-area-inset-top);
}

.call__back {
  position: absolute;
  left: 8px;
  display: grid;
  place-items: center;
  width: 48px;
  height: 48px;
  border-radius: 50%;
  @include focus-ring;
}

.call__title {
  font-size: 20px;
  font-weight: 800;
}

.call__main {
  display: flex;
  justify-content: center;
  padding: 8px 20px 32px;
}

.call__stage,
.call__main > :deep(.session-done) {
  width: 100%;
  max-width: 420px;

  @include desktop {
    max-width: 520px;
  }
}

.call__split {
  border-radius: 24px;
  overflow: hidden;
  background: #ecf1ef;
}

.call__me {
  position: relative;
  aspect-ratio: 1.48;
  background: #ecf1ef;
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
  font-size: 15px;
  font-weight: 500;
  color: #4d6560;

  svg {
    color: #5f7a73;
  }
}

.call__state {
  position: absolute;
  left: 12px;
  top: 12px;
  padding: 6px 12px;
  border-radius: 14px;
  background: rgb(255 255 255 / 88%);
  font-size: 13px;
  font-weight: 700;
  color: $color-accent-strong;
}

.call__volume {
  position: absolute;
  left: 12px;
  right: 12px;
  bottom: 12px;
  height: 6px;
  border-radius: 3px;
  background: rgb(255 255 255 / 55%);
  overflow: hidden;

  span {
    display: block;
    height: 100%;
    background: #8fd16a;
    transform-origin: left;
    transition: transform 0.1s linear;

    @include reduced-motion {
      transition: none;
    }
  }
}

.call__panel {
  display: flex;
  flex-direction: column;
  padding-top: 26px;
}

.call__heading {
  font-size: 22px;
  font-weight: 800;
  line-height: 1.35;
  word-break: keep-all;
}

.call__sub {
  margin-top: 8px;
  font-size: 15px;
  font-weight: 500;
  line-height: 1.5;
  color: #6b675f;
}

.call__model {
  margin-top: 14px;
  padding: 14px 16px;
  border-radius: 16px;
  background: #fff6d8;
  font-size: 15px;
  line-height: 1.5;

  strong {
    display: block;
    margin-bottom: 2px;
    font-weight: 800;
  }
}

.call__live {
  margin-top: 10px;
  font-size: 14px;
  font-weight: 600;
  color: #9a6b00;
}

.call__chances {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 16px;
  font-size: 14px;
  font-weight: 700;
  color: #4d6560;
}

.call__chance {
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background: $color-accent;

  &--used {
    background: #d8dedb;
  }
}

.call__sr {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
}

.call__button {
  height: 56px;
  margin-top: 14px;
  border-radius: 18px;
  font-size: 17px;
  font-weight: 700;
  @include focus-ring;

  &--primary {
    margin-top: 22px;
    background: $color-accent-strong;
    color: #fff;

    &:hover {
      background: #1f6340;
    }
  }

  &--plain {
    background: #f1f3f2;
    color: $ink;

    &:hover {
      background: #e6e9e7;
    }
  }
}

.call__error {
  margin-top: 12px;
  font-size: 14px;
  font-weight: 600;
  color: $color-danger;
}

.call__notice {
  display: flex;
  flex-direction: column;
  margin-top: 30vh;
  font-size: 16px;
  font-weight: 600;
  text-align: center;
}

// 성공 + playEndingAnimation: 친구 얼굴이 한 번 통 튄다
.call__done--celebrate :deep(.npc-portrait__face) {
  animation: call-cheer 0.9s ease-out 2;

  @include reduced-motion {
    animation: none;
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
