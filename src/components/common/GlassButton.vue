<!--
  시안의 초록 알약 버튼(로그인 버튼). 위쪽 반사광, 안쪽 흰 테두리, 아래 4px 그림자를 코드로 재현한다.
-->
<script setup lang="ts">
withDefaults(
  defineProps<{
    type?: 'button' | 'submit'
    disabled?: boolean
    /** 처리 중이면 누를 수 없고, 화면 읽기 프로그램에 바쁨을 알린다 */
    loading?: boolean
  }>(),
  { type: 'button', disabled: false, loading: false },
)
</script>

<template>
  <button
    :type="type"
    class="glass-button"
    :disabled="disabled || loading"
    :aria-busy="loading || undefined"
  >
    <span class="glass-button__label"><slot /></span>
  </button>
</template>

<style scoped lang="scss">
@use '@/assets/styles/variables' as *;
@use '@/assets/styles/mixins' as *;

.glass-button {
  position: relative;
  width: 100%;
  height: 56px;
  border-radius: 28px;
  background: $button-gradient;
  border: 1px solid $button-border;
  box-shadow:
    inset 0 0 0 1px #fff,
    0 4px 0 $button-shadow;
  color: $color-text;
  font-size: 18px;
  font-weight: 700;
  transition:
    transform 0.12s,
    box-shadow 0.12s,
    filter 0.15s;
  @include focus-ring;

  // 위쪽 반사광
  &::after {
    content: '';
    position: absolute;
    top: 3px;
    left: 10px;
    right: 10px;
    height: 19px;
    border-radius: 12px;
    background: rgb(255 255 255 / 31%);
    pointer-events: none;
  }

  &:hover:not(:disabled) {
    filter: brightness(1.03) saturate(1.05);
  }

  &:active:not(:disabled) {
    transform: translateY(3px);
    box-shadow:
      inset 0 0 0 1px #fff,
      0 1px 0 $button-shadow;
  }

  &:disabled {
    cursor: default;
    filter: grayscale(0.45) opacity(0.7);
  }
}

.glass-button__label {
  position: relative;
  z-index: 1;
}
</style>
