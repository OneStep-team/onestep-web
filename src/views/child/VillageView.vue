<!--
  SCR-VIL-001 한걸음 마을 걷기 HUD.
  3D 캔버스·조이스틱·날씨·1인칭 줌인·웰컴 연출은 부모(VillageStageLayout.vue)가 유지한다.
-->
<script setup lang="ts">
import {
  ChevronLeft,
  Cloud,
  CloudRain,
  Footprints,
  Map as MapIcon,
  MessageCircle,
  Moon,
  RotateCcw,
  Snowflake,
  Sun,
  Sunset,
} from 'lucide-vue-next'
import { computed, inject, onMounted, onUnmounted, watch } from 'vue'
import { useRouter } from 'vue-router'

import GlassButton from '@/components/common/GlassButton.vue'
import { ROUTE_NAMES } from '@/constants/routes'
import type { WeatherType } from '@/types/game'

import { VILLAGE_STAGE_KEY } from './villageStageContext'

const WEATHER_LABELS: Record<WeatherType, string> = {
  SUNNY: '맑음',
  CLOUDY: '흐림',
  RAINY: '비',
  SNOWY: '눈',
}

const router = useRouter()
const stage = inject(VILLAGE_STAGE_KEY)
if (!stage) {
  throw new Error('VillageView 는 VillageStageLayout 안에서만 사용할 수 있어요.')
}

const nearNpc = computed(() => stage.npcTags.value.find((tag) => tag.near) ?? null)
const hudHidden = computed(() => stage.startingTalk.value || stage.inDialogue.value)
const weatherLabel = computed(() => {
  const current = stage.weather.value
  if (!current) {
    return ''
  }
  const time = stage.timeOfDay.value
  let text = current.isDefault ? '맑은 마을' : WEATHER_LABELS[current.weatherType]
  if (current.weatherType === 'SUNNY') {
    if (time === 'NIGHT') {
      text = '맑은 밤'
    } else if (time === 'SUNSET') {
      text = '노을'
    }
  }
  return current.temperature !== null ? `${text} ${Math.round(current.temperature)}°` : text
})
const weatherIcon = computed(() => {
  const type = stage.weather.value?.weatherType
  if (type === 'CLOUDY') {
    return Cloud
  }
  if (type === 'RAINY') {
    return CloudRain
  }
  if (type === 'SNOWY') {
    return Snowflake
  }
  if (stage.timeOfDay.value === 'NIGHT') {
    return Moon
  }
  if (stage.timeOfDay.value === 'SUNSET') {
    return Sunset
  }
  return Sun
})

/** 이름 뒤에 받침에 맞춰 '와/과' 를 붙인다 */
function withAnd(name: string) {
  const last = name.charCodeAt(name.length - 1)
  const hangul = last >= 0xac00 && last <= 0xd7a3
  return name + (hangul && (last - 0xac00) % 28 !== 0 ? '과' : '와')
}

watch(nearNpc, () => {
  stage.talkError.value = ''
})

function shortcut(event: KeyboardEvent) {
  if (
    !stage?.ready.value ||
    hudHidden.value ||
    event.repeat ||
    event.ctrlKey ||
    event.metaKey ||
    event.altKey
  ) {
    return
  }
  if (event.code === 'KeyM') {
    stage.toggleView()
  } else if (event.code === 'KeyR') {
    stage.resetView()
  } else if (event.code === 'KeyE' && nearNpc.value) {
    void stage.startTalkWithNearNpc()
  }
}

function goBack() {
  router.push({ name: ROUTE_NAMES.PROFILES })
}

onMounted(() => {
  window.addEventListener('keydown', shortcut)
})

onUnmounted(() => {
  window.removeEventListener('keydown', shortcut)
})
</script>

