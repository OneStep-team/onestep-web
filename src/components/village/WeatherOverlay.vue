<!--
  실시간 날씨 + 시간대(DAY / SUNSET / NIGHT) 오버레이.
  3D 마을 캔버스 위에 얇게 얹어 걷기 화면과 1인칭 대화 배경 모두 같은 날씨·시간대 분위기를 유지한다.
  대화 중에는 softened 상태로 투명도를 살짝 낮춰 표정과 대사 집중도를 지킨다.
-->
<script setup lang="ts">
import { computed } from 'vue'

import type { TimeOfDay, WeatherType } from '@/types/game'

const props = withDefaults(
  defineProps<{
    weatherType: WeatherType
    timeOfDay?: TimeOfDay
    softened?: boolean
    /** sky: 캔버스 뒤 하늘 요소(별·달·노을·해), fx: 캔버스 앞 날씨 입자(비·눈·안개·햇살빔), all: 모두 */
    layer?: 'sky' | 'fx' | 'all'
  }>(),
  { timeOfDay: 'DAY', softened: false, layer: 'all' },
)

interface DropSpec {
  id: number
  left: string
  delay: string
  duration: string
  height: string
  opacity: number
}

interface FlakeSpec {
  id: number
  left: string
  delay: string
  duration: string
  size: string
  drift: string
  opacity: number
}

interface StarSpec {
  id: number
  left: string
  top: string
  size: string
  delay: string
  duration: string
}

const RAINDROPS: DropSpec[] = Array.from({ length: 24 }, (_, i) => ({
  id: i,
  left: `${(i * 4.35 + (i % 3) * 1.1) % 100}%`,
  delay: `${-((i * 0.17) % 1.4).toFixed(2)}s`,
  duration: `${(i % 2 === 0 ? 0.85 : 1.15) + (i % 4) * 0.06}s`,
  height: i % 2 === 0 ? '26px' : '18px',
  opacity: i % 2 === 0 ? 0.52 : 0.34,
}))

const SNOWFLAKES: FlakeSpec[] = Array.from({ length: 26 }, (_, i) => ({
  id: i,
  left: `${(i * 3.95 + (i % 5) * 0.9) % 100}%`,
  delay: `${-((i * 0.43) % 7.5).toFixed(2)}s`,
  duration: `${(5.8 + (i % 5) * 1.1).toFixed(1)}s`,
  size: `${4 + (i % 4) * 1.8}px`,
  drift: `${(i % 2 === 0 ? 1 : -1) * (14 + (i % 4) * 7)}px`,
  opacity: 0.55 + (i % 3) * 0.16,
}))

const STARS: StarSpec[] = Array.from({ length: 28 }, (_, i) => ({
  id: i,
  left: `${(i * 3.7 + (i % 4) * 2.1 + 2) % 96}%`,
  top: `${(i * 2.9 + (i % 5) * 5.2 + 3) % 50}%`,
  size: `${2 + (i % 3) * 1.1}px`,
  delay: `${((i * 0.41) % 3.2).toFixed(2)}s`,
  duration: `${(2.4 + (i % 4) * 0.7).toFixed(1)}s`,
}))

const showSky = computed(() => props.layer === 'sky' || props.layer === 'all')
const showFx = computed(() => props.layer === 'fx' || props.layer === 'all')
const isClearOrSnow = computed(
  () => props.weatherType === 'SUNNY' || props.weatherType === 'SNOWY',
)
const showStars = computed(() => showSky.value && props.timeOfDay === 'NIGHT')
const starsDimmed = computed(
  () => props.weatherType === 'CLOUDY' || props.weatherType === 'RAINY',
)
const showMoon = computed(() => showSky.value && props.timeOfDay === 'NIGHT' && isClearOrSnow.value)
const showSunsetGlow = computed(
  () => showSky.value && props.timeOfDay === 'SUNSET' && isClearOrSnow.value,
)
const showDaySun = computed(
  () => showFx.value && props.timeOfDay === 'DAY' && props.weatherType === 'SUNNY',
)
const showCloudyMist = computed(() => showFx.value && props.weatherType === 'CLOUDY')
const showRain = computed(() => showFx.value && props.weatherType === 'RAINY')
const showSnow = computed(() => showFx.value && props.weatherType === 'SNOWY')
</script>

