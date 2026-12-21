<!--
  이번 주 연습 횟수 막대 차트 (간결한 월~일 7개 막대).
  서버 GET /api/reports/weekly 또는 /overview 의 weekly.days(월~일 7개)를 사용한다.
-->
<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{ days: number[] }>()

const LABELS = ['월', '화', '수', '목', '금', '토', '일'] as const

const todayIndex = computed(() => (new Date().getDay() + 6) % 7)

const bars = computed(() => {
  const values = LABELS.map((label, i) => ({ label, count: props.days[i] ?? 0, index: i }))
  const max = Math.max(1, ...values.map((v) => v.count))
  return values.map((v) => ({
    ...v,
    heightPct: v.count === 0 ? 4 : Math.round((v.count / max) * 76) + 12,
    isToday: v.index === todayIndex.value,
  }))
})

const summary = computed(() => bars.value.map((b) => `${b.label} ${b.count}회`).join(', '))
</script>

<template>
  <figure class="weekly-chart" :aria-label="`요일별 연습 횟수: ${summary}`">
    <div class="weekly-chart__bars" role="img" :aria-label="`요일별 연습 횟수: ${summary}`">
      <div v-for="bar in bars" :key="bar.label" class="weekly-chart__col">
        <span class="weekly-chart__count" :class="{ 'is-zero': bar.count === 0 }">
          {{ bar.count }}
        </span>
        <div
          class="weekly-chart__bar"
          :class="{ 'is-zero': bar.count === 0, 'is-today': bar.isToday && bar.count > 0 }"
          :style="{ height: `${bar.heightPct}%` }"
        />
      </div>
    </div>
    <figcaption class="weekly-chart__labels" aria-hidden="true">
      <div v-for="bar in bars" :key="bar.label" class="weekly-chart__day">
        <span :class="{ 'is-today': bar.isToday }">{{ bar.label }}</span>
        <span class="weekly-chart__dot" :class="{ 'is-visible': bar.isToday }" />
      </div>
    </figcaption>
  </figure>
</template>

<style scoped lang="scss">
@use '@/assets/styles/variables' as *;

.weekly-chart {
  margin: 0;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  flex: 1;
}

.weekly-chart__bars {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 10px;
  align-items: end;
  height: 152px;
  padding: 0 4px;
  border-bottom: 1px solid #c9d9ce;
}

.weekly-chart__col {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-end;
  gap: 6px;
  height: 100%;
}

.weekly-chart__count {
  font-size: 12px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  color: $color-text;

  &.is-zero {
    color: #788f82;
    font-weight: 500;
  }
}

.weekly-chart__bar {
  width: 100%;
  max-width: 34px;
  border-radius: 6px 6px 0 0;
  background: #8fc1a2;
  transition: height 0.2s ease;

  &.is-zero {
    background: #e6efe8;
  }

  &.is-today {
    background: #2f7a52;
  }
}

.weekly-chart__labels {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 10px;
  padding: 10px 4px 0;
  text-align: center;
}

.weekly-chart__day {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  font-weight: 500;
  color: #5a7064;

  .is-today {
    font-weight: 700;
    color: $color-text;
  }
}

.weekly-chart__dot {
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: transparent;

  &.is-visible {
    background: #2f7a52;
  }
}
</style>
