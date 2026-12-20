<!--
  SCR-AUTH-002 회원가입 (시안 01~09, PC·모바일).
  5단계: 보호자 계정 → 아이 정보 → 우리 동네(선택) → 보호자 PIN(입력·확인) → 정보 수집 동의.
  마지막에 POST /api/members 로 한 번에 보내고, 성공하면 같은 계정으로 로그인해 프로필 선택으로 간다.
  - 이미 가입된 이메일(DUPLICATE_EMAIL)이면 1단계로 돌아가 이메일 칸에 알려 준다 (시안 06)
  - 동네는 서버가 이름과 위도·경도를 함께 받으므로 "현재 위치로 설정"이 된 경우에만 보낸다 (시안 07: 거부)
-->
<script setup lang="ts">
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  LocateFixed,
  MapPinHouse,
  ShieldCheck,
} from 'lucide-vue-next'
import { computed, reactive, ref, useId, useTemplateRef, watch } from 'vue'
import { useRouter } from 'vue-router'

import { signup } from '@/api/auth'
import { isApiError } from '@/api/http'
import guardianAvatar from '@/assets/images/avatar/guardian.png'
import logo from '@/assets/images/brand/logo.webp'
import PinPad from '@/components/auth/PinPad.vue'
import GlassButton from '@/components/common/GlassButton.vue'
import TextField from '@/components/common/TextField.vue'
import { ROUTE_NAMES } from '@/constants/routes'
import { useAuthStore } from '@/stores/auth'
import type { SignupRequest } from '@/types/auth'
import type { CommLevel, Region } from '@/types/member'

// 서버 SignupRequest 검증과 같은 규칙
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const PASSWORD_PATTERN = /^(?=.*[A-Za-z])(?=.*\d).{8,}$/
const PHONE_PATTERN = /^[0-9-]{9,20}$/

const STEPS = ['보호자 계정', '아이 정보', '우리 동네 (선택)', '보호자 PIN', '정보 수집·이용 동의']
const COMM_LEVELS: { level: CommLevel; text: string }[] = [
  { level: 1, text: '단어나 그림으로 표현해요' },
  { level: 2, text: '짧은 문장으로 말해요' },
  { level: 3, text: '대화하며 이유도 설명해요' },
]

const router = useRouter()
const auth = useAuthStore()
const headingId = useId()

/** 0부터 센다 */
const step = ref(0)
/** 4단계 안에서: PIN 입력 → 한 번 더 입력 */
const confirmingPin = ref(false)

const account = reactive({ email: '', password: '', passwordConfirm: '', name: '', phone: '' })
const accountErrors = reactive({
  email: '',
  password: '',
  passwordConfirm: '',
  name: '',
  phone: '',
})

const child = reactive({
  nickname: '',
  birthDate: '',
  commLevel: null as CommLevel | null,
  interests: '',
})
const childErrors = reactive({ nickname: '', birthDate: '', commLevel: '' })

const regionName = ref('')
const region = ref<Region | null>(null)
const locating = ref(false)
const locationState = ref<'idle' | 'saved' | 'denied' | 'unsupported'>('idle')

const pin = ref('')
const pinConfirm = ref('')
const pinMessage = ref('')
const pad = useTemplateRef<InstanceType<typeof PinPad>>('pad')

const agreed = ref(false)
const termsOpen = ref(false)
const consentError = ref('')
const submitting = ref(false)

/** 생일은 오늘보다 앞이어야 한다 (서버 @Past) */
const yesterday = (() => {
  const date = new Date()
  date.setDate(date.getDate() - 1)
  const offset = date.getTimezoneOffset() * 60_000
  return new Date(date.getTime() - offset).toISOString().slice(0, 10)
})()

const locationMessage = computed(() => {
  switch (locationState.value) {
    case 'saved':
      return '현재 위치를 저장했어요.'
    case 'denied':
      return '위치를 확인할 수 없어요. 권한을 허용하고 다시 시도하거나 건너뛰어 주세요.'
    case 'unsupported':
      return '이 브라우저에서는 위치를 확인할 수 없어요. 건너뛰어 주세요.'
    default:
      return '브라우저에서 위치 접근을 허용해 주세요.'
  }
})

function resetPin() {
  confirmingPin.value = false
  pin.value = ''
  pinConfirm.value = ''
  pinMessage.value = ''
}

