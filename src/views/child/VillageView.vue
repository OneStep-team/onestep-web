<!--
  SCR-VIL-001 한걸음 마을.
  떠 있는 섬 위 3D 마을 (걷기 / 마을 전경, 조이스틱, 로딩).
  NPC 에 가까이 가면 "대화하기" → 학습 세션 시작(POST /game/sessions) → 짧은 대화 화면.
  친구 찾기·지도 표시·설정 UI 는 다음 단계에서 붙인다.
-->
<script setup lang="ts">
import { ChevronLeft, Footprints, Map as MapIcon, MessageCircle, RotateCcw } from 'lucide-vue-next'
import { computed, onMounted, onUnmounted, ref, useTemplateRef, watch } from 'vue'
import { useRouter } from 'vue-router'

import { getGamePlaces, startSession } from '@/api/game'
import { isApiError } from '@/api/http'
import GlassButton from '@/components/common/GlassButton.vue'
import { ROUTE_NAMES } from '@/constants/routes'
import type { NpcScreenState, VillageWorld } from '@/game/village/World'
import { useProfileStore } from '@/stores/profile'
import type { GamePlace } from '@/types/game'

const router = useRouter()
const canvas = useTemplateRef<HTMLCanvasElement>('canvas')
const stick = useTemplateRef<HTMLElement>('stick')

const ready = ref(false)
const failed = ref(false)
const walking = ref(true)
const loadedCount = ref(0)
const assetCount = ref(1)
const progress = computed(() => Math.round((loadedCount.value / assetCount.value) * 100))

const profileStore = useProfileStore()
const npcTags = ref<NpcScreenState[]>([])
/** 서버에서 받기 전 기본 이름 (World 모듈의 NPCS 를 받으면 채운다) */
const defaultNames = ref<Record<string, string>>({})
const places = ref<GamePlace[] | null>(null)
const starting = ref(false)
const talkError = ref('')

const nearNpc = computed(() => npcTags.value.find((tag) => tag.near) ?? null)

function npcName(modelKey: string) {
  const place = places.value?.find((item) => item.npc?.modelKey === modelKey)
  return place?.npc?.name ?? defaultNames.value[modelKey] ?? ''
}

/** 이름 뒤에 받침에 맞춰 '와/과' 를 붙인다 */
function withAnd(name: string) {
  const last = name.charCodeAt(name.length - 1)
  const hangul = last >= 0xac00 && last <= 0xd7a3
  return name + (hangul && (last - 0xac00) % 28 !== 0 ? '과' : '와')
}

async function loadPlaces() {
  try {
    places.value = await getGamePlaces()
  } catch (error) {
    console.error(error)
  }
}

