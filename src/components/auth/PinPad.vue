<!--
  숫자 4자리 PIN 입력: 동그라미 표시 + 안내 문구 + 유리 키패드.
  보호자 PIN 확인(시안 4번)과 회원가입 PIN 설정(회원가입 4단계)이 함께 쓴다.
  화면 키패드와 키보드 숫자·Backspace 를 모두 받고, 다 채우면 complete 를 보낸다.
-->
<script setup lang="ts">
import { Delete } from 'lucide-vue-next'
import { onMounted, onUnmounted, ref } from 'vue'

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'delete'] as const
type Key = (typeof KEYS)[number]

const props = withDefaults(
  defineProps<{
    length?: number
    disabled?: boolean
    /** 동그라미 아래 빨간 안내 문구 */
    message?: string
    busy?: boolean
  }>(),
  { length: 4, disabled: false, message: '', busy: false },
)

const emit = defineEmits<{ complete: [pin: string] }>()

const pin = defineModel<string>({ required: true })
const shaking = ref(false)

function press(key: Key) {
  if (props.disabled || key === '') {
    return
  }
  if (key === 'delete') {
    pin.value = pin.value.slice(0, -1)
    return
  }
  if (pin.value.length >= props.length) {
    return
  }
  // 부모가 v-model 값을 다음 렌더에 반영하므로 방금 만든 값을 직접 넘긴다
  const value = pin.value + key
  pin.value = value
  if (value.length === props.length) {
    emit('complete', value)
  }
}

function onKeydown(event: KeyboardEvent) {
  if (event.ctrlKey || event.metaKey || event.altKey) {
    return
  }
  if (/^\d$/.test(event.key)) {
    press(event.key as Key)
  } else if (event.key === 'Backspace') {
    press('delete')
  }
}

/** 틀렸을 때 동그라미를 흔든다 */
function shake() {
  shaking.value = true
}

defineExpose({ shake })

onMounted(() => window.addEventListener('keydown', onKeydown))
onUnmounted(() => window.removeEventListener('keydown', onKeydown))
</script>

<template>
  <div class="pin-pad">
    <div
      class="pin-pad__dots"
      :class="{ 'pin-pad__dots--shake': shaking }"
      role="img"
      :aria-label="`${length}자리 중 ${pin.length}자리 입력함`"
      @animationend="shaking = false"
    >
      <span
        v-for="index in length"
        :key="index"
        class="pin-pad__dot"
        :class="{ 'pin-pad__dot--filled': index <= pin.length }"
      />
    </div>

    <p class="pin-pad__message" role="alert">{{ message }}</p>

    <div class="pin-pad__keys" :aria-busy="busy || undefined">
      <template v-for="(key, index) in KEYS" :key="index">
        <span v-if="key === ''" aria-hidden="true" />
        <button
          v-else-if="key === 'delete'"
          type="button"
          class="pin-pad__key"
          aria-label="한 자리 지우기"
          :disabled="disabled || pin.length === 0"
          @click="press(key)"
        >
          <Delete :size="34" :stroke-width="2" aria-hidden="true" />
        </button>
        <button v-else type="button" class="pin-pad__key" :disabled="disabled" @click="press(key)">
          {{ key }}
        </button>
      </template>
    </div>
  </div>
</template>

<style scoped lang="scss">
@use '@/assets/styles/variables' as *;
@use '@/assets/styles/mixins' as *;

.pin-pad {
  display: flex;
  flex-direction: column;
  align-items: center;
  width: 100%;
}

.pin-pad__dots {
  display: flex;
  gap: 17px;

  &--shake {
    animation: pin-shake 0.36s ease-in-out;
  }
}

.pin-pad__dot {
  width: 18px;
  height: 18px;
  border-radius: 50%;
  border: 1px solid $color-accent-strong;
  background: #fff;
  transition: background-color 0.12s;

  &--filled {
    background: $color-accent-strong;
  }
}

.pin-pad__message {
  min-height: 42px;
  max-width: 320px;
  padding-top: 10px;
  font-size: 14px;
  font-weight: 600;
  line-height: 1.4;
  text-align: center;
  color: $color-danger;

  @include landscape-compact {
    min-height: 24px;
    padding-top: 4px;
    font-size: 12.5px;
  }
}

.pin-pad__keys {
  @include glass-card;

  display: grid;
  grid-template-columns: repeat(3, 1fr);
  grid-auto-rows: 76px;
  width: 100%;
  max-width: 332px;
  padding: 14px 16px;

  @include landscape-compact {
    grid-auto-rows: 48px;
    max-width: 280px;
    padding: 8px 12px;
  }
}

.pin-pad__key {
  display: grid;
  place-items: center;
  margin: 4px 8px;
  border-radius: 20px;
  font-size: 25px;
  font-weight: 600;
  color: $color-text;
  transition: background-color 0.12s;
  @include focus-ring;

  @include landscape-compact {
    margin: 2px 4px;
    border-radius: 14px;
    font-size: 20px;
  }

  &:hover:not(:disabled) {
    background: rgb(255 255 255 / 55%);
  }

  &:active:not(:disabled) {
    background: rgb(48 124 85 / 14%);
  }

  &:disabled {
    cursor: default;
    opacity: 0.45;
  }
}

@keyframes pin-shake {
  0%,
  100% {
    transform: translateX(0);
  }

  25% {
    transform: translateX(-8px);
  }

  75% {
    transform: translateX(8px);
  }
}
</style>
