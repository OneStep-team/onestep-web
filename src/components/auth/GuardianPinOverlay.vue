<!--
  보호자 PIN 확인 (시안 4번, F1331).
  주소를 바꾸지 않고 프로필 선택 화면 위에 전체 화면으로 띄운다.
  4자리를 다 누르면 바로 확인한다. 화면 키패드와 키보드 숫자·Backspace·Esc 를 모두 받는다.
-->
<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, useTemplateRef, watch } from 'vue'

import guardianAvatar from '@/assets/images/avatar/guardian.png'
import PinPad from '@/components/auth/PinPad.vue'
import MeadowScreen from '@/components/common/MeadowScreen.vue'
import { isApiError } from '@/api/http'
import { useAuthStore } from '@/stores/auth'
import type { PinLockedResult, PinMismatchResult } from '@/types/api'
import { pinLockRemainingMs } from '@/utils/pinLock'

const emit = defineEmits<{ close: []; verified: [] }>()

const auth = useAuthStore()

const pin = ref('')
const checking = ref(false)
const message = ref('')
const lockedUntil = ref<Date | null>(null)
const dialog = ref<HTMLElement | null>(null)
const pad = useTemplateRef<InstanceType<typeof PinPad>>('pad')

const locked = computed(() => lockedUntil.value !== null)
const inputDisabled = computed(() => checking.value || locked.value)
let unlockTimer: number | undefined

function scheduleUnlock(until: Date) {
  window.clearTimeout(unlockTimer)
  const remainingMs = pinLockRemainingMs(until)
  if (remainingMs === 0) {
    lockedUntil.value = null
    return
  }
  lockedUntil.value = until
  unlockTimer = window.setTimeout(() => {
    lockedUntil.value = null
    message.value = ''
  }, remainingMs)
}

// 다시 누르기 시작하면 이전 안내를 지운다
watch(pin, (value) => {
  if (value) {
    message.value = ''
  }
})

function formatTime(date: Date) {
  return date.toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' })
}

async function submit() {
  checking.value = true
  try {
    await auth.enterGuardian(pin.value)
    emit('verified')
  } catch (error) {
    pin.value = ''
    pad.value?.shake()
    if (isApiError(error) && error.code === 'PIN_MISMATCH') {
      const { remainingCount } = (error.result ?? {}) as Partial<PinMismatchResult>
      message.value =
        typeof remainingCount === 'number'
          ? `PIN이 맞지 않아요. ${remainingCount}번 더 입력할 수 있어요.`
          : error.message
    } else if (isApiError(error) && error.code === 'PIN_LOCKED') {
      const { lockedUntil: until } = (error.result ?? {}) as Partial<PinLockedResult>
      const parsedUntil = until ? new Date(until) : null
      if (parsedUntil && !Number.isNaN(parsedUntil.getTime())) {
        scheduleUnlock(parsedUntil)
      }
      message.value = lockedUntil.value
        ? `PIN을 여러 번 틀려 잠겼어요. ${formatTime(lockedUntil.value)}부터 다시 입력할 수 있어요.`
        : 'PIN을 여러 번 틀려 잠겼어요. 잠시 후 다시 입력해 주세요.'
    } else if (isApiError(error) && error.code === 'NETWORK_ERROR') {
      message.value = '서버에 연결할 수 없어요. 잠시 후 다시 시도해 주세요.'
    } else {
      message.value = isApiError(error) ? error.message : '확인하지 못했어요. 다시 시도해 주세요.'
    }
  } finally {
    checking.value = false
  }
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    emit('close')
  }
}

onMounted(async () => {
  window.addEventListener('keydown', onKeydown)
  await nextTick()
  // 대화상자로 초점을 옮겨 화면 읽기 프로그램이 제목을 읽게 한다. 키보드 숫자는 window 에서 받는다
  dialog.value?.focus()
})

onUnmounted(() => {
  window.clearTimeout(unlockTimer)
  window.removeEventListener('keydown', onKeydown)
})
</script>

<template>
  <Teleport to="body">
    <div
      ref="dialog"
      class="pin-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pin-heading"
      tabindex="-1"
    >
      <MeadowScreen
        title="보호자 확인"
        show-back
        back-label="프로필 선택으로 돌아가기"
        @back="emit('close')"
      >
        <img class="pin-overlay__avatar" :src="guardianAvatar" alt="" width="84" height="84" />
        <h2 id="pin-heading" class="pin-overlay__heading">PIN 번호를 입력해 주세요</h2>
        <p class="pin-overlay__sub">보호자용 숫자 4자리</p>

        <PinPad
          ref="pad"
          v-model="pin"
          class="pin-overlay__pad"
          :disabled="inputDisabled"
          :busy="checking"
          :message="message"
          @complete="submit"
        />
      </MeadowScreen>
    </div>
  </Teleport>
</template>

<style scoped lang="scss">
@use '@/assets/styles/variables' as *;
@use '@/assets/styles/mixins' as *;

.pin-overlay {
  position: fixed;
  inset: 0;
  z-index: 100;
  overflow-y: auto;

  &:focus {
    outline: none;
  }
}

.pin-overlay__avatar {
  width: 84px;
  height: 84px;
  margin-top: 12px;

  @include landscape-compact {
    width: 52px;
    height: 52px;
    margin-top: 0;
  }
}

.pin-overlay__heading {
  margin-top: 26px;
  font-size: 23px;
  font-weight: 700;
  line-height: 1.3;
  text-align: center;

  @include landscape-compact {
    margin-top: 8px;
    font-size: 18px;
  }
}

.pin-overlay__sub {
  margin-top: 10px;
  font-size: 14px;
  font-weight: 500;
  color: $color-text-sub;

  @include landscape-compact {
    margin-top: 4px;
    font-size: 12.5px;
  }
}

.pin-overlay__pad {
  margin-top: 24px;

  @include landscape-compact {
    margin-top: 10px;
  }
}
</style>
