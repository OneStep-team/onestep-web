<!--
  SCR-GRD-005 내 정보 (시안 메뉴 '내 정보'. 화면 시안은 없어 다른 보호자 화면과 같은 카드 모양으로 만들었다).
  - 보호자 정보: PUT /api/members/me (동네 정보는 화면에서 고치지 않고 그대로 다시 보낸다)
  - 아이 정보: PUT /api/members/me/children/{childId}
  - 비밀번호 바꾸기, 보호자 PIN 바꾸기 (둘 다 지금 비밀번호 확인)
  - 로그아웃, 회원 탈퇴 (DELETE /api/members/me)
-->
<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'

import { isApiError } from '@/api/http'
import { changePassword, changePin, updateChild, updateMe, withdraw } from '@/api/member'
import GlassButton from '@/components/common/GlassButton.vue'
import SelectField from '@/components/common/SelectField.vue'
import TextField from '@/components/common/TextField.vue'
import { COMM_LEVEL_LABELS } from '@/constants/guardian'
import { ROUTE_NAMES } from '@/constants/routes'
import { useAuthStore } from '@/stores/auth'
import { useGuardianStore } from '@/stores/guardian'
import type { CommLevel } from '@/types/member'
import { localYesterdayIso } from '@/utils/date'

type Panel = 'member' | 'child' | 'password' | 'pin' | 'withdraw'

const PASSWORD_PATTERN = /^(?=.*[A-Za-z])(?=.*\d).{8,}$/
const PHONE_PATTERN = /^[0-9-]{9,20}$/
const PIN_PATTERN = /^\d{4}$/

const router = useRouter()
const auth = useAuthStore()
const guardian = useGuardianStore()

const loading = ref(true)
const loadError = ref('')
const open = ref<Panel | null>(null)
const busy = ref(false)
const message = ref('')
const error = ref('')

const member = reactive({ name: '', phone: '' })
const child = reactive({
  nickname: '',
  birthDate: '',
  commLevel: null as CommLevel | null,
  interests: '',
})
const password = reactive({ current: '', next: '', confirm: '' })
const pin = reactive({ current: '', next: '' })
const leave = reactive({ password: '' })

const me = computed(() => guardian.me)
const levelOptions = ([1, 2, 3] as const).map((value) => ({
  value,
  label: COMM_LEVEL_LABELS[value],
}))
const yesterday = localYesterdayIso()

async function load() {
  loading.value = true
  loadError.value = ''
  try {
    await guardian.loadMe(true)
  } catch {
    loadError.value = '내 정보를 불러오지 못했어요.'
  } finally {
    loading.value = false
  }
}

function openPanel(panel: Panel) {
  error.value = ''
  message.value = ''
  open.value = open.value === panel ? null : panel
  const value = me.value
  if (!value) {
    return
  }
  if (panel === 'member') {
    Object.assign(member, { name: value.name, phone: value.phone ?? '' })
  } else if (panel === 'child') {
    Object.assign(child, {
      nickname: value.child.nickname,
      birthDate: value.child.birthDate,
      commLevel: value.child.commLevel,
      interests: value.child.interests ?? '',
    })
  }
  Object.assign(password, { current: '', next: '', confirm: '' })
  Object.assign(pin, { current: '', next: '' })
  leave.password = ''
}

/** 공통: 요청을 보내고, 지금 비밀번호가 틀리면 그렇게 알려 준다 */
async function run(task: () => Promise<void>, done: string) {
  busy.value = true
  error.value = ''
  try {
    await task()
    open.value = null
    message.value = done
  } catch (failure) {
    error.value = !isApiError(failure)
      ? '처리하지 못했어요.'
      : auth.isDemo
        ? failure.message
        : failure.code === 'PASSWORD_MISMATCH'
          ? '지금 비밀번호가 맞지 않아요.'
          : failure.code === 'INVALID_INPUT'
            ? '입력한 내용을 다시 확인해 주세요.'
            : '처리하지 못했어요. 잠시 후 다시 시도해 주세요.'
  } finally {
    busy.value = false
  }
}

