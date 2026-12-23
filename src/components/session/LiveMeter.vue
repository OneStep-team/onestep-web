<!--
  영상편지 통화 중 표정·눈맞춤 정도를 보여 주는 얇은 막대 (5단계).
  숫자와 경고색은 쓰지 않는다. 잘 맞으면 초록색과 체크로 바뀐다.
-->
<script setup lang="ts">
import { Check } from 'lucide-vue-next'
import { computed } from 'vue'

import { GOOD_LEVEL, MAX_LEVEL } from '@/mediapipe/liveGuide'

const props = defineProps<{
  label: string
  /** 0~5 */
  level: number
}>()

const good = computed(() => props.level >= GOOD_LEVEL)
const valueText = computed(() => {
  if (good.value) {
    return '잘하고 있어요'
  }
  return props.level >= 2 ? '조금만 더 해 볼까요' : '천천히 해 볼까요'
})
</script>

<template>
  <div
    class="live-meter"
    :class="{ 'is-good': good }"
    role="meter"
    :aria-label="label"
    aria-valuemin="0"
    :aria-valuemax="MAX_LEVEL"
    :aria-valuenow="level"
    :aria-valuetext="valueText"
  >
    <span class="live-meter__label" aria-hidden="true">
      {{ label }}
      <Check v-if="good" class="live-meter__check" :size="15" :stroke-width="3.5" />
    </span>
    <span class="live-meter__track" aria-hidden="true">
      <span :style="{ transform: `scaleX(${level / MAX_LEVEL})` }" />
    </span>
  </div>
</template>

<style scoped lang="scss">
@use '@/assets/styles/mixins' as *;

.live-meter {
  display: grid;
  gap: 8px;
  color: #fff;

  @include landscape-compact {
    gap: 5px;
  }
}

.live-meter__label {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 16px;
  font-size: 14px;
  font-weight: 700;
  line-height: 1;
  white-space: nowrap;

  @include landscape-compact {
    height: 14px;
    font-size: 12px;
  }
}

.live-meter__check {
  color: #6ee89a;
}

.live-meter__track {
  height: 6px;
  border-radius: 3px;
  background: rgb(255 255 255 / 30%);
  overflow: hidden;

  span {
    display: block;
    height: 100%;
    background: #ffd15c;
    transform-origin: left;
    transition:
      transform 0.45s ease-out,
      background-color 0.35s;

    @include reduced-motion {
      transition: none;
    }
  }

  .is-good & span {
    background: #6ee89a;
  }

  @include landscape-compact {
    height: 5px;
  }
}
</style>
