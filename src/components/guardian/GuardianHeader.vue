<!--
  보호자 화면 위쪽 막대 (시안 17~20): 뒤로 가기 + 가운데 제목.
  메뉴 첫 화면(탭 화면)은 넓은 화면에서 왼쪽 메뉴가 있으니 뒤로 가기를 숨긴다.
-->
<script setup lang="ts">
import { ChevronLeft } from 'lucide-vue-next'

withDefaults(
  defineProps<{
    title?: string
    /** 뒤로 가기 버튼 이름 (화면 읽기 프로그램용) */
    backLabel?: string
    /** 넓은 화면에서도 뒤로 가기를 보인다 (상세·작성 화면) */
    backOnWide?: boolean
    showBack?: boolean
  }>(),
  { title: '', backLabel: '뒤로 가기', backOnWide: true, showBack: true },
)

const emit = defineEmits<{ back: [] }>()
</script>

<template>
  <header class="guardian-header">
    <button
      v-if="showBack"
      type="button"
      class="guardian-header__back"
      :class="{ 'is-narrow-only': !backOnWide }"
      :aria-label="backLabel"
      @click="emit('back')"
    >
      <ChevronLeft :size="28" :stroke-width="2.2" aria-hidden="true" />
    </button>
    <h1 v-if="title" class="guardian-header__title">{{ title }}</h1>
    <div class="guardian-header__end">
      <slot name="end" />
    </div>
  </header>
</template>

<style scoped lang="scss">
@use '@/assets/styles/variables' as *;
@use '@/assets/styles/mixins' as *;

.guardian-header {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 64px;
  padding: 10px 12px 0;

  @include guardian-rail {
    padding: 24px 28px 0;
  }

  @include landscape-compact {
    min-height: 46px;
    padding: 8px 20px 0;
  }
}

.guardian-header__back {
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  border-radius: 50%;
  color: $color-text;
  @include focus-ring;

  &.is-narrow-only {
    @include guardian-rail {
      visibility: hidden;
    }
  }
}

.guardian-header__title {
  position: absolute;
  left: 50%;
  transform: translateX(-50%);
  font-size: 19px;
  font-weight: 700;
  white-space: nowrap;

  // 넓은 화면은 본문이 왼쪽에 붙으므로 제목도 뒤로 가기 옆에 둔다
  @include guardian-rail {
    position: static;
    transform: none;
    margin: 0 auto 0 8px;
    font-size: 20px;
  }

  @include landscape-compact {
    font-size: 17px;
  }
}

.guardian-header__end {
  display: flex;
  align-items: center;
  min-width: 44px;
  justify-content: flex-end;
}
</style>
