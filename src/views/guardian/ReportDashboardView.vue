<!--
  SCR-GRD-001 성장 리포트 (시안 모바일 16, 데스크톱 06).
  - 이번 주 요일별 연습 횟수: GET /api/reports/weekly
  - 이번 주 성장: 가장 최근에 완성된 리포트의 요약 (GET /api/reports/{id})
  - 최근 대화: GET /api/reports. 장소·목표 기술은 주제 목록(GET /api/topics)에서 제목으로 찾아 붙인다.
-->
<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { Bell, ChevronRight } from 'lucide-vue-next'

import childAvatar from '@/assets/images/avatar/child.png'
import clover from '@/assets/images/brand/clover.png'
import { getReport, getReports, getWeeklyReport } from '@/api/report'
import { getTopics } from '@/api/topic'
import FriendAvatar from '@/components/guardian/FriendAvatar.vue'
import GuardianHeader from '@/components/guardian/GuardianHeader.vue'
import WeeklyChart from '@/components/guardian/WeeklyChart.vue'
import { dateTimeLabel, npcOfPlaceName, weekRangeLabel } from '@/constants/guardian'
import { ROUTE_NAMES } from '@/constants/routes'
import { useGuardianStore } from '@/stores/guardian'
import type { ReportStatus, ReportSummary, WeeklyReport } from '@/types/report'
import type { TopicSummary } from '@/types/topic'

const router = useRouter()
const guardian = useGuardianStore()

const weekly = ref<WeeklyReport | null>(null)
const reports = ref<ReportSummary[]>([])
const topics = ref<TopicSummary[]>([])
const growth = ref<string | null>(null)
const loading = ref(true)
const loadError = ref('')

const STATUS_TEXT: Record<ReportStatus, string | null> = {
  DONE: null,
  GENERATING: '리포트를 만들고 있어요',
  FAILED: '리포트를 만들지 못했어요',
}

const recent = computed(() =>
  reports.value.slice(0, 6).map((report) => {
    const topic = topics.value.find((item) => item.title === report.topicTitle)
    const meta = [topic?.placeName, topic?.targetSkill].filter(Boolean).join(' · ')
    return {
      ...report,
      modelKey: npcOfPlaceName(topic?.placeName),
      meta: STATUS_TEXT[report.status] ?? (meta || dateTimeLabel(report.createdAt)),
    }
  }),
)

const childName = computed(() => guardian.me?.child.nickname ?? '')

async function load() {
  loading.value = true
  loadError.value = ''
  try {
    const [week, list, topicList] = await Promise.all([
      getWeeklyReport(),
      getReports(),
      getTopics().catch(() => []),
    ])
    weekly.value = week
    // 최신순으로 보여 준다
    reports.value = [...list].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    topics.value = topicList
    const latest = reports.value.find((report) => report.status === 'DONE')
    if (latest) {
      const detail = await getReport(latest.reportId).catch(() => null)
      growth.value = detail?.summary ?? detail?.detail?.parentStrengthSummary ?? null
    }
  } catch {
    loadError.value = '리포트를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.'
  } finally {
    loading.value = false
  }
}

function open(reportId: number) {
  void router.push({ name: ROUTE_NAMES.GUARDIAN_REPORT_DETAIL, params: { id: reportId } })
}

onMounted(load)
</script>

<template>
  <div class="report">
    <GuardianHeader
      class="report__bar"
      back-label="프로필 선택으로"
      :back-on-wide="false"
      @back="router.push({ name: ROUTE_NAMES.PROFILES })"
    >
      <template #end>
        <RouterLink
          :to="{ name: ROUTE_NAMES.GUARDIAN_ALERTS }"
          class="report__bell"
          :aria-label="
            guardian.uncheckedAlerts > 0
              ? `알림, 확인하지 않은 알림 ${guardian.uncheckedAlerts}건`
              : '알림'
          "
        >
          <Bell :size="26" :stroke-width="2" aria-hidden="true" />
          <span v-if="guardian.uncheckedAlerts > 0" class="report__bell-dot" aria-hidden="true" />
        </RouterLink>
      </template>
    </GuardianHeader>
    <p v-if="childName" class="report__child">
      <img :src="childAvatar" alt="" width="44" height="44" />
      {{ childName }}
    </p>

    <main class="report__body">
      <header class="report__head">
        <h1 class="report__title">성장 리포트</h1>
        <p class="report__range">{{ weekRangeLabel() }}</p>
      </header>

      <p v-if="loading" class="report__state" role="status">리포트를 불러오고 있어요…</p>
      <div v-else-if="loadError" class="report__state" role="alert">
        {{ loadError }}
        <button type="button" class="report__retry" @click="load">다시 불러오기</button>
      </div>

      <div v-else class="report__grid">
        <section class="report__card report__week" aria-labelledby="report-week">
          <h2 id="report-week" class="report__week-title">
            일주일 동안 {{ weekly?.total ?? 0 }}번 연습했어요
          </h2>
          <WeeklyChart :days="weekly?.days ?? []" />
        </section>

        <section class="report__card report__recent" aria-labelledby="report-recent">
          <h2 id="report-recent" class="report__section-title">최근 대화</h2>
          <p v-if="recent.length === 0" class="report__empty">
            아직 연습한 대화가 없어요. 아이가 마을에서 친구를 만나면 여기에 쌓여요.
          </p>
          <ul v-else class="report__list">
            <li v-for="item in recent" :key="item.reportId">
              <button type="button" class="report__item" @click="open(item.reportId)">
                <FriendAvatar :model-key="item.modelKey" :size="52" />
                <span class="report__item-text">
                  <strong>{{ item.topicTitle }}</strong>
                  <span :class="{ 'is-pending': item.status !== 'DONE' }">{{ item.meta }}</span>
                </span>
                <ChevronRight :size="22" class="report__chevron" aria-hidden="true" />
              </button>
            </li>
          </ul>
        </section>

        <section class="report__card report__growth" aria-labelledby="report-growth">
          <img :src="clover" alt="" class="report__clover" width="64" height="64" />
          <div>
            <h2 id="report-growth" class="report__growth-title">이번 주 성장</h2>
            <p class="report__growth-text">
              {{ growth ?? '연습을 마치면 아이가 잘한 점을 여기에 정리해 드려요.' }}
            </p>
          </div>
        </section>
      </div>
    </main>
  </div>