// PIN 단계에 들어올 때마다 처음부터 입력받는다 (중복 이메일로 1단계에 돌아갔다 오는 경우 등)
watch(step, (value) => {
  if (value === 3) {
    resetPin()
  }
})

function validateAccount() {
  const email = account.email.trim()
  accountErrors.email = !email
    ? '이메일을 입력해 주세요.'
    : !EMAIL_PATTERN.test(email) || email.length > 100
      ? '이메일 형식이 맞지 않아요.'
      : ''
  accountErrors.password = !account.password
    ? '비밀번호를 입력해 주세요.'
    : PASSWORD_PATTERN.test(account.password)
      ? ''
      : '영문과 숫자를 섞어 8자 이상으로 입력해 주세요.'
  accountErrors.passwordConfirm =
    account.passwordConfirm === account.password ? '' : '비밀번호가 서로 달라요.'
  accountErrors.name = account.name.trim() ? '' : '보호자 이름을 입력해 주세요.'
  const phone = account.phone.trim()
  accountErrors.phone = !phone || PHONE_PATTERN.test(phone) ? '' : '숫자와 - 만 입력해 주세요.'
  return Object.values(accountErrors).every((message) => !message)
}

function validateChild() {
  childErrors.nickname = child.nickname.trim() ? '' : '아이 닉네임을 입력해 주세요.'
  childErrors.birthDate = !child.birthDate
    ? '생년월일을 입력해 주세요.'
    : child.birthDate > yesterday
      ? '오늘보다 앞선 날짜를 입력해 주세요.'
      : ''
  childErrors.commLevel = child.commLevel ? '' : '의사소통 수준을 골라 주세요.'
  return !childErrors.nickname && !childErrors.birthDate && !childErrors.commLevel
}

function next() {
  if (step.value === 0 && !validateAccount()) {
    return
  }
  if (step.value === 1 && !validateChild()) {
    return
  }
  step.value = Math.min(step.value + 1, STEPS.length - 1)
}

function back() {
  if (step.value === 3 && confirmingPin.value) {
    resetPin()
    return
  }
  if (step.value === 0) {
    router.push({ name: ROUTE_NAMES.LOGIN })
    return
  }
  step.value -= 1
}

function locate() {
  if (!('geolocation' in navigator)) {
    locationState.value = 'unsupported'
    return
  }
  locating.value = true
  navigator.geolocation.getCurrentPosition(
    ({ coords }) => {
      locating.value = false
      locationState.value = 'saved'
      region.value = {
        name: '',
        lat: Number(coords.latitude.toFixed(6)),
        lon: Number(coords.longitude.toFixed(6)),
      }
    },
    () => {
      locating.value = false
      locationState.value = 'denied'
      region.value = null
    },
    { enableHighAccuracy: false, timeout: 10_000, maximumAge: 600_000 },
  )
}

function skipRegion() {
  region.value = null
  locationState.value = 'idle'
  step.value = 3
}

function onPinComplete(value: string) {
  if (!confirmingPin.value) {
    confirmingPin.value = true
    pinConfirm.value = ''
    pinMessage.value = ''
    return
  }
  if (value === pin.value) {
    pinMessage.value = ''
    step.value = 4
    return
  }
  pinConfirm.value = ''
  pinMessage.value = 'PIN이 일치하지 않아요. 다시 확인해 주세요.'
  pad.value?.shake()
}

function buildRequest(): SignupRequest {
  const phone = account.phone.trim()
  const interests = child.interests.trim()
  const savedRegion = region.value
  return {
    email: account.email.trim(),
    password: account.password,
    name: account.name.trim(),
    ...(phone ? { phone } : {}),
    // 이름을 안 적었으면 서버 필수값을 채우려고 '우리 동네' 로 보낸다
    ...(savedRegion
      ? { region: { ...savedRegion, name: regionName.value.trim() || '우리 동네' } }
      : {}),
    pin: pin.value,
    agreed: agreed.value,
    child: {
      nickname: child.nickname.trim(),
      birthDate: child.birthDate,
      commLevel: child.commLevel ?? 2,
      ...(interests ? { interests } : {}),
    },
  }
}

