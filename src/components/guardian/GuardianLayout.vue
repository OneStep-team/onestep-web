<!--
  보호자 화면 틀 (시안 모바일 16~20, 데스크톱 06).
  - 넓은 화면(768px~): 왼쪽 메뉴(로고, 아이 이름, 성장 리포트·연습 주제·알림·내 정보)
  - 좁은 화면: 아래 탭 막대. 상세·작성 화면에서는 탭을 숨긴다 (route.meta.guardianTab)
-->
<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Bell, BookOpen, ChartNoAxesColumn, LogOut, UserRound } from 'lucide-vue-next'

import childAvatar from '@/assets/images/avatar/child.png'
import logo from '@/assets/images/brand/logo.webp'
import { ROUTE_NAMES } from '@/constants/routes'
import { useGuardianStore } from '@/stores/guardian'

const route = useRoute()
const router = useRouter()
const guardian = useGuardianStore()

const MENU = [
  {
    name: ROUTE_NAMES.GUARDIAN_REPORTS,
    label: '성장 리포트',
    short: '리포트',
    icon: ChartNoAxesColumn,
  },
  { name: ROUTE_NAMES.GUARDIAN_TOPICS, label: '연습 주제', short: '연습 주제', icon: BookOpen },
  { name: ROUTE_NAMES.GUARDIAN_ALERTS, label: '알림', short: '알림', icon: Bell },
  { name: ROUTE_NAMES.GUARDIAN_MYPAGE, label: '내 정보', short: '내 정보', icon: UserRound },
] as const

/** 지금 화면이 속한 메뉴 (상세 화면도 위 메뉴에 속한다) */
const section = computed(() => route.meta.guardianSection ?? null)
const showTabs = computed(() => route.meta.guardianTab === true)
const childName = computed(() => guardian.me?.child.nickname ?? '')

function exit() {
  // 보호자 화면을 벗어나면 라우터가 GUARDIAN 토큰을 지운다
  void router.push({ name: ROUTE_NAMES.PROFILES })
}

onMounted(() => {
  // 아이 이름과 알림 수는 없어도 화면은 쓸 수 있다
  guardian.loadMe().catch(() => undefined)
  guardian.refreshAlerts().catch(() => undefined)
})
</script>

<template>
  <div class="guardian" :class="{ 'guardian--tabs': showTabs }">
    <aside class="guardian__side">
      <img :src="logo" alt="한걸음" class="guardian__logo" width="164" height="55" />
      <div class="guardian__child">
        <img :src="childAvatar" alt="" class="guardian__avatar" width="52" height="52" />
        <span class="guardian__child-name">{{ childName }}</span>
      </div>
      <nav class="guardian__menu" aria-label="보호자 메뉴">
        <RouterLink
          v-for="item in MENU"
          :key="item.name"
          :to="{ name: item.name }"
          class="guardian__menu-item"
          :class="{ 'is-active': section === item.name }"
          :aria-current="section === item.name ? 'page' : undefined"
        >
          {{ item.label }}
          <span
            v-if="item.name === ROUTE_NAMES.GUARDIAN_ALERTS && guardian.uncheckedAlerts > 0"
            class="guardian__badge"
            :aria-label="`확인하지 않은 알림 ${guardian.uncheckedAlerts}건`"
          >
            {{ guardian.uncheckedAlerts }}
          </span>
        </RouterLink>
      </nav>
      <button type="button" class="guardian__exit" @click="exit">
        <LogOut :size="18" aria-hidden="true" />
        보호자 화면 나가기
      </button>
    </aside>

    <div class="guardian__main">
      <RouterView v-slot="{ Component }">
        <component :is="Component" :key="route.path" />
      </RouterView>
    </div>

    <nav v-if="showTabs" class="guardian__tabs" aria-label="보호자 메뉴">
      <RouterLink
        v-for="item in MENU"
        :key="item.name"
        :to="{ name: item.name }"
        class="guardian__tab"
        :class="{ 'is-active': section === item.name }"
        :aria-current="section === item.name ? 'page' : undefined"
      >
        <span class="guardian__tab-icon">
          <component :is="item.icon" :size="22" :stroke-width="2" aria-hidden="true" />
          <span
            v-if="item.name === ROUTE_NAMES.GUARDIAN_ALERTS && guardian.uncheckedAlerts > 0"
            class="guardian__dot"
            aria-hidden="true"
          />
        </span>
        {{ item.short }}
      </RouterLink>
    </nav>
  </div>
</template>