<template>
  <div
    class="weather-fx"
    :class="[
      `weather-fx--${weatherType.toLowerCase()}`,
      `weather-fx--${timeOfDay.toLowerCase()}`,
      { 'weather-fx--soft': softened },
    ]"
    aria-hidden="true"
  >
    <!-- 밤 하늘 별빛 (흐림·비일 때는 은은하게) -->
    <div
      v-if="showStars"
      class="weather-fx__stars"
      :class="{ 'weather-fx__stars--dim': starsDimmed }"
    >
      <span
        v-for="star in STARS"
        :key="star.id"
        class="weather-fx__star"
        :style="{
          left: star.left,
          top: star.top,
          width: star.size,
          height: star.size,
          animationDelay: star.delay,
          animationDuration: star.duration,
        }"
      />
    </div>

    <!-- 밤 하늘 포근한 초승달 (맑음·눈) -->
    <div v-if="showMoon" class="weather-fx__moon-wrap">
      <svg class="weather-fx__moon" viewBox="0 0 64 64" fill="none">
        <circle cx="32" cy="32" r="24" fill="rgba(255, 244, 198, 0.14)" />
        <path
          d="M41.5 14.5a18 18 0 1 0 9.5 28.5A14.5 14.5 0 0 1 41.5 14.5Z"
          fill="#fff3bf"
        />
      </svg>
    </div>

    <!-- 노을 수평선 따뜻한 빛 (맑음·눈) -->
    <div v-if="showSunsetGlow" class="weather-fx__sunset-layer">
      <span class="weather-fx__sunset-glow" />
      <span class="weather-fx__sunset-horizon" />
    </div>

    <!-- 낮 햇살 빔 (맑음) -->
    <div v-if="showDaySun" class="weather-fx__sun-layer">
      <span class="weather-fx__sun-glow" />
      <span class="weather-fx__beam weather-fx__beam--1" />
      <span class="weather-fx__beam weather-fx__beam--2" />
    </div>

    <!-- 흐림 안개 -->
    <div v-if="showCloudyMist" class="weather-fx__mist-layer">
      <span class="weather-fx__mist weather-fx__mist--1" />
      <span class="weather-fx__mist weather-fx__mist--2" />
    </div>

    <!-- 비 (낮·노을·밤 모두 유지) -->
    <div v-if="showRain" class="weather-fx__rain-layer">
      <span
        v-for="drop in RAINDROPS"
        :key="drop.id"
        class="weather-fx__drop"
        :style="{
          left: drop.left,
          height: drop.height,
          opacity: drop.opacity,
          animationDelay: drop.delay,
          animationDuration: drop.duration,
        }"
      />
    </div>

    <!-- 눈 (낮·노을·밤 모두 유지) -->
    <div v-if="showSnow" class="weather-fx__snow-layer">
      <span
        v-for="flake in SNOWFLAKES"
        :key="flake.id"
        class="weather-fx__flake"
        :style="{
          left: flake.left,
          width: flake.size,
          height: flake.size,
          opacity: flake.opacity,
          '--drift': flake.drift,
          animationDelay: flake.delay,
          animationDuration: flake.duration,
        }"
      />
    </div>
  </div>
</template>

<style scoped lang="scss">
@use '@/assets/styles/mixins' as *;

.weather-fx {
  position: absolute;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
  z-index: 2;
  opacity: 1;
  transition: opacity 0.6s ease;

  &--soft {
    opacity: 0.68;
  }
}

.weather-fx__stars {
  position: absolute;
  inset: 0;
  transition: opacity 0.6s ease;

  &--dim {
    opacity: 0.28;
  }
}

.weather-fx__star {
  position: absolute;
  border-radius: 50%;
  background: #fff9db;
  box-shadow: 0 0 8px rgb(255 246 196 / 85%);
  animation: star-twinkle ease-in-out infinite;
}

.weather-fx__moon-wrap {
  position: absolute;
  top: clamp(76px, 11vh, 108px);
  right: clamp(44px, 14vw, 180px);
  width: clamp(58px, 7vw, 84px);
  height: clamp(58px, 7vw, 84px);
  filter: drop-shadow(0 0 18px rgb(255 236 164 / 58%));
}

.weather-fx__moon {
  width: 100%;
  height: 100%;
}

.weather-fx__sunset-layer,
.weather-fx__sun-layer,
.weather-fx__mist-layer,
.weather-fx__rain-layer,
.weather-fx__snow-layer {
  position: absolute;
  inset: 0;
}

.weather-fx__sunset-glow {
  position: absolute;
  top: 6%;
  left: -12%;
  width: 66vw;
  height: 60vw;
  max-width: 760px;
  max-height: 700px;
  border-radius: 50%;
  background: radial-gradient(
    circle,
    rgb(255 204 136 / 38%) 0%,
    rgb(255 154 114 / 18%) 42%,
    rgb(255 154 114 / 0%) 72%
  );
  animation: sun-pulse 9s ease-in-out infinite;
}

