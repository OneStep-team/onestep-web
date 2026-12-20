<!--
  TextField 와 같은 모양의 고르기 칸 (시안 20: 장소·친구의 감정·목표 기술). 오른쪽에 아래 화살표.
-->
<script setup lang="ts" generic="T extends string | number">
import { useId } from 'vue'
import { ChevronDown } from 'lucide-vue-next'

withDefaults(
  defineProps<{
    label: string
    options: readonly { value: T; label: string }[]
    placeholder?: string
    error?: string
    disabled?: boolean
  }>(),
  { placeholder: undefined, error: '', disabled: false },
)

const model = defineModel<T | null>({ required: true })

const id = useId()
const errorId = `${id}-error`
</script>

<template>
  <div class="select-field" :class="{ 'select-field--error': error }">
    <label :for="id" class="select-field__label">{{ label }}</label>
    <div class="select-field__box">
      <select
        :id="id"
        v-model="model"
        class="select-field__input"
        :class="{ 'is-empty': model === null }"
        :disabled="disabled"
        :aria-invalid="error ? true : undefined"
        :aria-describedby="error ? errorId : undefined"
      >
        <option v-if="placeholder" :value="null" disabled>{{ placeholder }}</option>
        <option v-for="option in options" :key="option.value" :value="option.value">
          {{ option.label }}
        </option>
      </select>
      <ChevronDown :size="22" class="select-field__arrow" aria-hidden="true" />
    </div>
    <p v-if="error" :id="errorId" class="select-field__error" role="alert">{{ error }}</p>
  </div>
</template>

<style scoped lang="scss">
@use '@/assets/styles/variables' as *;

.select-field__label {
  display: block;
  margin: 0 0 6px 4px;
  font-size: 14px;
  font-weight: 700;
}

.select-field__box {
  position: relative;
}

.select-field__input {
  width: 100%;
  height: 53px;
  padding: 0 48px 0 16px;
  border-radius: $radius-field;
  border: 1px solid $color-field-border;
  background: rgb(255 255 255 / 83%);
  font: inherit;
  font-size: 15px;
  font-weight: 500;
  color: $color-text;
  appearance: none;
  cursor: pointer;
  transition:
    border-color 0.15s,
    box-shadow 0.15s;

  &.is-empty {
    color: rgb(68 99 87 / 75%);
  }

  &:focus {
    outline: none;
    border-color: $color-accent;
    box-shadow: 0 0 0 3px rgb(48 124 85 / 18%);
  }

  .select-field--error & {
    border-color: $color-danger;
  }
}

.select-field__arrow {
  position: absolute;
  top: 50%;
  right: 16px;
  margin-top: -11px;
  color: $color-text;
  pointer-events: none;
}

.select-field__error {
  margin: 6px 4px 0;
  font-size: 13px;
  font-weight: 500;
  color: $color-danger;
}
</style>