<style scoped lang="scss">
@use '@/assets/styles/variables' as *;
@use '@/assets/styles/mixins' as *;

.guardian {
  min-height: 100dvh;
  background: linear-gradient(160deg, #f1fbf2 0%, #e4f5e6 45%, #f6fcf4 100%) fixed;
  color: $color-text;

  @include guardian-rail {
    display: grid;
    grid-template-columns: 220px 1fr;
  }

  @include landscape-compact {
    grid-template-columns: 184px 1fr;
  }

  @include desktop {
    grid-template-columns: 250px 1fr;
  }
}

.guardian--tabs {
  // 아래 탭 막대만큼 비운다
  padding-bottom: calc(76px + env(safe-area-inset-bottom));

  @include guardian-rail {
    padding-bottom: 0;
  }
}

.guardian__side {
  display: none;

  @include guardian-rail {
    position: sticky;
    top: 0;
    height: 100dvh;
    display: flex;
    flex-direction: column;
    gap: 28px;
    padding: 36px 18px 28px;
    background: rgb(255 255 255 / 72%);
    border-right: 1px solid rgb(255 255 255 / 90%);
    backdrop-filter: blur(14px);
    overflow-y: auto;
  }

  @include landscape-compact {
    gap: 10px;
    padding: 12px 10px 10px;
  }
}

.guardian__logo {
  width: 150px;
  height: auto;
  margin-left: 10px;

  @include landscape-compact {
    width: 104px;
    margin-left: 6px;
  }
}

.guardian__child {
  display: flex;
  align-items: center;
  gap: 14px;
  padding-left: 8px;

  @include landscape-compact {
    gap: 8px;
    padding-left: 4px;
  }
}

.guardian__avatar {
  width: 52px;
  height: 52px;
  border-radius: 50%;
  object-fit: cover;

  @include landscape-compact {
    width: 34px;
    height: 34px;
  }
}

.guardian__child-name {
  font-size: 20px;
  font-weight: 700;

  @include landscape-compact {
    font-size: 15px;
  }
}

.guardian__menu {
  display: flex;
  flex-direction: column;
  gap: 10px;

  @include landscape-compact {
    gap: 4px;
  }
}

.guardian__menu-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px 24px;
  border-radius: 18px;
  font-size: 18px;
  font-weight: 700;
  color: $color-text;
  text-decoration: none;
  transition: background 0.15s;
  @include focus-ring;

  @include landscape-compact {
    padding: 9px 12px;
    border-radius: 12px;
    font-size: 14px;
  }

  &:hover {
    background: rgb(214 241 195 / 45%);
  }

  &.is-active {
    background: #d6f1c3;
  }
}

.guardian__badge {
  min-width: 24px;
  padding: 2px 8px;
  border-radius: 12px;
  background: $color-accent;
  color: #fff;
  font-size: 13px;
  text-align: center;

  @include landscape-compact {
    min-width: 20px;
    padding: 1px 6px;
    font-size: 11px;
  }
}

.guardian__exit {
  margin-top: auto;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px 24px;
  color: $color-text-sub;
  font-size: 15px;
  font-weight: 600;
  @include focus-ring;

  @include landscape-compact {
    gap: 6px;
    padding: 8px 12px;
    font-size: 13px;
  }
}

.guardian__main {
  min-width: 0;
}

.guardian__tabs {
  position: fixed;
  inset: auto 0 0;
  z-index: 10;
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  padding: 10px 8px calc(10px + env(safe-area-inset-bottom));
  background: rgb(255 255 255 / 94%);
  box-shadow: 0 -1px 0 rgb(48 124 85 / 8%);
  backdrop-filter: blur(12px);

  @include guardian-rail {
    display: none;
  }
}

.guardian__tab {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  font-size: 13px;
  font-weight: 600;
  color: $color-text-sub;
  text-decoration: none;
  @include focus-ring;

  &.is-active {
    color: $color-accent-strong;
  }
}

.guardian__tab-icon {
  position: relative;
  display: grid;
  place-items: center;
  width: 54px;
  height: 32px;
  border-radius: 16px;

  .is-active & {
    background: #d6f1c3;
  }
}

.guardian__dot {
  position: absolute;
  top: 3px;
  right: 14px;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: $color-danger;
}

@media print {
  .guardian {
    display: block !important;
    min-height: auto !important;
    padding-bottom: 0 !important;
    background: #fff !important;
  }

  .guardian__side,
  .guardian__tabs {
    display: none !important;
  }
}
</style>
