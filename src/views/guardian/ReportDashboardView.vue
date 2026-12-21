<!--
  SCR-GRD-001 보호자 대시보드 (핵심 정보 중심 4블록).
  - 헤더 + 우측 '전문가 리포트 →' 버튼 + 3칸 요약 바
  - 중단 2열: 이번 주 연습(WeeklyChart) / 감정별 표현 현황
  - 하단 2열: 이번 주 성장 요약 / 최근 연습 기록 (행 클릭 → 회기 요약, '회기 기록지' → 전문가 리포트)
-->
<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { Bell, ChevronRight } from 'lucide-vue-next'

import { getReportOverview } from '@/api/report'
import GuardianHeader from '@/components/guardian/GuardianHeader.vue'
import WeeklyChart from '@/components/guardian/WeeklyChart.vue'
import { EMOTION_LABELS, weekRangeLabel } from '@/constants/guardian'
import { ROUTE_NAMES } from '@/constants/routes'
import { useGuardianStore } from '@/stores/guardian'
import type { ReportOverview, ReportSummary } from '@/types/report'

const router = useRouter()
const guardian = useGuardianStore()

const overview = ref<ReportOverview | null>(null)
const loading = ref(true)
const loadError = ref('')

const childSubtitle = computed(() => {
  const child = overview.value?.child
  const parts: string[] = []
  if (child) {
    parts.push(`${child.nickname} (만 ${child.age}세 · 표현 ${child.commLevel}단계)`)
  }
  parts.push(weekRangeLabel())
  if (overview.value?.toDate) {
    parts.push(`최근 업데이트 ${overview.value.toDate.replaceAll('-', '.')}`)
  }
  return parts.join(' · ')
})

const sessionDeltaText = computed(() => {
  if (!overview.value) {
    return ''
  }
  const diff = overview.value.sessionCount - overview.value.prevSessionCount
  if (diff === 0) {
    return '지난주와 동일'
  }
  return `지난주 대비 ${diff > 0 ? '+' : ''}${diff}회`
})

const eyeDeltaText = computed(() => {
  const delta = overview.value?.eyeContactDelta
  if (delta === null || delta === undefined) {
    return '표정·시선 추적 평균'
  }
  return `전주 대비 ${delta > 0 ? '+' : ''}${delta.toFixed(1)}%p`
})

const recentSessions = computed(() =>
  (overview.value?.recentSessions ?? []).slice(0, 4).map((item) => {
    const bits = [
      item.placeName,
      item.npcEmotion ? (EMOTION_LABELS[item.npcEmotion] ?? item.npcEmotion) : null,
      item.firstTryAccuracy !== null && item.firstTryAccuracy !== undefined
        ? `정반응 ${Math.round(item.firstTryAccuracy)}%`
        : null,
      item.avgEyeContactRatio !== null && item.avgEyeContactRatio !== undefined
        ? `눈맞춤 ${Math.round(item.avgEyeContactRatio)}%`
        : null,
    ].filter(Boolean)
    return {
      ...item,
      shortDate: shortDate(item.createdAt),
      summaryLine:
        item.status === 'GENERATING'
          ? '리포트를 만들고 있어요'
          : item.status === 'FAILED'
            ? '리포트를 만들지 못했어요'
            : bits.join(' · '),
    }
  }),
)

const latestDoneReportId = computed(
  () =>
    overview.value?.latestHomeMission?.reportId ??
    overview.value?.recentSessions.find((r) => r.status === 'DONE')?.reportId ??
    null,
)

