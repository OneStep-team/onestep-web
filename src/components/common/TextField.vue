<!--
  시안의 입력칸: 위에 굵은 라벨, 아래 반투명 흰 칸. 비밀번호는 보기/숨기기 버튼을 붙인다.
-->
<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import { Eye, EyeOff } from 'lucide-vue-next'

const props = withDefaults(
  defineProps<{
    label: string
    type?: 'text' | 'email' | 'password' | 'tel' | 'date'
    placeholder?: string
    autocomplete?: string
    /** 칸 아래 빨간 안내 문구. 있으면 칸도 오류 상태가 된다 */
    error?: string
    disabled?: boolean
    /** 라벨 옆에 '선택' 을 붙인다 */
    optional?: boolean
    maxlength?: number
    inputmode?: 'text' | 'email' | 'tel' | 'numeric'
    min?: string
    max?: string
  }>(),
  {
    type: 'text',
    placeholder: undefined,
    autocomplete: undefined,
    error: '',
    disabled: false,
    optional: false,
    maxlength: undefined,
    inputmode: undefined,
    min: undefined,
    max: undefined,
  },
)

const model = defineModel<string>({ required: true })

const id = useId()
const errorId = `${id}-error`
const revealed = ref(false)
const inputType = computed(() =>
  props.type === 'password' && revealed.value ? 'text' : props.type,
)
</script>

<template>
  <div class="text-field" :class="{ 'text-field--error': error }">
    <label :for="id" class="text-field__label">
      {{ label }}<span v-if="optional" class="text-field__optional">선택</span>
    </label>
    <div class="text-field__box">
      <input
        :id="id"
        v-model="model"
        class="text-field__input"
        :type="inputType"
        :placeholder="placeholder"
        :autocomplete="autocomplete"
        :disabled="disabled"
        :maxlength="maxlength"
        :inputmode="inputmode"
        :min="min"
        :max="max"
        :aria-invalid="error ? true : undefined"
        :aria-describedby="error ? errorId : undefined"
      />
      <button
        v-if="type === 'password'"
        type="button"
        class="text-field__reveal"
        :aria-label="revealed ? '비밀번호 숨기기' : '비밀번호 보기'"
        :aria-pressed="revealed"
        @click="revealed = !revealed"
      >
        <EyeOff v-if="revealed" :size="20" aria-hidden="true" />
        <Eye v-else :size="20" aria-hidden="true" />
      </button>
    </div>
    <p v-if="error" :id="errorId" class="text-field__error" role="alert">{{ error }}</p>
  </div>
</template>

<style scoped lang="scss">
@use '@/assets/styles/variables' as *;
@use '@/assets/styles/mixins' as *;

.text-field__label {
  display: block;
  margin: 0 0 6px 4px;
  font-size: 14px;
  font-weight: 700;
}

.text-field__optional {
  margin-left: 6px;
  font-size: 12px;
  font-weight: 500;
  color: $color-text-sub;
}

.text-field__box {
  position: relative;
}

.text-field__input {
  width: 100%;
  height: 53px;
  padding: 0 16px;
  border-radius: $radius-field;
  border: 1px solid $color-field-border;
  background: rgb(255 255 255 / 83%);
  font-size: 15px;
  font-weight: 500;
  color: $color-text;
  transition:
    border-color 0.15s,
    box-shadow 0.15s;

  &::placeholder {
    color: $color-text-sub;
    opacity: 0.75;
  }

  &:focus {
    outline: none;
    border-color: $color-accent;
    box-shadow: 0 0 0 3px rgb(48 124 85 / 18%);
  }

  .text-field__box:has(.text-field__reveal) & {
    padding-right: 52px;
  }

  .text-field--error & {
    border-color: $color-danger;
  }
}

.text-field__reveal {
  position: absolute;
  top: 50%;
  right: 6px;
  width: 44px;
  height: 44px;
  margin-top: -22px;
  display: grid;
  place-items: center;
  border-radius: 12px;
  color: $color-text-sub;
  @include focus-ring;
}

.text-field__error {
  margin: 6px 4px 0;
  font-size: 13px;
  font-weight: 500;
  color: $color-danger;
}
</style>
