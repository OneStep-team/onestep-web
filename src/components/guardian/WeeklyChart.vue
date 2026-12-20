<!--
  이번 주 연습 횟수 (시안 16·06): 초록 언덕과 해 위에 요일별 횟수를 흰 선과 점으로 잇는다.
  서버 GET /api/reports/weekly 의 days(월~일 7개)를 그대로 쓴다.
-->
<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{ days: number[] }>()

const LABELS = ['월', '화', '수', '목', '금', '토', '일'] as const
const WIDTH = 600
const HEIGHT = 240
const LEFT = 56
const RIGHT = 544
const TOP = 92
const BOTTOM = 204

const points = computed(() => {
  const values = LABELS.map((_, i) => props.days[i] ?? 0)
  const max = Math.max(1, ...values)
  return values.map((value, i) => ({
    value,
    x: LEFT + ((RIGHT - LEFT) * i) / (LABELS.length - 1),
    y: BOTTOM - ((BOTTOM - TOP) * value) / max,
  }))
})

/** 점 사이를 부드러운 곡선으로 잇는다 */
const path = computed(() =>
  points.value
    .map((point, i, all) => {
      if (i === 0) {
        return `M${point.x},${point.y}`
      }
      const prev = all[i - 1] ?? point
      const mid = (prev.x + point.x) / 2
      return `C${mid},${prev.y} ${mid},${point.y} ${point.x},${point.y}`
    })
    .join(' '),
)

const summary = computed(() =>
  LABELS.map((label, i) => `${label} ${points.value[i]?.value ?? 0}번`).join(', '),
)
</script>

<template>
  <figure class="weekly-chart">
    <svg
      :viewBox="`0 0 ${WIDTH} ${HEIGHT}`"
      class="weekly-chart__art"
      role="img"
      :aria-label="`요일별 연습 횟수: ${summary}`"
      preserveAspectRatio="xMidYMid slice"
    >
      <defs>
        <linearGradient id="weekly-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#f4fbf6" />
          <stop offset="1" stop-color="#e3f4ea" />
        </linearGradient>
        <radialGradient id="weekly-sun" cx="0.4" cy="0.35" r="0.7">
          <stop offset="0" stop-color="#fffbd2" />
          <stop offset="0.55" stop-color="#f6ea52" />
          <stop offset="1" stop-color="#d8c81f" />
        </radialGradient>
        <linearGradient id="weekly-hill-back" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#a9db7d" />
          <stop offset="1" stop-color="#6fbf4c" />
        </linearGradient>
        <linearGradient id="weekly-hill-mid" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#8fd062" />
          <stop offset="1" stop-color="#4fa53a" />
        </linearGradient>
        <linearGradient id="weekly-hill-front" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#b6e48a" stop-opacity="0.95" />
          <stop offset="1" stop-color="#68b84a" />
        </linearGradient>
      </defs>
      <rect :width="WIDTH" :height="HEIGHT" fill="url(#weekly-sky)" />
      <circle cx="526" cy="40" r="30" fill="url(#weekly-sun)" opacity="0.95" />
      <path
        d="M0,150 C120,90 220,110 320,128 C420,146 500,70 600,84 V240 H0 Z"
        fill="url(#weekly-hill-back)"
        opacity="0.75"
      />
      <path
        d="M0,190 C90,150 200,120 300,150 C400,180 470,120 600,130 V240 H0 Z"
        fill="url(#weekly-hill-mid)"
        opacity="0.85"
      />
      <path
        d="M0,218 C140,190 260,206 380,196 C470,188 540,170 600,176 V240 H0 Z"
        fill="url(#weekly-hill-front)"
      />
      <path :d="path" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" />
      <circle
        v-for="(point, i) in points"
        :key="i"
        :cx="point.x"
        :cy="point.y"
        r="9"
        fill="#fff"
        stroke="rgb(48 124 85 / 18%)"
        stroke-width="2"
      />
    </svg>
    <figcaption class="weekly-chart__days" aria-hidden="true">
      <span v-for="label in LABELS" :key="label">{{ label }}</span>
    </figcaption>
  </figure>
</template>

<style scoped lang="scss">
@use '@/assets/styles/variables' as *;

.weekly-chart {
  margin: 0;
}

.weekly-chart__art {
  display: block;
  width: 100%;
  aspect-ratio: 600 / 240;
  border-radius: 18px;
}

.weekly-chart__days {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  // 점 위치(가로 56~544 / 600)에 글자를 맞춘다
  padding: 14px calc(100% * 15.3 / 600) 0;
  text-align: center;
  font-size: 15px;
  font-weight: 700;
  color: $color-text;
}
</style>
