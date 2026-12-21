<!--
  SCR-AUTH-003 프로필 선택 (시안 3번 모바일, 8번 PC).
  아이를 고르면 마을로, 보호자를 고르면 PIN 확인을 띄운다.
  보호자 화면 주소로 바로 들어와 이리로 온 경우(?guardianRedirect=) PIN 확인을 바로 띄우고, 맞으면 그 주소로 보낸다.
-->
<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import childAvatar from '@/assets/images/avatar/child.png'
import guardianAvatar from '@/assets/images/avatar/guardian.png'
import clover from '@/assets/images/brand/clover.png'
import GuardianPinOverlay from '@/components/auth/GuardianPinOverlay.vue'
import MeadowScreen from '@/components/common/MeadowScreen.vue'
import { isApiError } from '@/api/http'
import { ROUTE_NAMES } from '@/constants/routes'
import { useProfileStore } from '@/stores/profile'

const router = useRouter()
const route = useRoute()
const profileStore = useProfileStore()

const loading = ref(false)
const loadError = ref('')
const pinOpen = ref(typeof route.query.guardianRedirect === 'string')

async function load() {
  loading.value = true
  loadError.value = ''
  try {
    await profileStore.fetchProfiles()
  } catch (error) {
    // 401 은 http.ts 가 로그인 화면으로 보낸다
    loadError.value =
      isApiError(error) && error.code === 'NETWORK_ERROR'
        ? '서버에 연결할 수 없어요.'
        : '프로필을 불러오지 못했어요.'
  } finally {
    loading.value = false
  }
}

async function selectChild(childId: number) {
  profileStore.selectChild(childId)
  await router.push({ name: ROUTE_NAMES.VILLAGE })
}

function closePin() {
  pinOpen.value = false
  if (route.query.guardianRedirect) {
    void router.replace({ query: {} })
  }
}

async function onVerified() {
  const redirect = route.query.guardianRedirect
  if (typeof redirect === 'string' && redirect.startsWith('/guardian')) {
    await router.push(redirect)
  } else {
    await router.push({ name: ROUTE_NAMES.GUARDIAN_REPORTS })
  }
}

onMounted(load)
</script>

<template>
  <MeadowScreen
    show-back
    back-label="시작 화면으로"
    :inert="pinOpen"
    @back="router.push({ name: ROUTE_NAMES.START })"
  >
    <img class="profiles__clover" :src="clover" alt="" width="82" height="78" />
    <h1 class="profiles__heading">누가 들어갈까요?</h1>

    <div v-if="loadError" class="profiles__error" role="alert">
      <p>{{ loadError }}</p>
      <button type="button" class="profiles__retry" @click="load">다시 불러오기</button>
    </div>

    <ul v-else class="profiles__list" :aria-busy="loading || undefined">
      <template v-if="profileStore.profiles">
        <li v-for="child in profileStore.profiles.children" :key="child.childId">
          <button type="button" class="profiles__item" @click="selectChild(child.childId)">
            <img class="profiles__bubble" :src="childAvatar" alt="" />
            <span class="profiles__name">{{ child.nickname }}</span>
          </button>
        </li>
      </template>
      <template v-else>
        <li v-for="index in 1" :key="index" aria-hidden="true">
          <div class="profiles__item profiles__item--placeholder">
            <span class="profiles__bubble profiles__bubble--empty" />
            <span class="profiles__name">&nbsp;</span>
          </div>
        </li>
      </template>
      <li>
        <button type="button" class="profiles__item" @click="pinOpen = true">
          <img class="profiles__bubble" :src="guardianAvatar" alt="" />
          <span class="profiles__name">보호자</span>
        </button>
      </li>
    </ul>
  </MeadowScreen>

  <GuardianPinOverlay v-if="pinOpen" @close="closePin" @verified="onVerified" />
</template>

<style scoped lang="scss">
@use '@/assets/styles/variables' as *;
@use '@/assets/styles/mixins' as *;

.profiles__clover {
  width: 70px;
  height: auto;
  margin-top: 20px;

  @include desktop {
    width: 82px;
    margin-top: 0;
  }

  @include landscape-compact {
    width: 44px;
    margin-top: 0;
  }
}

.profiles__heading {
  margin-top: 28px;
  font-size: 30px;
  font-weight: 700;
  line-height: 1.25;
  text-align: center;

  @include tablet {
    font-size: 40px;
  }

  @include desktop {
    margin-top: 40px;
    font-size: 50px;
  }

  @include landscape-compact {
    margin-top: 10px;
    font-size: 24px;
  }
}

.profiles__list {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 20px 16px;
  margin: 40px 0 0;
  padding: 0;
  list-style: none;

  @include tablet {
    gap: 28px 56px;
  }

  @include desktop {
    gap: 32px 102px;
    margin-top: 58px;
  }

  @include landscape-compact {
    margin-top: 18px;
    gap: 16px 40px;
  }
}

.profiles__item {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 18px;
  border-radius: 24px;
  @include focus-ring;

  @include desktop {
    gap: 34px;
  }

  @include landscape-compact {
    gap: 10px;
  }
}

.profiles__bubble {
  // 360px 화면에서도 두 개가 한 줄에 들어가게 줄인다
  width: min(160px, calc(50vw - 20px));
  height: min(160px, calc(50vw - 20px));
  border-radius: 50%;
  transition: transform 0.2s ease-out;

  .profiles__item:hover &,
  .profiles__item:focus-visible & {
    transform: translateY(-4px) scale(1.03);
  }

  .profiles__item:active & {
    transform: scale(0.97);
  }

  @include tablet {
    width: 200px;
    height: 200px;
  }

  @include desktop {
    width: 245px;
    height: 245px;
  }

  @include landscape-compact {
    width: 112px;
    height: 112px;
  }

  &--empty {
    display: block;
    background: rgb(255 255 255 / 40%);
    box-shadow: inset 0 0 0 2px rgb(255 255 255 / 70%);
  }
}

.profiles__name {
  font-size: 22px;
  font-weight: 700;
  line-height: 1.2;

  @include desktop {
    font-size: 30px;
  }

  @include landscape-compact {
    font-size: 17px;
  }
}

.profiles__error {
  @include glass-card;

  margin-top: 40px;
  padding: 20px 24px;
  text-align: center;
  font-weight: 600;
}

.profiles__retry {
  min-height: 44px;
  margin-top: 8px;
  padding: 0 12px;
  font-weight: 700;
  color: $color-link;
  @include focus-ring;
}
</style>