.weather-fx__sunset-horizon {
  position: absolute;
  inset: 0;
  background: linear-gradient(
    180deg,
    rgb(198 138 176 / 16%) 0%,
    rgb(255 186 130 / 16%) 46%,
    rgb(255 162 110 / 8%) 100%
  );
}

.weather-fx__sun-glow {
  position: absolute;
  top: -18%;
  left: -10%;
  width: 58vw;
  height: 58vw;
  max-width: 720px;
  max-height: 720px;
  border-radius: 50%;
  background: radial-gradient(
    circle,
    rgb(255 246 196 / 34%) 0%,
    rgb(255 232 162 / 14%) 42%,
    rgb(255 232 162 / 0%) 72%
  );
  animation: sun-pulse 8s ease-in-out infinite;
}

.weather-fx__beam {
  position: absolute;
  top: -20%;
  width: 16%;
  height: 150%;
  background: linear-gradient(
    180deg,
    rgb(255 249 214 / 22%) 0%,
    rgb(255 249 214 / 8%) 55%,
    transparent 100%
  );
  transform: rotate(-22deg);
  filter: blur(8px);

  &--1 {
    left: 14%;
    animation: beam-sway 11s ease-in-out infinite;
  }

  &--2 {
    left: 34%;
    width: 10%;
    opacity: 0.72;
    animation: beam-sway 14s ease-in-out infinite reverse;
  }
}

.weather-fx__mist {
  position: absolute;
  inset: -10%;
  background: radial-gradient(
    55% 32% at 30% 24%,
    rgb(255 255 255 / 26%) 0%,
    rgb(235 242 248 / 12%) 45%,
    transparent 74%
  );
  animation: mist-drift 18s ease-in-out infinite;

  &--2 {
    background: radial-gradient(
      50% 28% at 74% 38%,
      rgb(228 236 244 / 24%) 0%,
      rgb(228 236 244 / 10%) 50%,
      transparent 76%
    );
    animation-duration: 24s;
    animation-direction: reverse;
  }
}

.weather-fx__night .weather-fx__mist {
  opacity: 0.45;
}

.weather-fx__drop {
  position: absolute;
  top: -40px;
  width: 2px;
  border-radius: 999px;
  background: linear-gradient(180deg, rgb(255 255 255 / 0%), rgb(225 242 255 / 88%));
  transform: rotate(12deg);
  animation: rain-fall linear infinite;
}

.weather-fx__flake {
  position: absolute;
  top: -20px;
  border-radius: 50%;
  background: radial-gradient(circle, #fff 40%, rgb(240 248 255 / 55%) 100%);
  box-shadow: 0 0 6px rgb(255 255 255 / 50%);
  animation: snow-fall linear infinite;
}

@keyframes star-twinkle {
  0%,
  100% {
    opacity: 0.35;
    transform: scale(0.85);
  }

  50% {
    opacity: 1;
    transform: scale(1.2);
  }
}

@keyframes sun-pulse {
  0%,
  100% {
    opacity: 0.82;
    transform: scale(1);
  }

  50% {
    opacity: 1;
    transform: scale(1.06);
  }
}

@keyframes beam-sway {
  0%,
  100% {
    transform: rotate(-22deg) translateX(0);
  }

  50% {
    transform: rotate(-19deg) translateX(24px);
  }
}

@keyframes mist-drift {
  0%,
  100% {
    transform: translateX(-3%);
  }

  50% {
    transform: translateX(4%);
  }
}

@keyframes rain-fall {
  from {
    transform: translate3d(0, -10vh, 0) rotate(12deg);
  }

  to {
    transform: translate3d(-12vw, 118vh, 0) rotate(12deg);
  }
}

@keyframes snow-fall {
  0% {
    transform: translate3d(0, -5vh, 0);
  }

  50% {
    transform: translate3d(var(--drift), 52vh, 0);
  }

  100% {
    transform: translate3d(calc(var(--drift) * -0.4), 112vh, 0);
  }
}

@include reduced-motion {
  .weather-fx__star,
  .weather-fx__sun-glow,
  .weather-fx__sunset-glow,
  .weather-fx__beam,
  .weather-fx__mist,
  .weather-fx__drop,
  .weather-fx__flake {
    animation: none;
  }

  .weather-fx__rain-layer,
  .weather-fx__snow-layer {
    opacity: 0.45;
  }
}
</style>
