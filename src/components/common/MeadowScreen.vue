<!--
  하늘·클로버 들판 배경 + 위쪽 막대(뒤로 가기, 제목) 화면 틀.
  로그인·프로필 선택·보호자 PIN 시안이 같은 배경과 막대를 쓴다.
  모바일은 시안처럼 배경의 오른쪽(큰 클로버)이 보이게 자르고, 넓은 화면은 가운데를 맞춘다.
-->
<script setup lang="ts">
import { ChevronLeft } from 'lucide-vue-next'

defineProps<{
  /** 위쪽 막대 가운데 제목. 없으면 비운다 */
  title?: string
  /** 뒤로 가기 버튼을 보일지 */
  showBack?: boolean
  /** 화면 읽기 프로그램용 뒤로 가기 버튼 이름 */
  backLabel?: string
}>()

const emit = defineEmits<{ back: [] }>()
</script>

<template>
  <div class="meadow-screen">
    <header class="meadow-screen__bar">
      <button
        v-if="showBack"
        type="button"
        class="meadow-screen__back"
        :aria-label="backLabel ?? '뒤로 가기'"
        @click="emit('back')"
      >
        <ChevronLeft :size="28" :stroke-width="2.2" aria-hidden="true" />
      </button>
      <h1 v-if="title" class="meadow-screen__title">{{ title }}</h1>
    </header>
    <main class="meadow-screen__body">
      <slot />
    </main>
  </div>
</template>

<style scoped lang="scss">
@use '@/assets/styles/variables' as *;
@use '@/assets/styles/mixins' as *;

.meadow-screen {
  position: relative;
  min-height: 100dvh;
  display: flex;
  flex-direction: column;
  background: #bfe6fb url('@/assets/images/bg/meadow.jpg') 97% center / cover no-repeat;

  @include tablet {
    background-position: 75% center;
  }

  @include desktop {
    background-position: center;
  }
}

.meadow-screen__bar {
  position: relative;
  height: 74px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0 16px;

  @include desktop {
    height: 108px;
    padding: 0 44px;
  }
}

.meadow-screen__back {
  position: absolute;
  left: 12px;
  top: 50%;
  width: 44px;
  height: 44px;
  margin-top: -22px;
  display: grid;
  place-items: center;
  border-radius: 50%;
  color: $color-text;
  transition: background-color 0.15s;
  @include focus-ring;

  &:hover {
    background-color: rgb(255 255 255 / 35%);
  }

  @include desktop {
    left: 38px;
  }
}

.meadow-screen__title {
  font-size: 17px;
  font-weight: 700;
  line-height: 1;
}

.meadow-screen__body {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 0 12px 32px;
}
</style>
