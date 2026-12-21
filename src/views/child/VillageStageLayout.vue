<!--
  마을(SCR-VIL-001)과 짧은 대화(SCR-SES-001/002)가 함께 쓰는 3D 무대 레이아웃.
  - 3D 마을 캔버스와 실시간 날씨 효과를 파괴하지 않고 유지하므로, 대화 시작 시
    서 있던 자리의 배경·날씨 그대로 1인칭 시점으로 자연스럽게 줌인되고 복귀할 때도 0초로 돌아간다.
  - NPC 에게 말을 걸면 시나리오 생성 요청(POST /game/sessions)과 줌인·웰컴 애니메이션을 병렬로 재생한다.
-->
<script setup lang="ts">
import { computed, onMounted, onUnmounted, provide, ref, shallowRef, useTemplateRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { getGamePlaces, getWeather, startSession } from '@/api/game'
import { isApiError } from '@/api/http'
import NpcStageCharacter from '@/components/session/NpcStageCharacter.vue'
import WeatherOverlay from '@/components/village/WeatherOverlay.vue'
import { ROUTE_NAMES } from '@/constants/routes'
import { resolveTimeOfDay } from '@/game/village/Daylight'
import type { NpcScreenState, VillageWorld } from '@/game/village/World'
import { useGameStore } from '@/stores/game'
import { useProfileStore } from '@/stores/profile'
import type { GamePlace, TimeOfDay, Weather, WeatherType } from '@/types/game'
import type { PlaceCode } from '@/types/topic'

import { VILLAGE_STAGE_KEY } from './villageStageContext'

const WELCOME_LINES: Record<PlaceCode, string> = {
  PLAYGROUND: '안녕! 놀이터에 마침 잘 왔어.\n잠깐 내 이야기 들어줄래?',
  BAKERY: '어서 와! 빵집에 놀러 왔구나.\n잠깐 나랑 이야기할래?',
}

const route = useRoute()
const router = useRouter()
const gameStore = useGameStore()
const profileStore = useProfileStore()

const canvas = useTemplateRef<HTMLCanvasElement>('canvas')
const stick = useTemplateRef<HTMLElement>('stick')

const ready = ref(false)
const failed = ref(false)
const walking = ref(true)
const loadedCount = ref(0)
const assetCount = ref(1)
const progress = computed(() => Math.round((loadedCount.value / assetCount.value) * 100))

const npcTags = ref<NpcScreenState[]>([])
const defaultNames = ref<Record<string, string>>({})
const places = shallowRef<GamePlace[] | null>(null)
const weather = shallowRef<Weather | null>(gameStore.weather)
const weatherType = computed<WeatherType>(() => weather.value?.weatherType ?? 'SUNNY')
const now = ref(new Date())
const timeOfDay = computed<TimeOfDay>(() => resolveTimeOfDay(now.value, weather.value?.isDay))

const startingTalk = ref(false)
const inDialogue = ref(false)
const dialogueBlur = ref(false)
const talkError = ref('')

// 웰컴 오버레이 상태 (시나리오 생성 대기 시간 마스킹)
const showWelcome = ref(false)
const welcomePlace = shallowRef<GamePlace | null>(null)
const welcomeError = ref('')
const welcomeLine = computed(() => {
  const code = welcomePlace.value?.code
  return code ? WELCOME_LINES[code] : '안녕! 만나서 반가워.\n잠깐 이야기할래?'
})
const welcomeNpcName = computed(() => welcomePlace.value?.npc?.name ?? '친구')
const welcomeModelKey = computed(() => welcomePlace.value?.npc?.modelKey ?? null)

const isVillageRoute = computed(() => route.name === ROUTE_NAMES.VILLAGE)
const nearNpc = computed(() => npcTags.value.find((tag) => tag.near) ?? null)

let world: VillageWorld | undefined
let unmounted = false
let welcomeTimer: number | undefined
let clockTimer: number | undefined
let pendingEnter: { modelKey: string; instant?: boolean } | null = null
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')

function npcName(modelKey: string) {
  const place = places.value?.find((item) => item.npc?.modelKey === modelKey)
  return place?.npc?.name ?? defaultNames.value[modelKey] ?? ''
}

function syncMotion() {
  world?.setMotion(!reducedMotion.matches)
}

function toggleView() {
  walking.value = !walking.value
  world?.setWalking(walking.value)
}

function resetView() {
  world?.reset()
}

function setDialogueBlur(blurred: boolean) {
  dialogueBlur.value = blurred
}

function enterDialogue(modelKey: string, options?: { instant?: boolean }): Promise<void> {
  inDialogue.value = true
  if (!world) {
    pendingEnter = { modelKey, instant: options?.instant }
    return Promise.resolve()
  }
  return world.enterDialogue(modelKey, options)
}

function exitDialogue(options?: { instant?: boolean }): Promise<void> {
  pendingEnter = null
  window.clearTimeout(welcomeTimer)
  showWelcome.value = false
  welcomeError.value = ''
  dialogueBlur.value = false
  inDialogue.value = false
  if (!world) {
    return Promise.resolve()
  }
  return world.exitDialogue(options)
}

function delay(ms: number) {
  return new Promise<void>((resolve) => {
    window.setTimeout(resolve, ms)
  })
}

async function loadPlaces() {
  try {
    places.value = await getGamePlaces()
  } catch (error) {
    console.error(error)
  }
}

async function loadWeather() {
  try {
    const next = await getWeather()
    if (unmounted) {
      return
    }
    weather.value = next
    gameStore.setWeather(next)
    world?.setAtmosphere(next.weatherType, resolveTimeOfDay(now.value, next.isDay))
  } catch {
    if (!unmounted && !weather.value) {
      const fallback: Weather = {
        weatherType: 'SUNNY',
        temperature: null,
        regionName: null,
        isDefault: true,
      }
      weather.value = fallback
      gameStore.setWeather(fallback)
    }
  }
}

async function runWelcomeSequence(place: GamePlace, childId: number) {
  welcomePlace.value = place
  welcomeError.value = ''
  talkError.value = ''
  startingTalk.value = true
  inDialogue.value = true

  window.clearTimeout(welcomeTimer)
  const zoomPromise = enterDialogue(place.npc!.modelKey)
  welcomeTimer = window.setTimeout(
    () => {
      if (!unmounted && startingTalk.value) {
        dialogueBlur.value = true
        showWelcome.value = true
      }
    },
    reducedMotion.matches ? 0 : 420,
  )

  const minWait = reducedMotion.matches ? 250 : 1450
  try {
    const [session] = await Promise.all([
      startSession({ childId, placeId: place.placeId }),
      zoomPromise,
      delay(minWait),
    ])
    if (unmounted) {
      return
    }
    dialogueBlur.value = true
    gameStore.keepStart(place, session)
    await router.push({
      name: ROUTE_NAMES.SESSION_CHAT,
      params: { id: String(session.sessionId) },
    })
  } catch (error) {
    if (unmounted) {
      return
    }
    dialogueBlur.value = true
    showWelcome.value = true
    welcomeError.value =
      isApiError(error) && error.code === 'NETWORK_ERROR'
        ? '인터넷 연결을 확인하고 다시 눌러 주세요.'
        : '이야기를 준비하지 못했어요. 잠시 뒤 다시 눌러 주세요.'
  } finally {
    startingTalk.value = false
  }
}

async function startTalkWithNearNpc() {
  const tag = nearNpc.value
  const childId = profileStore.selectedChildId
  if (!tag || startingTalk.value || inDialogue.value) {
    return
  }
  talkError.value = ''
  if (childId === null) {
    talkError.value = '아이 프로필을 다시 골라 주세요.'
    return
  }
  if (!places.value) {
    await loadPlaces()
  }
  const place = places.value?.find((item) => item.npc?.modelKey === tag.modelKey)
  if (!place || !place.npc) {
    talkError.value = '친구 정보를 불러오지 못했어요. 잠시 뒤 다시 눌러 주세요.'
    return
  }
  await runWelcomeSequence(place, childId)
}

async function retryWelcome() {
  const place = welcomePlace.value
  const childId = profileStore.selectedChildId
  if (!place?.npc || childId === null || startingTalk.value) {
    return
  }
  await runWelcomeSequence(place, childId)
}

async function cancelWelcome() {
  startingTalk.value = false
  await exitDialogue()
}

// 대화 화면으로 완전히 넘어가면 웰컴 오버레이를 자연스럽게 내리고,
// 브라우저 뒤로 가기로 마을에 복귀하면 줌아웃까지 자동으로 복구한다.
watch(
  () => route.name,
  (nextName) => {
    if (nextName === ROUTE_NAMES.SESSION_CHAT) {
      window.clearTimeout(welcomeTimer)
      showWelcome.value = false
      welcomeError.value = ''
      inDialogue.value = true
      dialogueBlur.value = true
    } else if (nextName === ROUTE_NAMES.VILLAGE && (inDialogue.value || showWelcome.value)) {
      startingTalk.value = false
      void exitDialogue()
    }
  },
)

watch([weatherType, timeOfDay], ([nextWeather, nextTime]) => {
  world?.setAtmosphere(nextWeather, nextTime)
})

provide(VILLAGE_STAGE_KEY, {
  ready,
  walking,
  npcTags,
  defaultNames,
  places,
  weather,
  timeOfDay,
  talkError,
  startingTalk,
  inDialogue,
  toggleView,
  resetView,
  npcName,
  startTalkWithNearNpc,
  enterDialogue,
  exitDialogue,
  setDialogueBlur,
})

onMounted(async () => {
  clockTimer = window.setInterval(() => {
    now.value = new Date()
  }, 60_000)
  if (!canvas.value || !stick.value) {
    return
  }
  try {
    void loadPlaces()
    void loadWeather()
    const { createWorld, ASSET_COUNT, NPCS } = await import('@/game/village/World')
    if (unmounted) {
      return
    }
    defaultNames.value = Object.fromEntries(NPCS.map((npc) => [npc.modelKey, npc.name]))
    assetCount.value = ASSET_COUNT
    world = createWorld({
      canvas: canvas.value,
      stick: stick.value,
      onAssetLoaded: () => loadedCount.value++,
      onNpcs: (states) => {
        npcTags.value = states
      },
    })
    world.setAtmosphere(weatherType.value, timeOfDay.value)
    syncMotion()
    reducedMotion.addEventListener('change', syncMotion)

    function flushPendingEnter() {
      if (world && pendingEnter) {
        const queued = pendingEnter
        pendingEnter = null
        void world.enterDialogue(queued.modelKey, { instant: queued.instant })
      }
    }

    // 새로고침으로 바로 /session/:id/chat 에 들어온 경우 줌인 카메라를 즉시 맞춘다
    flushPendingEnter()

    const result = await world.ready
    if (unmounted) {
      return
    }
    if (result && result.models.length > 0) {
      ready.value = true
      flushPendingEnter()
    } else {
      failed.value = true
    }
  } catch (error) {
    console.error(error)
    failed.value = true
  }
})

onUnmounted(() => {
  unmounted = true
  window.clearTimeout(welcomeTimer)
  window.clearInterval(clockTimer)
  reducedMotion.removeEventListener('change', syncMotion)
  world?.dispose()
  world = undefined
})
</script>

<template>
  <main
    class="village-stage"
    :class="[
      `village-stage--${weatherType.toLowerCase()}`,
      `village-stage--${timeOfDay.toLowerCase()}`,
    ]"
  >
    <div
      class="village-stage__scene"
      :class="{ 'village-stage__scene--dialogue': dialogueBlur }"
    >
      <WeatherOverlay
        class="village-stage__sky-fx"
        layer="sky"
        :weather-type="weatherType"
        :time-of-day="timeOfDay"
        :softened="dialogueBlur"
      />
      <canvas
        ref="canvas"
        class="village-stage__canvas"
        aria-label="한걸음 마을. 드래그하면 시점이 돌아가요."
      ></canvas>
      <WeatherOverlay
        class="village-stage__front-fx"
        layer="fx"
        :weather-type="weatherType"
        :time-of-day="timeOfDay"
        :softened="dialogueBlur"
      />
    </div>

    <div
      class="village-stage__vignette"
      :class="{ 'village-stage__vignette--on': dialogueBlur }"
      aria-hidden="true"
    />

    <div
      v-show="isVillageRoute && walking && ready && !inDialogue && !startingTalk"
      ref="stick"
      class="village-stage__stick"
      aria-label="이동 조이스틱"
    >
      <span class="village-stage__knob"></span>
    </div>

    <!-- 자식 라우트: VillageView(걷기 HUD) 또는 ChatView(1인칭 대화) -->
    <RouterView v-slot="{ Component }">
      <component :is="Component" :key="route.path" />
    </RouterView>

    <!-- 1인칭 줌인 직후 시나리오 생성을 기다리는 동안 띄우는 웰컴 연출 -->
    <Transition name="welcome-fade">
      <section v-if="showWelcome && welcomePlace" class="welcome" aria-live="polite">
        <header class="welcome__bar">
          <span class="welcome__place">{{ welcomePlace.name }}</span>
        </header>

        <div class="welcome__stage">
          <NpcStageCharacter
            :model-key="welcomeModelKey"
            :place="welcomePlace.code"
            emotion="HAPPY"
            :name="welcomeNpcName"
            motion-state="welcome"
            :weather="weatherType"
            :time-of-day="timeOfDay"
          />

          <div class="welcome__card">
            <span class="welcome__name">{{ welcomeNpcName }}</span>
            <p class="welcome__line">{{ welcomeLine }}</p>

            <template v-if="welcomeError">
              <p class="welcome__error" role="alert">{{ welcomeError }}</p>
              <div class="welcome__actions">
                <button type="button" class="welcome__btn welcome__btn--primary" @click="retryWelcome">
                  다시 시도
                </button>
                <button type="button" class="welcome__btn welcome__btn--plain" @click="cancelWelcome">
                  마을로 돌아가기
                </button>
              </div>
            </template>

            <div v-else class="welcome__loading" role="status">
              <span class="welcome__dots" aria-hidden="true">
                <i></i><i></i><i></i>
              </span>
              <span>친구가 이야기를 준비하고 있어요</span>
            </div>
          </div>
        </div>
      </section>
    </Transition>

    <!-- 최초 3D 마을 GLB 로딩 화면 (대화→마을 복귀 시에는 뜨지 않는다) -->
    <div v-if="!ready && isVillageRoute" class="village-stage__loading">
      <div class="village-stage__loading-card">
        <template v-if="failed">
          <p role="alert">마을을 열지 못했어요. 인터넷 연결과 브라우저 설정을 확인해 주세요.</p>
        </template>
        <template v-else>
          <p role="status">마을을 불러오고 있어요</p>
          <div
            class="village-stage__progress"
            role="progressbar"
            aria-label="마을 불러오기"
            :aria-valuenow="progress"
            aria-valuemin="0"
            aria-valuemax="100"
          >
            <span :style="{ width: `${progress}%` }"></span>
          </div>
        </template>
      </div>
    </div>
  </main>