</template>

<style scoped lang="scss">
@use '@/assets/styles/variables' as *;
@use '@/assets/styles/mixins' as *;

.report__bar {
  @include tablet {
    display: none;
  }
}

.report__child {
  position: absolute;
  top: 12px;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 20px;
  font-weight: 700;

  img {
    width: 44px;
    height: 44px;
    border-radius: 50%;
  }

  @include tablet {
    display: none;
  }
}

.report {
  position: relative;
}

.report__bell {
  position: relative;
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  color: $color-text;
  @include focus-ring;
}

.report__bell-dot {
  position: absolute;
  top: 8px;
  right: 9px;
  width: 9px;
  height: 9px;
  border-radius: 50%;
  background: $color-danger;
}

.report__body {
  padding: 16px 20px 32px;

  @include tablet {
    padding: 56px 40px 48px;
  }

  @include desktop {
    padding: 72px 52px 56px 62px;
    max-width: 1190px;
  }
}

.report__title {
  font-size: 32px;
  font-weight: 800;
  letter-spacing: -0.02em;

  @include tablet {
    font-size: 38px;
  }
}

.report__range {
  margin-top: 6px;
  font-size: 17px;
  color: $color-text-sub;
}

.report__state {
  margin-top: 40px;
  color: $color-text-sub;
  font-size: 16px;
}

.report__retry {
  display: block;
  margin-top: 12px;
  color: $color-link;
  font-weight: 700;
  text-decoration: underline;
  @include focus-ring;
}

.report__grid {
  display: grid;
  gap: 20px;
  margin-top: 28px;
  grid-template-areas:
    'week'
    'growth'
    'recent';

  @include desktop {
    margin-top: 44px;
    gap: 28px;
    grid-template-columns: minmax(0, 1.6fr) minmax(0, 1fr);
    grid-template-areas:
      'week recent'
      'growth growth';
  }
}

.report__card {
  @include glass-card;
  padding: 22px;

  @include tablet {
    padding: 30px 32px;
  }
}

.report__week {
  grid-area: week;
  display: flex;
  flex-direction: column;
  gap: 22px;
}

.report__week-title {
  font-size: 22px;
  font-weight: 800;

  @include tablet {
    font-size: 26px;
  }
}

.report__recent {
  grid-area: recent;
}

.report__section-title {
  font-size: 22px;
  font-weight: 800;
  margin-bottom: 14px;
}

.report__empty {
  color: $color-text-sub;
  line-height: 1.6;
}

.report__list {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.report__item {
  display: flex;
  align-items: center;
  gap: 16px;
  width: 100%;
  padding: 12px 6px;
  border-radius: 18px;
  text-align: left;
  transition: background 0.15s;
  @include focus-ring;

  &:hover {
    background: rgb(214 241 195 / 35%);
  }
}

.report__item-text {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;

  strong {
    font-size: 17px;
    font-weight: 700;
    color: $color-text;
  }

  span {
    font-size: 14px;
    color: $color-text-sub;
  }

  .is-pending {
    color: $color-accent;
  }
}

.report__chevron {
  flex: none;
  color: $color-text;
}

.report__growth {
  grid-area: growth;
  display: flex;
  align-items: center;
  gap: 22px;
}

.report__clover {
  flex: none;
  width: 64px;
  height: 64px;
  object-fit: contain;
}

.report__growth-title {
  font-size: 20px;
  font-weight: 800;
}

.report__growth-text {
  margin-top: 6px;
  font-size: 16px;
  line-height: 1.55;
  color: $color-text;
}
</style>
