<!-- SCR-AUTH-001 로그인 (시안 2번). PC 시안이 없어 모바일 카드를 가운데에 둔다 -->
<script setup lang="ts">
import { reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import logo from '@/assets/images/brand/logo.webp'
import GlassButton from '@/components/common/GlassButton.vue'
import MeadowScreen from '@/components/common/MeadowScreen.vue'
import TextField from '@/components/common/TextField.vue'
import { isApiError } from '@/api/http'
import { ROUTE_NAMES } from '@/constants/routes'
import { DEMO_AVAILABLE, useAuthStore } from '@/stores/auth'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const router = useRouter()
const route = useRoute()
const auth = useAuthStore()

const form = reactive({ email: '', password: '' })
const errors = reactive({ email: '', password: '' })
const formError = ref('')
const submitting = ref(false)

function validate() {
  errors.email = !form.email.trim()
    ? '이메일을 입력해 주세요.'
    : EMAIL_PATTERN.test(form.email.trim())
      ? ''
      : '이메일 형식이 맞지 않아요.'
  errors.password = form.password ? '' : '비밀번호를 입력해 주세요.'
  return !errors.email && !errors.password
}

/** 로그인 전에 들어가려던 주소가 있으면 그리로, 없으면 프로필 선택으로 */
function goNext() {
  const redirect = route.query.redirect
  if (typeof redirect === 'string' && redirect.startsWith('/') && !redirect.startsWith('//')) {
    return router.replace(redirect)
  }
  return router.replace({ name: ROUTE_NAMES.PROFILES })
}

async function onSubmit() {
  formError.value = ''
  if (!validate()) {
    return
  }
  submitting.value = true
  try {
    await auth.login({ email: form.email.trim(), password: form.password })
    await goNext()
  } catch (error) {
    if (isApiError(error) && error.code === 'LOGIN_FAILED') {
      formError.value = '이메일 또는 비밀번호가 맞지 않아요.'
    } else if (isApiError(error) && error.code === 'NETWORK_ERROR') {
      formError.value = '서버에 연결할 수 없어요. 잠시 후 다시 시도해 주세요.'
    } else {
      formError.value = isApiError(error)
        ? error.message
        : '로그인하지 못했어요. 다시 시도해 주세요.'
    }
  } finally {
    submitting.value = false
  }
}

async function onDemo() {
  auth.startDemo()
  await router.replace({ name: ROUTE_NAMES.PROFILES })
}
</script>

<template>
  <MeadowScreen
    title="로그인"
    show-back
    back-label="시작 화면으로"
    @back="router.push({ name: ROUTE_NAMES.START })"
  >
    <img class="login__logo" :src="logo" alt="Onestep" width="212" height="71" />

    <form class="login__card" novalidate @submit.prevent="onSubmit">
      <h2 class="login__heading">다시 만나서 반가워요</h2>

      <TextField
        v-model="form.email"
        class="login__field"
        label="이메일"
        type="email"
        placeholder="haru@example.com"
        autocomplete="email"
        :error="errors.email"
      />
      <TextField
        v-model="form.password"
        class="login__field"
        label="비밀번호"
        type="password"
        autocomplete="current-password"
        :error="errors.password"
      />

      <p v-if="formError" class="login__form-error" role="alert">{{ formError }}</p>

      <GlassButton class="login__submit" type="submit" :loading="submitting">
        {{ submitting ? '로그인하는 중…' : '로그인' }}
      </GlassButton>

      <div class="login__links">
        <RouterLink class="login__link" :to="{ name: ROUTE_NAMES.SIGNUP }">회원가입</RouterLink>
        <template v-if="DEMO_AVAILABLE">
          <span class="login__divider" aria-hidden="true" />
          <button type="button" class="login__link login__link--sub" @click="onDemo">
            체험 모드로 둘러보기
          </button>
        </template>
      </div>
    </form>
  </MeadowScreen>
</template>

<style scoped lang="scss">
@use '@/assets/styles/variables' as *;
@use '@/assets/styles/mixins' as *;

.login__logo {
  width: 212px;
  height: auto;
  margin-top: 27px;

  @include desktop {
    width: 260px;
    margin-top: 0;
  }
}

.login__card {
  @include glass-card;

  width: 100%;
  max-width: 420px;
  margin-top: 41px;
  padding: 30px 12px 22px;

  @include tablet {
    padding: 36px 28px 24px;
  }
}

.login__heading {
  margin-bottom: 28px;
  font-size: 24px;
  font-weight: 700;
  line-height: 1.3;
  text-align: center;
}

.login__field + .login__field {
  margin-top: 24px;
}

.login__form-error {
  margin: 16px 4px 0;
  font-size: 14px;
  font-weight: 600;
  color: $color-danger;
  text-align: center;
}

.login__submit {
  margin-top: 32px;
}

.login__links {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 14px;
  margin-top: 18px;
}

.login__link {
  min-height: 44px;
  display: inline-flex;
  align-items: center;
  padding: 0 4px;
  font-size: 15px;
  font-weight: 700;
  color: $color-link;
  text-decoration: none;
  @include focus-ring;

  &:hover {
    text-decoration: underline;
  }

  &--sub {
    font-weight: 500;
    color: $color-text-sub;
  }
}

.login__divider {
  width: 1px;
  height: 14px;
  background: $color-field-border;
}
</style>