</template>

<style scoped lang="scss">
@use '@/assets/styles/variables' as *;
@use '@/assets/styles/mixins' as *;

@mixin pointer-desktop {
  @media (orientation: landscape) and (min-width: $bp-tablet) and (hover: hover) and (pointer: fine) {
    @content;
  }
}

.village-stage {
  position: relative;
  height: 100dvh;
  overflow: hidden;
  background: linear-gradient(#8ccbf4, #c4e5fb 52%, #eef7fe);
  user-select: none;
  -webkit-touch-callout: none;
  touch-action: none;
  transition: background 0.8s ease;

  &--cloudy {
    background: linear-gradient(#9fb4c8, #c9d6e2 52%, #e6ecf1);
  }

  &--rainy {
    background: linear-gradient(#7b93ab, #a8bacb 54%, #cfdbe5);
  }

  &--snowy {
    background: linear-gradient(#b6cfe4, #ddebf6 54%, #f4f8fc);
  }

  // 노을 시간대 (따뜻한 보라-살구-금빛 하늘)
  &--sunset {
    background: linear-gradient(#7f77b5 0%, #df94a3 36%, #f8c493 74%, #fde4be 100%);
  }

  &--sunset.village-stage--cloudy {
    background: linear-gradient(#7a739e 0%, #b98f9e 42%, #ddbfa7 100%);
  }

  &--sunset.village-stage--rainy {
    background: linear-gradient(#646284 0%, #928098 46%, #b6a6b0 100%);
  }

  &--sunset.village-stage--snowy {
    background: linear-gradient(#9287bd 0%, #ddb0bf 44%, #f8dbc8 100%);
  }

  // 밤 시간대 (포근한 동화풍 남색 달빛 하늘)
  &--night {
    background: linear-gradient(#1b294d 0%, #2a3f6e 48%, #3c5482 82%, #4a638f 100%);
  }

  &--night.village-stage--cloudy {
    background: linear-gradient(#1d2740 0%, #2d3c5c 52%, #415170 100%);
  }

  &--night.village-stage--rainy {
    background: linear-gradient(#172138 0%, #253452 54%, #374766 100%);
  }

  &--night.village-stage--snowy {
    background: linear-gradient(#24355e 0%, #374e7f 52%, #506996 100%);
  }
}

.village-stage__scene {
  position: absolute;
  inset: -14px;
  transition: filter 0.55s ease;
  will-change: filter;

  &--dialogue {
    filter: blur(3.8px) saturate(1.05) brightness(0.96);
  }
}

.village-stage__sky-fx {
  z-index: 0;
}

.village-stage__canvas {
  position: relative;
  z-index: 1;
  display: block;
  width: 100%;
  height: 100%;
  cursor: grab;

  &:active {
    cursor: grabbing;
  }
}

.village-stage__front-fx {
  z-index: 2;
}

.village-stage__vignette {
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: 3;
  background: linear-gradient(
    180deg,
    rgb(12 40 28 / 10%) 0%,
    rgb(12 40 28 / 0%) 38%,
    rgb(12 40 28 / 20%) 100%
  );
  opacity: 0;
  transition: opacity 0.5s ease;

  &--on {
    opacity: 1;
  }
}

.village-stage__stick {
  position: absolute;
  left: max(6%, env(safe-area-inset-left));
  bottom: max(7%, calc(16px + env(safe-area-inset-bottom)));
  z-index: 12;
  width: clamp(110px, 26vmin, 144px);
  aspect-ratio: 1;
  border-radius: 50%;
  background: rgb(255 255 255 / 34%);
  border: 2px solid rgb(255 255 255 / 85%);
  box-shadow: 0 4px 0 $glass-shadow;
  backdrop-filter: blur(10px);
  touch-action: none;
  cursor: move;

  > * {
    pointer-events: none;
  }

  @include pointer-desktop {
    display: none;
  }

  @include landscape-compact {
    width: clamp(92px, 25dvh, 118px);
    bottom: 12px;
  }
}

.village-stage__knob {
  position: absolute;
  inset: 30%;
  border-radius: 50%;
  background: $button-gradient;
  border: 1px solid $button-border;
  box-shadow: 0 4px 0 $button-shadow;
  transform: translate(var(--x, 0px), var(--y, 0px));
}

.welcome {
  position: absolute;
  inset: 0;
  z-index: 25;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding: max(14px, env(safe-area-inset-top)) max(14px, env(safe-area-inset-left))
    max(18px, env(safe-area-inset-bottom)) max(14px, env(safe-area-inset-right));

  @include desktop {
    padding: max(18px, 2dvh) 32px max(22px, 2.5dvh);
  }

  @include landscape-compact {
    padding: max(8px, env(safe-area-inset-top)) max(12px, env(safe-area-inset-right))
      max(8px, env(safe-area-inset-bottom)) max(12px, env(safe-area-inset-left));
  }
}

.welcome__bar {
  display: flex;
  justify-content: center;

  @include landscape-compact {
    position: absolute;
    top: max(8px, env(safe-area-inset-top));
    left: max(12px, env(safe-area-inset-left));
    justify-content: flex-start;
    pointer-events: none;
  }
}

.welcome__place {
  padding: 8px 22px;
  border-radius: 999px;
  background: rgb(255 255 255 / 82%);
  border: 1.5px solid #fff;
  backdrop-filter: blur(12px);
  color: $color-text;
  font-size: clamp(16px, 1.4vw, 20px);
  font-weight: 800;
  box-shadow: 0 4px 14px rgb(18 48 28 / 12%);

  @include landscape-compact {
    padding: 5px 14px;
    font-size: 13.5px;
  }
}

.welcome__stage {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-end;
  margin-top: auto;
}

.welcome__card {
  position: relative;
  z-index: 15;
  margin-top: clamp(-42px, -3.6dvh, -22px);
  width: min(clamp(560px, 62vw, 1080px), 100%);
  padding: clamp(24px, 2.9dvh, 36px) clamp(20px, 2.4vw, 36px) clamp(20px, 2.4dvh, 30px);
  border-radius: clamp(24px, 2.8dvh, 34px);
  background: rgb(253 248 238 / 92%);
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

.welcome__name {
  position: absolute;
  top: clamp(-24px, -2.2dvh, -18px);
  left: clamp(22px, 2.4vw, 34px);
  padding: clamp(6px, 0.72dvh, 9px) clamp(20px, 2vw, 28px);
  border-radius: 16px 16px 16px 4px;
  background: #ffd75e;
  border: 1.5px solid #fff3c4;
  color: #3a2a12;
  font-size: clamp(15.5px, min(1.45vw, 1.95dvh), 21px);
  font-weight: 800;
  transform: rotate(-2deg);
  box-shadow: 0 4px 12px rgb(90 62 10 / 18%);

  @include landscape-compact {
    top: -16px;
    left: 16px;
    padding: 3px 13px;
    font-size: 12.5px;
    line-height: 1.3;
  }
}

.welcome__line {
  font-size: clamp(19px, min(2.1vw, 2.8dvh), 30px);
  font-weight: 800;
  line-height: 1.38;
  color: #33291d;
  white-space: pre-line;
  word-break: keep-all;

  @include landscape-compact {
    font-size: 15px;
    line-height: 1.35;
  }
}

.welcome__loading {
  margin-top: clamp(14px, 1.9dvh, 22px);
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: clamp(12px, 1.4dvh, 17px) clamp(16px, 1.8vw, 22px);
  border-radius: 18px;
  background: rgb(241 233 218 / 82%);
  font-size: clamp(15px, min(1.35vw, 1.85dvh), 19px);
  font-weight: 700;
  color: #5b5046;

  @include landscape-compact {
    margin-top: 8px;
    padding: 7px 14px;
    font-size: 13px;
  }
}

.welcome__dots {
  display: inline-flex;
  gap: 5px;

  i {
    display: block;
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: $color-accent;
    animation: dot-wave 1.1s ease-in-out infinite;
  }

  i:nth-child(2) {
    animation-delay: 0.16s;
  }

  i:nth-child(3) {
    animation-delay: 0.32s;
  }
}

.welcome__error {
  margin-top: 14px;
  font-size: 14px;
  font-weight: 700;
  color: $color-danger;
}

.welcome__actions {
  display: flex;
  gap: 10px;
  margin-top: 12px;
}

.welcome__btn {
  flex: 1;
  height: 48px;
  border-radius: 16px;
  font-size: 15px;
  font-weight: 700;
  @include focus-ring;

  &--primary {
    background: $color-accent-strong;
    color: #fff;
  }

  &--plain {
    background: #ece7dc;
    color: #33291d;
  }
}

.welcome-fade-enter-active,
.welcome-fade-leave-active {
  transition: opacity 0.32s ease;

  .welcome__card {
    transition: transform 0.38s cubic-bezier(0.22, 1, 0.36, 1);
  }
}

.welcome-fade-enter-from,
.welcome-fade-leave-to {
  opacity: 0;

  .welcome__card {
    transform: translateY(20px);
  }
}

.village-stage__loading {
  position: absolute;
  inset: 0;
  z-index: 40;
  display: grid;
  place-items: center;
  padding: 24px;
}

.village-stage__loading-card {
  @include glass-card;
  width: min(320px, 100%);
  padding: 24px;
  text-align: center;
  color: $color-text;
  font-weight: 700;
}

.village-stage__progress {
  margin-top: 16px;
  height: 10px;
  border-radius: 999px;
  background: rgb(48 124 85 / 14%);
  overflow: hidden;

  span {
    display: block;
    height: 100%;
    background: $color-accent;
    transition: width 0.2s;
  }
}

@keyframes dot-wave {
  0%,
  100% {
    transform: translateY(0);
    opacity: 0.45;
  }

  50% {
    transform: translateY(-4px);
    opacity: 1;
  }
}

@include reduced-motion {
  .village-stage__scene,
  .village-stage__vignette,
  .welcome-fade-enter-active,
  .welcome-fade-leave-active {
    transition: none;
  }

  .welcome__dots i {
    animation: none;
  }
}
</style>