function shortDate(iso: string) {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) {
    return ''
  }
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${m}.${day}`
}

async function load() {
  loading.value = true
  loadError.value = ''
  try {
    overview.value = await getReportOverview('1W')
  } catch {
    loadError.value = '리포트를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.'
  } finally {
    loading.value = false
  }
}

function openExpertOverall() {
  void router.push({
    name: ROUTE_NAMES.GUARDIAN_REPORT_EXPERT,
    query: { tab: 'overall' },
  })
}

function openExpertSession(reportId: number) {
  void router.push({
    name: ROUTE_NAMES.GUARDIAN_REPORT_EXPERT,
    query: { tab: 'session', reportId: String(reportId) },
  })
}

function openDetail(report: ReportSummary | number) {
  const id = typeof report === 'number' ? report : report.reportId
  void router.push({ name: ROUTE_NAMES.GUARDIAN_REPORT_DETAIL, params: { id } })
}

onMounted(load)
</script>

<template>
  <div class="dash">
    <GuardianHeader
      class="dash__mobile-bar"
      back-label="프로필 선택으로"
      :back-on-wide="false"
      @back="router.push({ name: ROUTE_NAMES.PROFILES })"
    >
      <template #end>
        <RouterLink
          :to="{ name: ROUTE_NAMES.GUARDIAN_ALERTS }"
          class="dash__bell"
          :aria-label="
            guardian.uncheckedAlerts > 0
              ? `알림, 확인하지 않은 알림 ${guardian.uncheckedAlerts}건`
              : '알림'
          "
        >
          <Bell :size="24" :stroke-width="1.8" aria-hidden="true" />
          <span v-if="guardian.uncheckedAlerts > 0" class="dash__bell-dot" aria-hidden="true" />
        </RouterLink>
      </template>
    </GuardianHeader>

    <main class="dash__body">
      <header class="dash__head">
        <div>
          <h1 class="dash__title">성장 리포트</h1>
          <p class="dash__subtitle">{{ childSubtitle }}</p>
        </div>
        <button type="button" class="dash__expert-btn" @click="openExpertOverall">
          전문가 리포트 →
        </button>
      </header>

      <p v-if="loading" class="dash__state" role="status">리포트를 불러오고 있어요…</p>
      <div v-else-if="loadError || !overview" class="dash__state" role="alert">
        {{ loadError || '리포트 정보를 찾을 수 없어요.' }}
        <button type="button" class="dash__retry" @click="load">다시 불러오기</button>
      </div>

      <div v-else class="dash__content">
        <!-- 1. 3칸 요약 바 -->
        <section class="dash-card dash__kpis" aria-label="핵심 요약 지표">
          <div class="dash__kpi">
            <span class="dash__kpi-label">이번 주 연습</span>
            <strong class="dash__kpi-value">{{ overview.weekly.total }}회</strong>
            <span class="dash__kpi-sub">{{ sessionDeltaText }}</span>
          </div>
          <div class="dash__kpi">
            <span class="dash__kpi-label">대화 정반응률</span>
            <strong class="dash__kpi-value">
              {{ overview.avgFirstTryAccuracy !== null ? `${Math.round(overview.avgFirstTryAccuracy)}%` : '—' }}
            </strong>
            <span class="dash__kpi-sub">최근 {{ overview.sessionCount }}회기 기준</span>
          </div>
          <div class="dash__kpi">
            <span class="dash__kpi-label">평균 눈맞춤</span>
            <strong class="dash__kpi-value">
              {{ overview.avgEyeContactRatio !== null ? `${Math.round(overview.avgEyeContactRatio)}%` : '—' }}
            </strong>
            <span
              class="dash__kpi-sub"
              :class="{ 'is-accent': (overview.eyeContactDelta ?? 0) > 0 }"
            >
              {{ eyeDeltaText }}
            </span>
          </div>
        </section>

        <!-- 2. 중단 2열: 이번 주 연습 / 감정별 표현 현황 -->
        <div class="dash__grid">
          <section class="dash-card dash__panel" aria-labelledby="dash-week-title">
            <div class="dash__panel-head">
              <h2 id="dash-week-title" class="dash__panel-title">이번 주 연습</h2>
              <span class="dash__panel-meta">
                총 {{ overview.weekly.total }}회<template v-if="overview.totalMinutes > 0">
                  · {{ overview.totalMinutes }}분</template
                >
              </span>
            </div>
            <div class="dash__chart-wrap">
              <WeeklyChart :days="overview.weekly.days" />
            </div>
          </section>

          <section class="dash-card dash__panel" aria-labelledby="dash-emo-title">
            <div class="dash__panel-head">
              <h2 id="dash-emo-title" class="dash__panel-title">감정별 표현 현황</h2>
              <span class="dash__panel-meta">누적 정반응률</span>
            </div>

            <div class="dash__emotions">
              <div
                v-for="row in overview.emotionStats"
                :key="row.emotion"
                class="dash__emotion-row"
              >
                <span class="dash__emotion-label">{{ EMOTION_LABELS[row.emotion] ?? row.emotion }}</span>
                <div class="dash__bar-track">
                  <div
                    class="dash__bar-fill"
                    :class="{ 'is-strong': (row.successRate ?? 0) >= 75 }"
                    :style="{ width: `${row.successRate ?? 0}%` }"
                  />
                </div>
                <span class="dash__emotion-val">
                  {{ row.successRate !== null ? `${row.successRate}%` : '—' }}
                </span>
              </div>
            </div>

            <p class="dash__confused">
              자주 헷갈리는 표정:
              <strong>{{ overview.topConfusedPair ?? '아직 집계되지 않았어요' }}</strong>
            </p>
          </section>
        </div>

        <!-- 3. 하단 2열: 이번 주 성장 요약 / 최근 연습 기록 -->
        <div class="dash__grid">
          <section class="dash-card dash__panel dash__summary" aria-labelledby="dash-summary-title">
            <div>
              <h2 id="dash-summary-title" class="dash__panel-title">이번 주 성장 요약</h2>
              <p class="dash__summary-text">
                {{
                  overview.latestParentSummary ??
                  '연습을 마치면 이번 주에 관찰된 강점과 연습 방향이 여기에 정리됩니다.'
                }}
              </p>
            </div>

            <div class="dash__mission">
              <p class="dash__mission-label">이번 주 가정 활동</p>
              <div class="dash__mission-row">
                <div class="min-w-0">
                  <p class="dash__mission-title">
                    {{ overview.latestHomeMission?.title ?? '최근 회기 이후 제안됩니다' }}
                  </p>
                  <p v-if="overview.latestHomeMission" class="dash__mission-meta">
                    약 {{ overview.latestHomeMission.durationMinutes }}분
                    <template v-if="overview.latestHomeMission.situationAndPrep">
                      · {{ overview.latestHomeMission.situationAndPrep }}
                    </template>
                  </p>
                </div>
                <button
                  v-if="latestDoneReportId"
                  type="button"
                  class="dash__text-link"
                  @click="openDetail(latestDoneReportId)"
                >
                  최근 회기 리포트 →
                </button>
              </div>
            </div>
          </section>

          <section class="dash-card dash__panel" aria-labelledby="dash-recent-title">
            <div class="dash__panel-head">
              <h2 id="dash-recent-title" class="dash__panel-title">최근 연습 기록</h2>
            </div>

            <p v-if="recentSessions.length === 0" class="dash__empty">
              아직 연습한 기록이 없습니다. 아이가 마을에서 대화를 마치면 여기에 표시됩니다.
            </p>

            <ul v-else class="dash__list">
              <li v-for="item in recentSessions" :key="item.reportId">
                <div
                  role="button"
                  tabindex="0"
                  class="dash__row"
                  @click="openDetail(item)"
                  @keydown.enter.prevent="openDetail(item)"
                  @keydown.space.prevent="openDetail(item)"
                >
                  <div class="dash__row-body">
                    <div class="dash__row-top">
                      <div class="dash__row-title-wrap">
                        <strong class="dash__row-title">{{ item.topicTitle }}</strong>
                        <span v-if="item.hasAlert" class="dash__flag is-danger">확인 필요</span>
                        <span v-else-if="item.reviewStatus === 'APPROVED'" class="dash__flag">
                          검토 완료
                        </span>
                      </div>
                      <span class="dash__row-date">{{ item.shortDate }}</span>
                    </div>
                    <div class="dash__row-bottom">
                      <span class="dash__row-meta">{{ item.summaryLine }}</span>
                      <button
                        v-if="item.status === 'DONE'"
                        type="button"
                        class="dash__record-link"
                        @click.stop="openExpertSession(item.reportId)"
                      >
                        회기 기록지
                      </button>
                    </div>
                  </div>
                  <ChevronRight :size="16" :stroke-width="1.6" class="dash__chevron" aria-hidden="true" />
                </div>
              </li>
            </ul>
          </section>
        </div>
      </div>
    </main>
  </div>
</template>

<style scoped lang="scss">
@use '@/assets/styles/variables' as *;
@use '@/assets/styles/mixins' as *;

.dash__mobile-bar {
  @include guardian-rail {
    display: none;
  }
}

.dash__bell {
  position: relative;
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  color: $color-text;
  @include focus-ring;
}

.dash__bell-dot {
  position: absolute;
  top: 9px;
  right: 10px;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: $color-danger;
}

.dash__body {
  padding: 20px 20px 44px;
  max-width: 1080px;

  @include tablet {
    padding: 40px 36px 56px;
  }

  @include desktop {
    padding: 48px 52px 64px;
  }

  @include landscape-compact {
    padding: 16px 20px 28px;
  }
}

.dash__head {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;

  @include guardian-rail {
    flex-direction: row;
    align-items: flex-end;
  }
}

.dash__title {
  font-size: 26px;
  font-weight: 700;
  letter-spacing: -0.02em;
  color: #113322;

  @include landscape-compact {
    font-size: 21px;
  }
}

.dash__subtitle {
  margin-top: 6px;
  font-size: 14px;
  color: #5a7064;
  font-variant-numeric: tabular-nums;
}

.dash__expert-btn {
  padding: 9px 14px;
  border-radius: 10px;
  border: 1px solid #c9d9ce;
  background: #fff;
  font-size: 13px;
  font-weight: 600;
  color: #113322;
  white-space: nowrap;
  transition: background 0.15s ease;
  @include focus-ring;

  &:hover {
    background: #f6faf7;
  }
}

.dash__state {
  margin-top: 32px;
  font-size: 14px;
  color: #5a7064;
}

.dash__retry {
  display: block;
  margin-top: 10px;
  font-size: 13px;
  font-weight: 600;
  color: #2f7a52;
  text-decoration: underline;
  @include focus-ring;
}

.dash__content {
  margin-top: 24px;
  display: flex;
  flex-direction: column;
  gap: 20px;

  @include landscape-compact {
    margin-top: 14px;
    gap: 14px;
  }
}

.dash-card {
  background: #fff;
  border: 1px solid #e0ece3;
  border-radius: 16px;
}

.dash__kpis {
  display: grid;
  grid-template-columns: 1fr;

  @include guardian-rail {
    grid-template-columns: repeat(3, 1fr);
  }
}

.dash__kpi {
  padding: 18px 24px;
  display: flex;
  flex-direction: column;
  gap: 4px;

  @include landscape-compact {
    padding: 12px 14px;
  }

  & + & {
    border-top: 1px solid #e0ece3;

    @include guardian-rail {
      border-top: none;
      border-left: 1px solid #e0ece3;
    }
  }
}

.dash__kpi-label {
  font-size: 12px;
  font-weight: 500;
  color: #5a7064;
}

.dash__kpi-value {
  font-size: 24px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  color: #113322;

  @include landscape-compact {
    font-size: 20px;
  }
}

.dash__kpi-sub {
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  color: #788f82;

  &.is-accent {
    color: #2f7a52;
  }
}

.dash__grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 20px;

  @media (min-width: 820px) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  @include landscape-compact {
    gap: 14px;
  }
}

.dash__panel {
  padding: 24px;
  display: flex;
  flex-direction: column;

  @include landscape-compact {
    padding: 16px;
  }
}

.dash__panel-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
}

.dash__panel-title {
  font-size: 16px;
  font-weight: 600;
  color: #113322;
}

.dash__panel-meta {
  font-size: 12px;
  color: #5a7064;
  font-variant-numeric: tabular-nums;
}

.dash__chart-wrap {
  margin-top: 24px;
  flex: 1;
  display: flex;
}

.dash__emotions {
  margin-top: 22px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.dash__emotion-row {
  display: grid;
  grid-template-columns: 48px 1fr 40px;
  align-items: center;
  gap: 12px;
}

.dash__emotion-label {
  font-size: 14px;
  font-weight: 500;
  color: #113322;
}

.dash__bar-track {
  height: 10px;
  border-radius: 999px;
  background: #ebf3ed;
  overflow: hidden;
}

.dash__bar-fill {
  height: 100%;
  border-radius: 999px;
  background: #85b699;

  &.is-strong {
    background: #2f7a52;
  }
}

.dash__emotion-val {
  text-align: right;
  font-size: 12px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  color: #5a7064;
}

.dash__confused {
  margin-top: 22px;
  padding-top: 16px;
  border-top: 1px solid #e0ece3;
  font-size: 12px;
  color: #5a7064;

  strong {
    font-weight: 600;
    color: #113322;
  }
}

.dash__summary {
  justify-content: space-between;
  gap: 24px;
}

.dash__summary-text {
  margin-top: 12px;
  font-size: 14px;
  line-height: 1.7;
  color: #2b4537;
}

.dash__mission {
  padding-top: 18px;
  border-top: 1px solid #e0ece3;
}

.dash__mission-label {
  font-size: 12px;
  font-weight: 500;
  color: #788f82;
}

.dash__mission-row {
  margin-top: 8px;
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.dash__mission-title {
  font-size: 14px;
  font-weight: 600;
  color: #113322;
}

.dash__mission-meta {
  margin-top: 4px;
  font-size: 12px;
  color: #5a7064;
  line-height: 1.5;
}

.dash__text-link {
  flex-shrink: 0;
  font-size: 12px;
  font-weight: 600;
  color: #2f7a52;
  text-decoration: underline;
  text-underline-offset: 4px;
  @include focus-ring;
}

.dash__empty {
  margin-top: 14px;
  font-size: 14px;
  line-height: 1.6;
  color: #5a7064;
}

.dash__list {
  margin-top: 12px;

  li + li {
    border-top: 1px solid #e0ece3;
  }
}

.dash__row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 13px 8px;
  margin: 0 -8px;
  border-radius: 10px;
  cursor: pointer;
  transition: background 0.15s ease;
  @include focus-ring;

  &:hover {
    background: #f7fbf8;
  }
}

.dash__row-body {
  flex: 1;
  min-width: 0;
}

.dash__row-top {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
}

.dash__row-title-wrap {
  display: flex;
  align-items: baseline;
  gap: 8px;
  min-width: 0;
}

.dash__row-title {
  font-size: 14px;
  font-weight: 600;
  color: #113322;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dash__flag {
  flex-shrink: 0;
  font-size: 12px;
  font-weight: 500;
  color: #788f82;

  &.is-danger {
    font-weight: 600;
    color: #9f2d2d;
  }
}

.dash__row-date {
  flex-shrink: 0;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  color: #788f82;
}

.dash__row-bottom {
  margin-top: 4px;
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 4px 12px;
  font-size: 12px;
}

.dash__row-meta {
  color: #5a7064;
  font-variant-numeric: tabular-nums;
}

.dash__record-link {
  flex-shrink: 0;
  font-size: 12px;
  font-weight: 600;
  color: #2f7a52;
  @include focus-ring;

  &:hover {
    text-decoration: underline;
    text-underline-offset: 4px;
  }
}

.dash__chevron {
  flex-shrink: 0;
  color: #788f82;
}
</style>