async function talk() {
  const tag = nearNpc.value
  const childId = profileStore.selectedChildId
  if (!tag || starting.value) {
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
  if (!place) {
    talkError.value = '친구 정보를 불러오지 못했어요. 잠시 뒤 다시 눌러 주세요.'
    return
  }
  starting.value = true
  try {
    const session = await startSession({ childId, placeId: place.placeId })
    await router.push({
      name: ROUTE_NAMES.SESSION_CHAT,
      params: { id: String(session.sessionId) },
    })
  } catch (error) {
    talkError.value =
      isApiError(error) && error.code === 'NETWORK_ERROR'
        ? '인터넷 연결을 확인하고 다시 눌러 주세요.'
        : '대화를 시작하지 못했어요. 잠시 뒤 다시 눌러 주세요.'
  } finally {
    starting.value = false
  }
}

watch(nearNpc, () => {
  talkError.value = ''
})

let world: VillageWorld | undefined
let unmounted = false
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')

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

function shortcut(event: KeyboardEvent) {
  if (!ready.value || event.repeat || event.ctrlKey || event.metaKey || event.altKey) {
    return
  }
  if (event.code === 'KeyM') {
    toggleView()
  } else if (event.code === 'KeyR') {
    resetView()
  } else if (event.code === 'KeyE' && nearNpc.value) {
    talk()
  }
}

function goBack() {
  router.push({ name: ROUTE_NAMES.PROFILES })
}

onMounted(async () => {
  if (!canvas.value || !stick.value) {
    return
  }
  try {
    // three.js 와 마을 코드는 이 화면에 들어올 때만 받는다
    loadPlaces()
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
    syncMotion()
    reducedMotion.addEventListener('change', syncMotion)
    const result = await world.ready
    if (unmounted) {
      return
    }
    if (result && result.models.length > 0) {
      ready.value = true
      window.addEventListener('keydown', shortcut)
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
  reducedMotion.removeEventListener('change', syncMotion)
  window.removeEventListener('keydown', shortcut)
  world?.dispose()
  world = undefined
})
</script>

<template>
  <main class="village">
    <canvas
      ref="canvas"
      class="village__canvas"
      aria-label="한걸음 마을. 드래그하면 시점이 돌아가요."
    ></canvas>

    <div v-show="walking && ready" ref="stick" class="village__stick" aria-label="이동 조이스틱">
      <span class="village__knob"></span>
    </div>

    <header class="village__bar">
      <button type="button" class="village__icon-button" aria-label="뒤로 가기" @click="goBack">
        <ChevronLeft :size="26" aria-hidden="true" />
      </button>
      <div v-if="ready" class="village__actions">
        <button
          type="button"
          class="village__icon-button"
          aria-label="시점 처음으로"
          aria-keyshortcuts="R"
          @click="resetView"
        >
          <RotateCcw :size="20" aria-hidden="true" />
        </button>
        <button
          type="button"
          class="village__pill"
          aria-keyshortcuts="M"
          :aria-pressed="!walking"
          @click="toggleView"
        >
          <MapIcon v-if="walking" :size="20" aria-hidden="true" />
          <Footprints v-else :size="20" aria-hidden="true" />
          {{ walking ? '지도 보기' : '걷기' }}
        </button>
      </div>
    </header>

    <template v-if="ready">
      <span
        v-for="tag in npcTags"
        v-show="tag.visible"
        :key="tag.modelKey"
        class="village__tag"
        :class="{ 'village__tag--near': tag.near }"
        :style="{ transform: `translate(${tag.x}px, ${tag.y}px) translate(-50%, -100%)` }"
        aria-hidden="true"
      >
        {{ npcName(tag.modelKey) }}
      </span>
    </template>

    <div v-if="ready && nearNpc" class="village__talk">
      <GlassButton :loading="starting" aria-keyshortcuts="E" @click="talk">
        <MessageCircle :size="20" aria-hidden="true" />
        {{ withAnd(npcName(nearNpc.modelKey)) }} 대화하기
      </GlassButton>
      <p v-if="talkError" class="village__talk-error" role="alert">{{ talkError }}</p>
    </div>

    <p v-if="ready && walking && !nearNpc" class="village__hint">
      <span><kbd>WASD</kbd>·<kbd>방향키</kbd> 이동</span>
      <span><kbd>Shift</kbd> 달리기</span>
      <span><kbd>E</kbd> 대화</span>
      <span>드래그 회전 · 휠 확대</span>
    </p>

    <div v-if="!ready" class="village__loading">
      <div class="village__loading-card">
        <template v-if="failed">
          <p role="alert">마을을 열지 못했어요. 인터넷 연결과 브라우저 설정을 확인해 주세요.</p>
        </template>
        <template v-else>
          <p role="status">마을을 불러오고 있어요</p>
          <div
            class="village__progress"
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

// 화면이 가로로 넓고, 마우스를 쓰는 기기
@mixin pointer-desktop {
  @media (orientation: landscape) and (min-width: $bp-tablet) and (hover: hover) and (pointer: fine) {
    @content;
  }
}

.village {
  position: relative;
  height: 100dvh;
  overflow: hidden;
  background: linear-gradient(#8ccbf4, #c4e5fb 52%, #eef7fe);
  user-select: none;
  -webkit-touch-callout: none;
  touch-action: none;
}

.village__canvas {
  display: block;
  width: 100%;
  height: 100%;
  cursor: grab;

  &:active {
    cursor: grabbing;
  }
}

.village__bar {
  position: absolute;
  top: max(14px, env(safe-area-inset-top));
  left: max(12px, env(safe-area-inset-left));
  right: max(12px, env(safe-area-inset-right));
  display: flex;
  align-items: center;
  justify-content: space-between;
  pointer-events: none;

  > * {
    pointer-events: auto;
  }

  @include desktop {
    top: max(24px, env(safe-area-inset-top));
    left: max(32px, env(safe-area-inset-left));
    right: max(32px, env(safe-area-inset-right));
  }
}

.village__actions {
  display: flex;
  gap: 8px;
}

.village__icon-button,
.village__pill {
  @include glass-card;
  @include focus-ring;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 48px;
  color: $color-text;
  border-radius: 999px;
  transition: background-color 0.15s;

  @media (hover: hover) {
    &:hover {
      background: rgb(255 255 255 / 92%);
    }
  }
}

.village__icon-button {
  width: 48px;
}

.village__pill {
  gap: 8px;
  padding: 0 18px;
  font-size: 15px;
  font-weight: 700;
}

.village__stick {
  position: absolute;
  left: max(6%, env(safe-area-inset-left));
  bottom: max(7%, calc(16px + env(safe-area-inset-bottom)));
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
}

.village__knob {
  position: absolute;
  inset: 30%;
  border-radius: 50%;
  background: $button-gradient;
  border: 1px solid $button-border;
  box-shadow: 0 4px 0 $button-shadow;
  transform: translate(var(--x, 0px), var(--y, 0px));
}

.village__hint {
  display: none;

  @include pointer-desktop {
    position: absolute;
    left: max(32px, env(safe-area-inset-left));
    bottom: 32px;
    display: flex;
    gap: 16px;
    padding: 10px 18px;
    border-radius: 999px;
    background: rgb(12 57 38 / 62%);
    color: #fff;
    font-size: 13px;
    pointer-events: none;
  }

  kbd {
    margin: 0 2px;
    padding: 1px 6px;
    border: 1px solid rgb(255 255 255 / 60%);
    border-radius: 6px;
    font: inherit;
    font-weight: 700;
  }
}

.village__tag {
  position: absolute;
  left: 0;
  top: 0;
  padding: 5px 14px;
  border-radius: 999px;
  background: rgb(255 255 255 / 86%);
  border: 1px solid #fff;
  box-shadow: 0 3px 0 $glass-shadow;
  color: $color-text;
  font-size: 14px;
  font-weight: 700;
  white-space: nowrap;
  pointer-events: none;
  will-change: transform;

  &--near {
    background: $color-accent;
    border-color: $color-accent-strong;
    color: #fff;
  }
}

.village__talk {
  position: absolute;
  left: 50%;
  bottom: max(28px, calc(16px + env(safe-area-inset-bottom)));
  width: min(300px, calc(100% - 48px));
  transform: translateX(-50%);
  text-align: center;

  :deep(.glass-button__label) {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    font-size: 17px;
  }

  // 조이스틱과 겹치지 않게 모바일에서는 오른쪽 아래로
  @media (max-width: #{$bp-tablet - 1px}) {
    left: auto;
    right: max(16px, env(safe-area-inset-right));
    width: min(220px, calc(100% - 200px));
    transform: none;
  }
}

.village__talk-error {
  margin-top: 8px;
  padding: 6px 12px;
  border-radius: 12px;
  background: rgb(255 255 255 / 90%);
  color: $color-danger;
  font-size: 13px;
  font-weight: 600;
}

.village__loading {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  padding: 24px;
}

.village__loading-card {
  @include glass-card;
  width: min(320px, 100%);
  padding: 24px;
  text-align: center;
  color: $color-text;
  font-weight: 700;
}

.village__progress {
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
</style>