async function submit() {
  consentError.value = ''
  if (!agreed.value) {
    consentError.value = '아동 정보 수집·이용에 동의해야 가입할 수 있어요.'
    return
  }
  submitting.value = true
  try {
    await signup(buildRequest())
  } catch (error) {
    submitting.value = false
    if (isApiError(error) && error.code === 'DUPLICATE_EMAIL') {
      accountErrors.email = '이미 가입된 이메일이에요. 다른 이메일을 입력해 주세요.'
      step.value = 0
    } else if (isApiError(error) && error.code === 'NETWORK_ERROR') {
      consentError.value = '서버에 연결할 수 없어요. 잠시 후 다시 시도해 주세요.'
    } else {
      consentError.value = isApiError(error)
        ? error.message
        : '가입하지 못했어요. 잠시 후 다시 시도해 주세요.'
    }
    return
  }
  // 가입한 계정으로 바로 로그인한다. 실패하면 로그인 화면에서 다시 하게 한다
  try {
    await auth.login({ email: account.email.trim(), password: account.password })
    await router.replace({ name: ROUTE_NAMES.PROFILES })
  } catch {
    await router.replace({ name: ROUTE_NAMES.LOGIN })
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <div class="signup" :class="{ 'signup--pin': step === 3 }">
    <aside class="signup__intro">
      <img class="signup__logo" :src="logo" alt="Onestep" width="2048" height="682" />
      <p class="signup__tagline">친구의 마음을 만나는 작은 마을</p>
      <ol class="signup__steps" aria-label="가입 단계">
        <li
          v-for="(label, index) in STEPS"
          :key="label"
          class="signup__step"
          :class="{
            'signup__step--done': index < step,
            'signup__step--current': index === step,
          }"
          :aria-current="index === step ? 'step' : undefined"
        >
          <span class="signup__step-mark">
            <Check v-if="index < step" :size="16" :stroke-width="3" aria-hidden="true" />
            <template v-else>{{ index + 1 }}</template>
          </span>
          {{ label }}
        </li>
      </ol>
    </aside>

    <main class="signup__panel" :aria-labelledby="headingId">
      <img class="signup__mobile-logo" :src="logo" alt="Onestep" width="2048" height="682" />
      <header class="signup__header">
        <button type="button" class="signup__back" aria-label="이전 단계로" @click="back">
          <ChevronLeft :size="28" aria-hidden="true" />
        </button>
        <h1 class="signup__title">회원가입</h1>
        <span class="signup__count" :aria-label="`${STEPS.length}단계 중 ${step + 1}단계`">
          {{ step + 1 }} / {{ STEPS.length }}
        </span>
      </header>
      <div class="signup__progress" aria-hidden="true">
        <span
          v-for="index in STEPS.length"
          :key="index"
          :class="{ 'signup__progress-on': index <= step + 1 }"
        />
      </div>

      <!-- 1. 보호자 계정 -->
      <form v-if="step === 0" class="signup__body" novalidate @submit.prevent="next">
        <h2 :id="headingId" class="signup__heading">보호자 계정 만들기</h2>
        <p class="signup__sub">로그인할 때 사용할 정보를 입력해 주세요.</p>
        <div class="signup__fields">
          <TextField
            v-model="account.email"
            label="이메일"
            type="email"
            placeholder="name@example.com"
            autocomplete="email"
            :maxlength="100"
            :error="accountErrors.email"
          />
          <TextField
            v-model="account.password"
            label="비밀번호"
            type="password"
            placeholder="영문과 숫자를 섞어 8자 이상"
            autocomplete="new-password"
            :error="accountErrors.password"
          />
          <TextField
            v-model="account.passwordConfirm"
            label="비밀번호 확인"
            type="password"
            placeholder="비밀번호를 한 번 더 입력해 주세요"
            autocomplete="new-password"
            :error="accountErrors.passwordConfirm"
          />
          <TextField
            v-model="account.name"
            label="보호자 이름"
            placeholder="이름을 입력해 주세요"
            autocomplete="name"
            :maxlength="50"
            :error="accountErrors.name"
          />
          <TextField
            v-model="account.phone"
            label="전화번호"
            type="tel"
            inputmode="tel"
            placeholder="010-0000-0000"
            autocomplete="tel"
            optional
            :maxlength="20"
            :error="accountErrors.phone"
          />
        </div>
        <GlassButton type="submit" class="signup__next">다음</GlassButton>
      </form>

      <!-- 2. 아이 정보 -->
      <form v-else-if="step === 1" class="signup__body" novalidate @submit.prevent="next">
        <h2 :id="headingId" class="signup__heading">아이를 소개해 주세요</h2>
        <p class="signup__sub">마을 친구들이 닉네임으로 아이를 불러요.</p>
        <div class="signup__fields">
          <TextField
            v-model="child.nickname"
            label="아이 닉네임"
            placeholder="마을에서 사용할 이름"
            :maxlength="50"
            :error="childErrors.nickname"
          />
          <TextField
            v-model="child.birthDate"
            label="생년월일"
            type="date"
            :max="yesterday"
            min="2000-01-01"
            :error="childErrors.birthDate"
          />
          <fieldset class="signup__levels" :aria-invalid="childErrors.commLevel ? true : undefined">
            <legend class="signup__legend">의사소통 수준</legend>
            <label
              v-for="item in COMM_LEVELS"
              :key="item.level"
              class="signup__level"
              :class="{ 'signup__level--checked': child.commLevel === item.level }"
            >
              <input v-model="child.commLevel" type="radio" name="commLevel" :value="item.level" />
              <strong>{{ item.level }}단계</strong>
              {{ item.text }}
            </label>
            <p v-if="childErrors.commLevel" class="signup__error" role="alert">
              {{ childErrors.commLevel }}
            </p>
          </fieldset>
          <TextField
            v-model="child.interests"
            label="관심사"
            placeholder="예) 공룡, 기차, 종이접기"
            optional
            :maxlength="255"
          />
        </div>
        <GlassButton type="submit" class="signup__next">다음</GlassButton>
      </form>

      <!-- 3. 우리 동네 (선택) -->
      <form v-else-if="step === 2" class="signup__body" novalidate @submit.prevent="next">
        <span class="signup__badge" aria-hidden="true">
          <MapPinHouse :size="40" :stroke-width="1.8" />
        </span>
        <h2 :id="headingId" class="signup__heading signup__heading--center">우리 동네 날씨 설정</h2>
        <p class="signup__sub signup__sub--center">
          지금 있는 곳의 날씨를 마을에 반영해요.<br />건너뛰면 기본 지역의 날씨가 보여요.
        </p>
        <div class="signup__fields">
          <TextField
            v-model="regionName"
            label="동네 이름"
            placeholder="예) 가좌동"
            optional
            :maxlength="100"
          />
          <button
            type="button"
            class="signup__locate"
            :class="{ 'signup__locate--saved': locationState === 'saved' }"
            :aria-busy="locating || undefined"
            :disabled="locating"
            @click="locate"
          >
            <Check v-if="locationState === 'saved'" :size="20" aria-hidden="true" />
            <LocateFixed v-else :size="20" aria-hidden="true" />
            {{ locating ? '위치를 확인하고 있어요' : '현재 위치로 설정' }}
          </button>
          <p
            class="signup__hint"
            :class="{ 'signup__hint--error': locationState === 'denied' }"
            role="status"
          >
            {{ locationMessage }}
          </p>
        </div>
        <GlassButton type="submit" class="signup__next">다음</GlassButton>
        <button type="button" class="signup__skip" @click="skipRegion">건너뛰기</button>
      </form>

      <!-- 4. 보호자 PIN (입력 → 확인) -->
      <section v-else-if="step === 3" class="signup__body signup__body--pin">
        <img class="signup__avatar" :src="guardianAvatar" alt="" width="84" height="84" />
        <h2 :id="headingId" class="signup__heading signup__heading--center">
          {{ confirmingPin ? 'PIN을 한 번 더 입력해 주세요' : '보호자 PIN을 설정해 주세요' }}
        </h2>
        <p class="signup__sub signup__sub--center">
          {{
            confirmingPin
              ? '앞에서 입력한 숫자 4자리를 눌러 주세요.'
              : '보호자 화면에 들어갈 때 쓰는 숫자 4자리예요.'
          }}
        </p>
        <PinPad
          v-if="!confirmingPin"
          key="pin"
          v-model="pin"
          class="signup__pin"
          @complete="onPinComplete"
        />
        <PinPad
          v-else
          key="confirm"
          ref="pad"
          v-model="pinConfirm"
          class="signup__pin"
          :message="pinMessage"
          @complete="onPinComplete"
        />
      </section>

      <!-- 5. 정보 수집·이용 동의 -->
      <form v-else class="signup__body" novalidate @submit.prevent="submit">
        <span class="signup__badge" aria-hidden="true">
          <ShieldCheck :size="40" :stroke-width="1.8" />
        </span>
        <h2 :id="headingId" class="signup__heading signup__heading--center">
          마지막으로 동의해 주세요
        </h2>
        <p class="signup__sub signup__sub--center">
          아이의 정보를 어떻게 사용하는지 확인해 주세요.
        </p>
        <label class="signup__agree">
          <input v-model="agreed" type="checkbox" />
          <span>아동 정보 수집·이용에 동의합니다 <em>(필수)</em></span>
        </label>
        <button
          type="button"
          class="signup__terms-toggle"
          :aria-expanded="termsOpen"
          aria-controls="signup-terms"
          @click="termsOpen = !termsOpen"
        >
          <ChevronDown v-if="termsOpen" :size="16" aria-hidden="true" />
          <ChevronRight v-else :size="16" aria-hidden="true" />
          아동 정보 수집·이용 약관 전문 보기
        </button>
        <!-- TODO: 확정된 약관 문구를 받으면 바꾼다 -->
        <p v-show="termsOpen" id="signup-terms" class="signup__terms">
          아이의 닉네임, 생년월일, 의사소통 수준과 선택한 관심사를 맞춤 대화에 사용해요. 실제
          서비스에서는 이곳에 확정된 약관 전문을 표시합니다.
        </p>
        <p v-if="consentError" class="signup__error signup__error--center" role="alert">
          {{ consentError }}
        </p>
        <GlassButton type="submit" class="signup__next" :loading="submitting"
          >가입 완료</GlassButton
        >
      </form>
    </main>
  </div>
</template>

<style scoped lang="scss">
@use '@/assets/styles/variables' as *;
@use '@/assets/styles/mixins' as *;

// 시안 PC: 왼쪽에 로고·단계 목록, 오른쪽에 유리 카드
@mixin wide {
  @media (min-width: $bp-desktop) {
    @content;
  }
}

.signup {
  min-height: 100dvh;
  display: flex;
  justify-content: center;
  align-items: flex-start;
  padding: max(16px, env(safe-area-inset-top)) 16px 32px;
  background: url('@/assets/images/bg/meadow.jpg') 97% center / cover no-repeat fixed;
  color: $color-text;

  @include tablet {
    padding-top: 32px;
    background-position: 75% center;
  }

  @include wide {
    align-items: center;
    gap: clamp(64px, 12vw, 226px);
    padding: 48px 24px;
    background-position: center;
  }
}

.signup__intro {
  display: none;

  @include wide {
    display: block;
    width: 320px;
  }
}

.signup__logo {
  width: 286px;
  height: auto;
}

.signup__tagline {
  margin-top: 22px;
  font-size: 24px;
  font-weight: 700;
}

.signup__steps {
  margin-top: 30px;
  list-style: none;
  display: grid;
  gap: 16px;
}

.signup__step {
  display: flex;
  align-items: center;
  gap: 14px;
  font-size: 18px;
  font-weight: 600;
  color: $color-text-sub;

  &--current {
    color: $color-text;
    font-weight: 700;
  }
}

.signup__step-mark {
  display: grid;
  place-items: center;
  width: 34px;
  height: 34px;
  border-radius: 50%;
  background: rgb(255 255 255 / 85%);
  font-size: 15px;
  font-weight: 700;
  color: $color-text-sub;

  .signup__step--done & {
    background: #e3ffac;
    color: $color-accent-strong;
  }

  .signup__step--current & {
    background: $color-accent-strong;
    color: #fff;
  }
}

.signup__panel {
  width: 100%;
  max-width: 480px;

  @include wide {
    @include glass-card;
    flex: none;
    width: 480px;
    padding: 20px 34px 30px;
    border-radius: 40px;
  }
}

.signup__mobile-logo {
  display: block;
  width: 200px;
  height: auto;
  margin: 0 auto 8px;

  .signup--pin & {
    display: none;
  }

  @include wide {
    display: none;
  }
}

.signup__header {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  height: 52px;
}

.signup__back {
  position: absolute;
  left: -4px;
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  border-radius: 50%;
  color: $color-text;
  @include focus-ring;
}

.signup__title {
  font-size: 19px;
  font-weight: 700;
}

.signup__count {
  position: absolute;
  right: 4px;
  font-size: 15px;
  font-weight: 700;
}

.signup__progress {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 6px;
  margin: 6px 0 18px;

  span {
    height: 5px;
    border-radius: 3px;
    background: rgb(255 255 255 / 80%);
  }

  .signup__progress-on {
    background: $color-accent-strong;
  }
}

.signup__body {
  display: flex;
  flex-direction: column;
  @include glass-card;
  padding: 26px 20px 24px;
  border-radius: 32px;

  @include wide {
    padding: 8px 0 0;
    background: none;
    border: 0;
    box-shadow: none;
    backdrop-filter: none;
  }

  &--pin {
    align-items: center;
    padding-top: 8px;
    background: none;
    border: 0;
    box-shadow: none;
    backdrop-filter: none;
  }
}

.signup__heading {
  font-size: 24px;
  font-weight: 700;
  line-height: 1.3;

  &--center {
    text-align: center;
  }
}

.signup__sub {
  margin-top: 6px;
  font-size: 14px;
  font-weight: 500;
  line-height: 1.5;
  color: $color-text-sub;

  &--center {
    text-align: center;
  }
}

.signup__fields {
  display: grid;
  gap: 16px;
  margin-top: 20px;
}

.signup__levels {
  min-width: 0;
  margin: 0;
  padding: 0;
  border: 0;
  display: grid;
  gap: 8px;
}

.signup__legend {
  margin: 0 0 6px 4px;
  font-size: 14px;
  font-weight: 700;
}

.signup__level {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 46px;
  padding: 0 16px;
  border-radius: $radius-field;
  border: 1px solid $color-field-border;
  background: rgb(255 255 255 / 83%);
  font-size: 14px;
  font-weight: 500;
  cursor: pointer;
  transition:
    border-color 0.15s,
    background-color 0.15s;

  input {
    width: 20px;
    height: 20px;
    accent-color: $color-accent-strong;
  }

  strong {
    color: $color-accent-strong;
    font-weight: 700;
  }

  &:has(input:focus-visible) {
    outline: 3px solid rgb(64 138 50 / 55%);
    outline-offset: 2px;
  }

  &--checked {
    border: 2px solid $color-accent;
    background: rgb(227 255 172 / 55%);
  }
}

.signup__error {
  margin: 6px 4px 0;
  font-size: 13px;
  font-weight: 500;
  color: $color-danger;

  &--center {
    margin-top: 14px;
    text-align: center;
  }
}

.signup__next {
  margin-top: 24px;
}

.signup__badge {
  display: grid;
  place-items: center;
  width: 84px;
  height: 84px;
  margin: 0 auto 16px;
  border-radius: 50%;
  background: rgb(227 255 172 / 70%);
  color: $color-accent-strong;
}

.signup__locate {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  height: 53px;
  border-radius: 27px;
  border: 1px solid rgb(48 124 85 / 45%);
  background: rgb(237 250 232 / 85%);
  font-size: 16px;
  font-weight: 700;
  color: $color-accent-strong;
  @include focus-ring;

  &:disabled {
    opacity: 0.7;
  }

  &--saved {
    background: rgb(227 255 172 / 80%);
  }
}

.signup__hint {
  font-size: 13px;
  font-weight: 500;
  text-align: center;
  color: $color-text-sub;

  &--error {
    color: $color-danger;
  }
}

.signup__skip {
  align-self: center;
  margin-top: 14px;
  padding: 8px;
  font-size: 15px;
  font-weight: 700;
  text-decoration: underline;
  text-underline-offset: 4px;
  @include focus-ring;
}

.signup__avatar {
  width: 84px;
  height: 84px;
  margin-bottom: 18px;
}

.signup__pin {
  margin-top: 22px;
}

.signup__agree {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 26px;
  font-size: 15px;
  font-weight: 700;
  cursor: pointer;

  input {
    flex: none;
    width: 22px;
    height: 22px;
    accent-color: $color-accent-strong;
  }

  em {
    font-style: normal;
    color: $color-accent;
  }
}

.signup__terms-toggle {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  align-self: flex-start;
  margin-top: 14px;
  padding: 4px 0;
  font-size: 14px;
  font-weight: 500;
  text-decoration: underline;
  text-underline-offset: 3px;
  @include focus-ring;
}

.signup__terms {
  margin-top: 10px;
  padding: 14px 16px;
  border-radius: 16px;
  background: rgb(255 255 255 / 85%);
  font-size: 13px;
  line-height: 1.6;
  color: $color-text-sub;
}
</style>
