<!--
  위험 알림 목록 (시안 메뉴 '알림'. 화면 시안은 없어 연습 주제 목록과 같은 모양으로 만들었다).
  아이가 대화·영상편지 중 걱정되는 말을 하면 서버가 알림을 남긴다. 확인하면 PATCH /api/alerts/{id}/check.
-->
<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { ShieldAlert } from 'lucide-vue-next'

import { checkAlert, getAlerts } from '@/api/alert'
import { dateTimeLabel } from '@/constants/guardian'
import { useGuardianStore } from '@/stores/guardian'
import type { AlertCategory, AlertSource, GuardianAlert } from '@/types/report'

const CATEGORY_TEXT: Record<AlertCategory, string> = {
  SELF_HARM: '스스로를 해치는 것과 관련된 말을 했어요',
  VIOLENCE: '폭력과 관련된 말을 했어요',
  ANXIETY: '불안하거나 무서운 마음을 이야기했어요',
}
const SOURCE_TEXT: Record<AlertSource, string> = {
  SHORT_CHAT: '대화 중',
  VIDEO_LETTER: '영상편지 중',
}

const guardian = useGuardianStore()
const alerts = ref<GuardianAlert[]>([])
const onlyUnchecked = ref(false)
const loading = ref(true)
const loadError = ref('')
const checking = ref<number | null>(null)

const shown = computed(() =>
  onlyUnchecked.value ? alerts.value.filter((alert) => !alert.isChecked) : alerts.value,
)

async function load() {
  loading.value = true
  loadError.value = ''
  try {
    const result = await getAlerts()
    alerts.value = [...result.alerts].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    guardian.uncheckedAlerts = result.uncheckedCount
  } catch {
    loadError.value = '알림을 불러오지 못했어요.'
  } finally {
    loading.value = false
  }
}

async function check(alert: GuardianAlert) {
  checking.value = alert.alertId
  try {
    await checkAlert(alert.alertId)
    alert.isChecked = true
    guardian.uncheckedAlerts = Math.max(0, guardian.uncheckedAlerts - 1)
  } catch {
    loadError.value = '확인 처리를 하지 못했어요. 잠시 후 다시 시도해 주세요.'
  } finally {
    checking.value = null
  }
}

onMounted(load)
</script>

<template>
  <main class="alerts">
    <h1 class="alerts__title">알림</h1>
    <p class="alerts__lead">
      아이가 연습 중에 걱정되는 이야기를 하면 알려 드려요. 아이와 차분히 이야기를 나눠 보세요.
    </p>

    <div class="alerts__filters" role="tablist" aria-label="알림 나눠 보기">
      <button
        type="button"
        role="tab"
        class="alerts__filter"
        :class="{ 'is-active': !onlyUnchecked }"
        :aria-selected="!onlyUnchecked"
        @click="onlyUnchecked = false"
      >
        전체
      </button>
      <button
        type="button"
        role="tab"
        class="alerts__filter"
        :class="{ 'is-active': onlyUnchecked }"
        :aria-selected="onlyUnchecked"
        @click="onlyUnchecked = true"
      >
        확인 안 한 알림 {{ guardian.uncheckedAlerts || '' }}
      </button>
    </div>

    <p v-if="loading" class="alerts__state" role="status">알림을 불러오고 있어요…</p>
    <div v-else-if="loadError" class="alerts__state" role="alert">
      {{ loadError }}
      <button type="button" class="alerts__link" @click="load">다시 불러오기</button>
    </div>
    <p v-else-if="shown.length === 0" class="alerts__state">
      {{ onlyUnchecked ? '확인하지 않은 알림이 없어요.' : '아직 받은 알림이 없어요.' }}
    </p>
    <ul v-else class="alerts__list">
      <li
        v-for="alert in shown"
        :key="alert.alertId"
        class="alerts__card"
        :class="{ 'is-checked': alert.isChecked }"
      >
        <ShieldAlert :size="26" class="alerts__icon" aria-hidden="true" />
        <div class="alerts__text">
          <strong>{{ CATEGORY_TEXT[alert.category] ?? '걱정되는 이야기를 했어요' }}</strong>
          <span>{{ SOURCE_TEXT[alert.source] ?? '' }} · {{ dateTimeLabel(alert.createdAt) }}</span>
        </div>
        <span v-if="alert.isChecked" class="alerts__done">확인함</span>
        <button
          v-else
          type="button"
          class="alerts__check"
          :disabled="checking === alert.alertId"
          :aria-busy="checking === alert.alertId || undefined"
          @click="check(alert)"
        >
          확인했어요
        </button>
      </li>
    </ul>
  </main>
</template>

<style scoped lang="scss">
@use '@/assets/styles/variables' as *;
@use '@/assets/styles/mixins' as *;

.alerts {
  padding: 44px 20px 32px;
  max-width: 820px;

  @include tablet {
    padding: 56px 40px 48px;
  }

  @include desktop {
    padding: 72px 62px 64px;
  }

  @include landscape-compact {
    max-width: 960px;
    padding: 16px 20px 28px;
  }
}

.alerts__title {
  font-size: 32px;
  font-weight: 800;
  letter-spacing: -0.02em;

  @include tablet {
    font-size: 38px;
  }

  @include landscape-compact {
    font-size: 24px;
  }
}

.alerts__lead {
  margin-top: 10px;
  color: $color-text-sub;
  line-height: 1.6;
}

.alerts__filters {
  display: flex;
  gap: 6px;
  margin-top: 22px;

  @include landscape-compact {
    margin-top: 14px;
  }
}

.alerts__filter {
  padding: 10px 18px;
  border-radius: 999px;
  font-size: 16px;
  font-weight: 600;
  color: $color-text;
  @include focus-ring;

  &.is-active {
    background: $color-text;
    color: #fff;
    font-weight: 700;
  }
}

.alerts__list {
  display: flex;
  flex-direction: column;
  gap: 14px;
  margin-top: 24px;

  @include landscape-compact {
    margin-top: 14px;
    gap: 10px;
  }
}

.alerts__card {
  @include glass-card;
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 18px 20px;

  @include landscape-compact {
    padding: 13px 16px;
  }

  &.is-checked {
    opacity: 0.72;
  }
}

.alerts__icon {
  flex: none;
  color: #b7791f;

  .is-checked & {
    color: $color-text-sub;
  }
}

.alerts__text {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 5px;

  strong {
    font-size: 16px;
    font-weight: 700;
    line-height: 1.45;
  }

  span {
    font-size: 14px;
    color: $color-text-sub;
  }
}

.alerts__check {
  flex: none;
  padding: 9px 14px;
  border-radius: 999px;
  background: #d6f1c3;
  font-size: 14px;
  font-weight: 700;
  color: $color-accent-strong;
  @include focus-ring;

  &:disabled {
    opacity: 0.6;
  }
}

.alerts__done {
  flex: none;
  font-size: 14px;
  font-weight: 600;
  color: $color-text-sub;
}

.alerts__state {
  margin-top: 32px;
  color: $color-text-sub;
}

.alerts__link {
  display: block;
  margin-top: 12px;
  color: $color-link;
  font-weight: 700;
  text-decoration: underline;
  @include focus-ring;
}
</style>