<template>
  <div class="village-hud" :class="{ 'village-hud--hidden': hudHidden }" :inert="hudHidden">
    <header class="village-hud__bar">
      <div class="village-hud__left">
        <button
          type="button"
          class="village-hud__icon-button"
          aria-label="뒤로 가기"
          @click="goBack"
        >
          <ChevronLeft :size="26" aria-hidden="true" />
        </button>

        <span
          v-if="stage.weather.value"
          class="village-hud__weather"
          :title="
            stage.weather.value.isDefault
              ? '날씨를 불러오지 못해 맑은 마을로 보여요'
              : (stage.weather.value.regionName ?? '')
          "
        >
          <component :is="weatherIcon" :size="18" aria-hidden="true" />
          {{ weatherLabel }}
        </span>
      </div>

      <div v-if="stage.ready.value" class="village-hud__actions">
        <button
          type="button"
          class="village-hud__icon-button"
          aria-label="시점 처음으로"
          aria-keyshortcuts="R"
          @click="stage.resetView"
        >
          <RotateCcw :size="20" aria-hidden="true" />
        </button>
        <button
          type="button"
          class="village-hud__pill"
          aria-keyshortcuts="M"
          :aria-pressed="!stage.walking.value"
          @click="stage.toggleView"
        >
          <MapIcon v-if="stage.walking.value" :size="20" aria-hidden="true" />
          <Footprints v-else :size="20" aria-hidden="true" />
          {{ stage.walking.value ? '지도 보기' : '걷기' }}
        </button>
      </div>
    </header>

    <template v-if="stage.ready.value">
      <span
        v-for="tag in stage.npcTags.value"
        v-show="tag.visible"
        :key="tag.modelKey"
        class="village-hud__tag"
        :class="{ 'village-hud__tag--near': tag.near }"
        :style="{ transform: `translate(${tag.x}px, ${tag.y}px) translate(-50%, -100%)` }"
        aria-hidden="true"
      >
        {{ stage.npcName(tag.modelKey) }}
      </span>
    </template>

    <div v-if="stage.ready.value && nearNpc" class="village-hud__talk">
      <GlassButton
        :loading="stage.startingTalk.value"
        aria-keyshortcuts="E"
        @click="stage.startTalkWithNearNpc()"
      >
        <MessageCircle :size="20" aria-hidden="true" />
        {{ withAnd(stage.npcName(nearNpc.modelKey)) }} 대화하기
      </GlassButton>
      <p v-if="stage.talkError.value" class="village-hud__talk-error" role="alert">
        {{ stage.talkError.value }}
      </p>
    </div>

    <p v-if="stage.ready.value && stage.walking.value && !nearNpc" class="village-hud__hint">
      <span><kbd>WASD</kbd>·<kbd>방향키</kbd> 이동</span>
      <span><kbd>Shift</kbd> 달리기</span>
      <span><kbd>E</kbd> 대화</span>
      <span>드래그 회전 · 휠 확대</span>
    </p>
  </div>
</template>

<style scoped lang="scss">
@use '@/assets/styles/variables' as *;
@use '@/assets/styles/mixins' as *;

@mixin pointer-desktop {
  @media (orientation: landscape) and (min-width: $bp-tablet) and (hover: hover) and (pointer: fine) {
    @content;
  }
}

.village-hud {
  position: absolute;
  inset: 0;
  z-index: 10;
  pointer-events: none;
  transition: opacity 0.28s ease;

  &--hidden {
    opacity: 0;
    pointer-events: none;

    * {
      pointer-events: none;
    }
  }
}

.village-hud__bar {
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

  @include landscape-compact {
    top: max(10px, env(safe-area-inset-top));
  }
}

.village-hud__left,
.village-hud__actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.village-hud__icon-button,
.village-hud__pill,
.village-hud__weather {
  @include glass-card;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 48px;
  color: $color-text;
  border-radius: 999px;

  @include landscape-compact {
    height: 40px;
  }
}

.village-hud__icon-button,
.village-hud__pill {
  @include focus-ring;
  transition: background-color 0.15s;

  @media (hover: hover) {
    &:hover {
      background: rgb(255 255 255 / 92%);
    }
  }
}

.village-hud__icon-button {
  width: 48px;

  @include landscape-compact {
    width: 40px;
  }
}

.village-hud__pill {
  gap: 8px;
  padding: 0 18px;
  font-size: 15px;
  font-weight: 700;
}

.village-hud__weather {
  gap: 6px;
  padding: 0 15px;
  font-size: 14px;
  font-weight: 700;
  white-space: nowrap;
}

.village-hud__hint {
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

.village-hud__tag {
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

.village-hud__talk {
  position: absolute;
  left: 50%;
  bottom: max(28px, calc(16px + env(safe-area-inset-bottom)));
  width: min(300px, calc(100% - 48px));
  transform: translateX(-50%);
  text-align: center;
  pointer-events: auto;

  :deep(.glass-button__label) {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    font-size: 17px;
  }

  @media (max-width: #{$bp-tablet - 1px}) {
    left: auto;
    right: max(16px, env(safe-area-inset-right));
    width: min(220px, calc(100% - 200px));
    transform: none;
  }

  @include landscape-compact {
    left: auto;
    right: max(16px, env(safe-area-inset-right));
    bottom: max(14px, env(safe-area-inset-bottom));
    width: min(230px, 42vw);
    transform: none;
  }
}

.village-hud__talk-error {
  margin-top: 8px;
  padding: 6px 12px;
  border-radius: 12px;
  background: rgb(255 255 255 / 90%);
  color: $color-danger;
  font-size: 13px;
  font-weight: 600;
}

@include reduced-motion {
  .village-hud {
    transition: none;
  }
}
</style>