function saveMember() {
  const value = me.value
  if (!value) return
  if (!member.name.trim()) {
    error.value = '이름을 적어 주세요.'
    return
  }
  const phone = member.phone.trim()
  if (phone && !PHONE_PATTERN.test(phone)) {
    error.value = '전화번호는 숫자와 - 만 적어 주세요.'
    return
  }
  void run(async () => {
    guardian.me = await updateMe({
      name: member.name.trim(),
      ...(phone ? { phone } : {}),
      ...(value.region ? { region: value.region } : {}),
    })
  }, '보호자 정보를 저장했어요.')
}

function saveChild() {
  const value = me.value
  if (!value) return
  if (!child.nickname.trim() || !child.birthDate || child.commLevel === null) {
    error.value = '닉네임, 생년월일, 의사소통 수준을 모두 채워 주세요.'
    return
  }
  if (child.birthDate > yesterday) {
    error.value = '생년월일은 오늘보다 앞선 날짜를 입력해 주세요.'
    return
  }
  const commLevel = child.commLevel
  const interests = child.interests.trim()
  void run(async () => {
    const updated = await updateChild(value.child.childId, {
      nickname: child.nickname.trim(),
      birthDate: child.birthDate,
      commLevel,
      ...(interests ? { interests } : {}),
    })
    if (guardian.me) {
      guardian.me = { ...guardian.me, child: updated }
    }
  }, '아이 정보를 저장했어요.')
}

function savePassword() {
  if (!password.current) {
    error.value = '지금 비밀번호를 적어 주세요.'
    return
  }
  if (!PASSWORD_PATTERN.test(password.next)) {
    error.value = '새 비밀번호는 영문과 숫자를 섞어 8자 이상으로 적어 주세요.'
    return
  }
  if (password.next !== password.confirm) {
    error.value = '새 비밀번호가 서로 달라요.'
    return
  }
  void run(
    () => changePassword({ currentPassword: password.current, newPassword: password.next }),
    '비밀번호를 바꿨어요.',
  )
}

function savePin() {
  if (!pin.current) {
    error.value = '지금 비밀번호를 적어 주세요.'
    return
  }
  if (!PIN_PATTERN.test(pin.next)) {
    error.value = '새 PIN 은 숫자 4자리로 적어 주세요.'
    return
  }
  void run(
    () => changePin({ currentPassword: pin.current, newPin: pin.next }),
    '보호자 PIN 을 바꿨어요.',
  )
}

function confirmWithdraw() {
  if (!leave.password) {
    error.value = '비밀번호를 적어 주세요.'
    return
  }
  void run(async () => {
    await withdraw({ password: leave.password })
    auth.logout()
    await router.replace({ name: ROUTE_NAMES.START })
  }, '')
}

async function logout() {
  auth.logout()
  await router.replace({ name: ROUTE_NAMES.START })
}

onMounted(load)
</script>

<template>
  <main class="mypage">
    <h1 class="mypage__title">내 정보</h1>

    <p v-if="loading" class="mypage__state" role="status">내 정보를 불러오고 있어요…</p>
    <div v-else-if="loadError || !me" class="mypage__state" role="alert">
      {{ loadError || '내 정보를 찾을 수 없어요.' }}
      <button type="button" class="mypage__link" @click="load">다시 불러오기</button>
    </div>

    <template v-else>
      <p v-if="message" class="mypage__message" role="status">{{ message }}</p>

      <!-- 보호자 정보 -->
      <section class="mypage__card" aria-labelledby="mypage-member">
        <div class="mypage__card-head">
          <h2 id="mypage-member">보호자 정보</h2>
          <button type="button" class="mypage__edit" @click="openPanel('member')">
            {{ open === 'member' ? '닫기' : '고치기' }}
          </button>
        </div>
        <form v-if="open === 'member'" class="mypage__form" novalidate @submit.prevent="saveMember">
          <TextField v-model="member.name" label="이름" autocomplete="name" :maxlength="50" />
          <TextField
            v-model="member.phone"
            label="전화번호"
            type="tel"
            inputmode="tel"
            autocomplete="tel"
            optional
          />
          <p v-if="error" class="mypage__error" role="alert">{{ error }}</p>
          <GlassButton type="submit" :loading="busy">저장하기</GlassButton>
        </form>
        <dl v-else class="mypage__info">
          <dt>이메일</dt>
          <dd>{{ me.email }}</dd>
          <dt>이름</dt>
          <dd>{{ me.name }}</dd>
          <dt>전화번호</dt>
          <dd>{{ me.phone || '없음' }}</dd>
          <dt>동네</dt>
          <dd>{{ me.region?.name || '없음' }}</dd>
        </dl>
      </section>

      <!-- 아이 정보 -->
      <section class="mypage__card" aria-labelledby="mypage-child">
        <div class="mypage__card-head">
          <h2 id="mypage-child">아이 정보</h2>
          <button type="button" class="mypage__edit" @click="openPanel('child')">
            {{ open === 'child' ? '닫기' : '고치기' }}
          </button>
        </div>
        <form v-if="open === 'child'" class="mypage__form" novalidate @submit.prevent="saveChild">
          <TextField v-model="child.nickname" label="닉네임" :maxlength="20" />
          <TextField v-model="child.birthDate" label="생년월일" type="date" :max="yesterday" />
          <SelectField v-model="child.commLevel" label="의사소통 수준" :options="levelOptions" />
          <TextField
            v-model="child.interests"
            label="관심사"
            placeholder="예) 공룡, 그림 그리기"
            optional
            :maxlength="255"
          />
          <p v-if="error" class="mypage__error" role="alert">{{ error }}</p>
          <GlassButton type="submit" :loading="busy">저장하기</GlassButton>
        </form>
        <dl v-else class="mypage__info">
          <dt>닉네임</dt>
          <dd>{{ me.child.nickname }}</dd>
          <dt>생년월일</dt>
          <dd>{{ me.child.birthDate }} (만 {{ me.child.age }}세)</dd>
          <dt>의사소통 수준</dt>
          <dd>{{ COMM_LEVEL_LABELS[me.child.commLevel] }}</dd>
          <dt>관심사</dt>
          <dd>{{ me.child.interests || '없음' }}</dd>
        </dl>
      </section>

      <!-- 보안 -->
      <section class="mypage__card" aria-labelledby="mypage-security">
        <h2 id="mypage-security">보안</h2>
        <div class="mypage__row">
          <span>비밀번호</span>
          <button type="button" class="mypage__edit" @click="openPanel('password')">
            {{ open === 'password' ? '닫기' : '바꾸기' }}
          </button>
        </div>
        <form
          v-if="open === 'password'"
          class="mypage__form"
          novalidate
          @submit.prevent="savePassword"
        >
          <TextField
            v-model="password.current"
            label="지금 비밀번호"
            type="password"
            autocomplete="current-password"
          />
          <TextField
            v-model="password.next"
            label="새 비밀번호"
            type="password"
            autocomplete="new-password"
            placeholder="영문과 숫자를 섞어 8자 이상"
          />
          <TextField
            v-model="password.confirm"
            label="새 비밀번호 확인"
            type="password"
            autocomplete="new-password"
          />
          <p v-if="error" class="mypage__error" role="alert">{{ error }}</p>
          <GlassButton type="submit" :loading="busy">비밀번호 바꾸기</GlassButton>
        </form>

        <div class="mypage__row">
          <span>보호자 PIN</span>
          <button type="button" class="mypage__edit" @click="openPanel('pin')">
            {{ open === 'pin' ? '닫기' : '바꾸기' }}
          </button>
        </div>
        <form v-if="open === 'pin'" class="mypage__form" novalidate @submit.prevent="savePin">
          <TextField
            v-model="pin.current"
            label="지금 비밀번호"
            type="password"
            autocomplete="current-password"
          />
          <TextField
            v-model="pin.next"
            label="새 PIN (숫자 4자리)"
            type="password"
            inputmode="numeric"
            autocomplete="off"
            :maxlength="4"
          />
          <p v-if="error" class="mypage__error" role="alert">{{ error }}</p>
          <GlassButton type="submit" :loading="busy">PIN 바꾸기</GlassButton>
        </form>
      </section>

      <div class="mypage__footer">
        <button type="button" class="mypage__plain" @click="logout">로그아웃</button>
        <button type="button" class="mypage__plain is-quiet" @click="openPanel('withdraw')">
          회원 탈퇴
        </button>
      </div>

      <section
        v-if="open === 'withdraw'"
        class="mypage__card mypage__danger"
        role="alertdialog"
        aria-labelledby="mypage-withdraw"
      >
        <h2 id="mypage-withdraw">회원 탈퇴</h2>
        <p class="mypage__warn">
          탈퇴하면 아이의 연습 기록과 리포트가 모두 지워지고 되돌릴 수 없어요. 계속하려면 비밀번호를 적어 주세요.
        </p>
        <form class="mypage__form" novalidate @submit.prevent="confirmWithdraw">
          <TextField
            v-model="leave.password"
            label="비밀번호"
            type="password"
            autocomplete="current-password"
          />
          <p v-if="error" class="mypage__error" role="alert">{{ error }}</p>
          <div class="mypage__danger-buttons">
            <button type="button" class="mypage__plain" @click="open = null">취소</button>
            <button
              type="submit"
              class="mypage__leave"
              :disabled="busy"
              :aria-busy="busy || undefined"
            >
              탈퇴하기
            </button>
          </div>
        </form>
      </section>
    </template>
  </main>
</template>

<style scoped lang="scss">
@use '@/assets/styles/variables' as *;
@use '@/assets/styles/mixins' as *;

.mypage {
  display: flex;
  flex-direction: column;
  gap: 18px;
  padding: 44px 20px 32px;
  max-width: 720px;

  @include tablet {
    padding: 56px 40px 48px;
  }

  @include desktop {
    padding: 72px 62px 64px;
  }

  @include landscape-compact {
    max-width: 960px;
    padding: 16px 20px 28px;
    gap: 12px;
  }
}

.mypage__title {
  margin-bottom: 10px;
  font-size: 32px;
  font-weight: 800;
  letter-spacing: -0.02em;

  @include tablet {
    font-size: 38px;
  }

  @include landscape-compact {
    margin-bottom: 4px;
    font-size: 24px;
  }
}

.mypage__card {
  @include glass-card;
  padding: 22px 24px;

  @include landscape-compact {
    padding: 14px 18px;
  }

  h2 {
    font-size: 19px;
    font-weight: 800;
  }
}

.mypage__card-head,
.mypage__row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.mypage__row {
  margin-top: 14px;
  padding-top: 14px;
  border-top: 1px solid rgb(48 124 85 / 10%);
  font-size: 16px;
  font-weight: 600;

  h2 + & {
    border-top: 0;
    padding-top: 0;
  }
}

.mypage__edit {
  padding: 8px 14px;
  border-radius: 999px;
  background: #e3f5d6;
  font-size: 14px;
  font-weight: 700;
  color: $color-accent-strong;
  @include focus-ring;
}

.mypage__info {
  display: grid;
  grid-template-columns: max-content 1fr;
  gap: 10px 20px;
  margin-top: 16px;
  font-size: 15px;

  @media (orientation: landscape) and (max-height: 540px) and (min-width: 680px) {
    margin-top: 10px;
    gap: 8px 16px;
    grid-template-columns: repeat(2, max-content minmax(0, 1fr));
  }

  dt {
    font-weight: 700;
    color: $color-text-sub;
  }

  dd {
    min-width: 0;
    overflow-wrap: anywhere;
  }
}

.mypage__form {
  display: flex;
  flex-direction: column;
  gap: 16px;
  margin-top: 16px;
}

.mypage__message {
  padding: 12px 16px;
  border-radius: 14px;
  background: #e3f5d6;
  font-weight: 700;
  color: $color-accent-strong;
}

.mypage__error {
  color: $color-danger;
  font-weight: 600;
}

.mypage__footer {
  display: flex;
  justify-content: space-between;
  margin-top: 6px;
}

.mypage__plain {
  padding: 10px 6px;
  font-size: 15px;
  font-weight: 700;
  color: $color-text;
  @include focus-ring;

  &.is-quiet {
    color: $color-text-sub;
    font-weight: 600;
  }
}

.mypage__danger {
  border-color: rgb(179 38 30 / 25%);
}

.mypage__warn {
  margin-top: 8px;
  line-height: 1.6;
  color: $color-text-sub;
}

.mypage__danger-buttons {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.mypage__leave {
  padding: 10px 18px;
  border-radius: 999px;
  background: $color-danger;
  color: #fff;
  font-weight: 700;
  @include focus-ring;

  &:disabled {
    opacity: 0.6;
  }
}

.mypage__state {
  color: $color-text-sub;
}

.mypage__link {
  display: block;
  margin-top: 12px;
  color: $color-link;
  font-weight: 700;
  text-decoration: underline;
  @include focus-ring;
}
</style>
