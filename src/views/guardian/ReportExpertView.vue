<!--
  전문가 리포트 (상담사 HIL 검토·수정·확정·인쇄 전용 단일 시트).
  - 탭 1: 종합 경과 리포트 (최근 1주 / 최근 4주)
  - 탭 2: 회기별 상세 기록지 (발달재활서비스 제공기록지 · SOAP)
-->
<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ChevronLeft, Printer } from 'lucide-vue-next'

import {
  getReport,
  getReportOverview,
  getReports,
  saveOverallReview,
  saveReportReview,
} from '@/api/report'
import { EMOTION_LABELS, dateTimeLabel } from '@/constants/guardian'
import { ROUTE_NAMES } from '@/constants/routes'
import type {
  OverviewPeriod,
  ReportDetail,
  ReportOverview,
  ReportSummary,
  TurnReviewItem,
} from '@/types/report'

const route = useRoute()
const router = useRouter()

const activeTab = ref<'overall' | 'session'>(
  route.query.tab === 'session' ? 'session' : 'overall',
)
const period = ref<OverviewPeriod>('1W')

const overview = ref<ReportOverview | null>(null)
const reports = ref<ReportSummary[]>([])
const selectedReportId = ref<number | null>(
  route.query.reportId ? Number(route.query.reportId) : null,
)
const sessionDetail = ref<ReportDetail | null>(null)

const loading = ref(true)
const sessionLoading = ref(false)
const saving = ref(false)
const errorMsg = ref('')
const noticeMsg = ref('')

const overallEditing = ref(false)
const sessionEditing = ref(false)

const overallDraft = reactive({
  assessment: '',
  plan: '',
  orgName: '',
  reviewerName: '',
})

const sessionDraft = reactive({
  turns: [] as TurnReviewItem[],
  goalStatus: '부분 달성',
  goalDetail: '',
  clinicalAssessment: '',
  safetyFollowUp: '',
  nextPlan: '',
  missionScripts: [] as string[],
  orgName: '',
  reviewerName: '',
  syncToGuardian: true,
})

const doneReports = computed(() => reports.value.filter((r) => r.status === 'DONE'))

const currentIdx = computed(() =>
  doneReports.value.findIndex((r) => r.reportId === selectedReportId.value),
)

const TURN_ROLE_KO: Record<string, string> = {
  EMOTION: '감정 읽기',
  SITUATION: '상황 이해',
  REACTION: '반응 고르기',
}

const overallDisplay = computed(() => {
  const o = overview.value
  if (!o) {
    return null
  }
  const r = o.review
  return {
    assessment: r?.assessment?.trim() || o.aiDraftAssessment,
    plan: r?.plan?.trim() || o.aiDraftPlan,
    orgName: r?.orgName ?? '한걸음 연계 기관 (기재란)',
    reviewerName: r?.reviewerName ?? '성명 / 자격 기재란',
    status: r?.reviewStatus ?? 'DRAFT',
    reviewedAt: r?.reviewedAt ?? null,
    assessmentEdited: Boolean(r?.assessment?.trim() && r.assessment.trim() !== o.aiDraftAssessment),
    planEdited: Boolean(r?.plan?.trim() && r.plan.trim() !== o.aiDraftPlan),
  }
})

const sessionOrig = computed(() => {
  const d = sessionDetail.value
  if (!d) {
    return null
  }
  return {
    turns: (d.clinicalMetrics?.turns ?? []).map((t) => ({
      turnNo: t.turnNo,
      promptCode: t.promptCode,
      note: t.note,
    })),
    goalStatus: d.clinicalMetrics?.goalStatus ?? '부분 달성',
    goalDetail: d.clinicalMetrics?.goalDetail ?? '',
    clinicalAssessment: d.detail?.counselorClinicalImpression ?? d.summary ?? '',
    safetyFollowUp: d.detail?.safetyObservation ?? '',
    nextPlan: [
      d.detail?.nextSessionPlan?.commLevelGuidance,
      d.detail?.nextSessionPlan?.therapistFocusPoints,
    ]
      .filter(Boolean)
      .join(' '),
    missionScripts: (d.detail?.homeMissions ?? []).map((m) => m.parentScriptExample),
    orgName: '한걸음 연계 기관 (기재란)',
    reviewerName: '성명 / 자격 기재란',
  }
})

const sessionDisplay = computed(() => {
  const orig = sessionOrig.value
  const d = sessionDetail.value
  if (!orig || !d) {
    return null
  }
  const rev = d.counselorReview
  const turns = orig.turns.map((t) => {
    const found = rev?.turns?.find((rt) => rt.turnNo === t.turnNo)
    return {
      turnNo: t.turnNo,
      promptCode: found?.promptCode || t.promptCode,
      note: found?.note ?? t.note,
      edited: Boolean(
        found && (found.promptCode !== t.promptCode || found.note !== t.note),
      ),
    }
  })
  const missionScripts = orig.missionScripts.map((s, idx) => ({
    text: rev?.missionScripts?.[idx] ?? s,
    edited: Boolean(rev?.missionScripts?.[idx] && rev.missionScripts[idx] !== s),
  }))

  return {
    turns,
    goalStatus: rev?.goalStatus ?? orig.goalStatus,
    goalDetail: rev?.goalDetail ?? orig.goalDetail,
    clinicalAssessment: rev?.clinicalAssessment ?? orig.clinicalAssessment,
    safetyFollowUp: rev?.safetyFollowUp ?? orig.safetyFollowUp,
    nextPlan: rev?.nextPlan ?? orig.nextPlan,
    missionScripts,
    orgName: rev?.orgName ?? orig.orgName,
    reviewerName: rev?.reviewerName ?? orig.reviewerName,
    syncToGuardian: rev?.syncToGuardian ?? true,
    status: d.reviewStatus ?? 'DRAFT',
    reviewedAt: d.reviewedAt ?? null,
    assessmentEdited: Boolean(rev?.clinicalAssessment && rev.clinicalAssessment !== orig.clinicalAssessment),
    safetyEdited: Boolean(rev?.safetyFollowUp && rev.safetyFollowUp !== orig.safetyFollowUp),
    planEdited: Boolean(rev?.nextPlan && rev.nextPlan !== orig.nextPlan),
    goalEdited: Boolean(
      (rev?.goalStatus && rev.goalStatus !== orig.goalStatus) ||
        (rev?.goalDetail && rev.goalDetail !== orig.goalDetail),
    ),
  }
})

function syncOverallDraftFromCurrent() {
  const disp = overallDisplay.value
  if (!disp) {
    return
  }
  overallDraft.assessment = disp.assessment
  overallDraft.plan = disp.plan
  overallDraft.orgName = disp.orgName === '한걸음 연계 기관 (기재란)' ? '' : disp.orgName
  overallDraft.reviewerName = disp.reviewerName === '성명 / 자격 기재란' ? '' : disp.reviewerName
}

function syncSessionDraftFromCurrent() {
  const disp = sessionDisplay.value
  if (!disp) {
    return
  }
  sessionDraft.turns = disp.turns.map((t) => ({
    turnNo: t.turnNo,
    promptCode: t.promptCode,
    note: t.note,
  }))
  sessionDraft.goalStatus = disp.goalStatus
  sessionDraft.goalDetail = disp.goalDetail
  sessionDraft.clinicalAssessment = disp.clinicalAssessment
  sessionDraft.safetyFollowUp = disp.safetyFollowUp
  sessionDraft.nextPlan = disp.nextPlan
  sessionDraft.missionScripts = disp.missionScripts.map((m) => m.text)
  sessionDraft.orgName = disp.orgName === '한걸음 연계 기관 (기재란)' ? '' : disp.orgName
  sessionDraft.reviewerName = disp.reviewerName === '성명 / 자격 기재란' ? '' : disp.reviewerName
  sessionDraft.syncToGuardian = disp.syncToGuardian
}

async function loadInitial() {
  loading.value = true
  errorMsg.value = ''
  try {
    const [ov, list] = await Promise.all([getReportOverview(period.value), getReports()])
    overview.value = ov
    reports.value = [...list].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    if (!selectedReportId.value && doneReports.value[0]) {
      selectedReportId.value = doneReports.value[0].reportId
    }
    if (activeTab.value === 'session' && selectedReportId.value) {
      await loadSessionDetail(selectedReportId.value)
    }
  } catch {
    errorMsg.value = '전문가 리포트를 불러오지 못했어요.'
  } finally {
    loading.value = false
  }
}

async function changePeriod(next: OverviewPeriod) {
  if (period.value === next) {
    return
  }
  period.value = next
  overallEditing.value = false
  noticeMsg.value = ''
  try {
    overview.value = await getReportOverview(next)
  } catch {
    errorMsg.value = '기간별 통계를 불러오지 못했어요.'
  }
}

async function loadSessionDetail(id: number) {
  sessionLoading.value = true
  sessionEditing.value = false
  errorMsg.value = ''
  try {
    sessionDetail.value = await getReport(id)
  } catch {
    errorMsg.value = '회기 상세 기록지를 불러오지 못했어요.'
  } finally {
    sessionLoading.value = false
  }
}

async function submitOverall(reviewStatus: 'DRAFT' | 'APPROVED') {
  if (!overview.value) {
    return
  }
  saving.value = true
  errorMsg.value = ''
  noticeMsg.value = ''
  try {
    const disp = overallDisplay.value!
    overview.value = await saveOverallReview({
      period: period.value,
      reviewStatus,
      assessment: overallEditing.value ? overallDraft.assessment : disp.assessment,
      plan: overallEditing.value ? overallDraft.plan : disp.plan,
      orgName: overallEditing.value ? overallDraft.orgName : (overview.value.review?.orgName ?? ''),
      reviewerName: overallEditing.value
        ? overallDraft.reviewerName
        : (overview.value.review?.reviewerName ?? ''),
    })
    overallEditing.value = false
    noticeMsg.value =
      reviewStatus === 'APPROVED' ? '종합 경과 리포트를 검토 완료로 확정했습니다.' : '수정 내용을 저장했습니다.'
  } catch {
    errorMsg.value = '검토 내용을 저장하지 못했어요.'
  } finally {
    saving.value = false
  }
}

async function submitSession(reviewStatus: 'DRAFT' | 'APPROVED') {
  if (!sessionDetail.value || !sessionDisplay.value) {
    return
  }
  saving.value = true
  errorMsg.value = ''
  noticeMsg.value = ''
  try {
    const src = sessionEditing.value ? sessionDraft : sessionDisplay.value
    const saved = await saveReportReview(sessionDetail.value.reportId, {
      reviewStatus,
      orgName: sessionEditing.value ? sessionDraft.orgName : (sessionDetail.value.counselorReview?.orgName ?? ''),
      reviewerName: sessionEditing.value
        ? sessionDraft.reviewerName
        : (sessionDetail.value.counselorReview?.reviewerName ?? ''),
      syncToGuardian: src.syncToGuardian,
      goalStatus: src.goalStatus,
      goalDetail: src.goalDetail,
      clinicalAssessment: src.clinicalAssessment,
      safetyFollowUp: src.safetyFollowUp,
      nextPlan: src.nextPlan,
      turns: sessionEditing.value
        ? sessionDraft.turns
        : sessionDisplay.value.turns.map((t) => ({
            turnNo: t.turnNo,
            promptCode: t.promptCode,
            note: t.note,
          })),
      missionScripts: sessionEditing.value
        ? sessionDraft.missionScripts
        : sessionDisplay.value.missionScripts.map((m) => m.text),
    })
    sessionDetail.value = saved
    const summaryItem = reports.value.find((r) => r.reportId === saved.reportId)
    if (summaryItem) {
      summaryItem.reviewStatus = saved.reviewStatus
    }
    sessionEditing.value = false
    noticeMsg.value =
      reviewStatus === 'APPROVED' ? '회기 기록지를 검토 완료로 확정했습니다.' : '수정 내용을 저장했습니다.'
  } catch {
    errorMsg.value = '회기 기록지를 저장하지 못했어요.'
  } finally {
    saving.value = false
  }
}

function jumpToSession(id: number) {
  selectedReportId.value = id
  activeTab.value = 'session'
}

function moveSession(delta: number) {
  const next = doneReports.value[currentIdx.value + delta]
  if (next) {
    selectedReportId.value = next.reportId
  }
}

function printPage() {
  overallEditing.value = false
  sessionEditing.value = false
  setTimeout(() => window.print(), 80)
}

function formatDate(iso: string | null | undefined) {
  if (!iso) {
    return ''
  }
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) {
    return iso
  }
  return `${d.getMonth() + 1}.${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

function formatDuration(seconds: number | null | undefined) {
  if (!seconds) {
    return '미기록'
  }
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  return m > 0 ? `${m}분 ${s}초` : `${s}초`
}

watch(activeTab, async (tab) => {
  noticeMsg.value = ''
  if (tab === 'session' && selectedReportId.value) {
    await loadSessionDetail(selectedReportId.value)
  }
})

watch(selectedReportId, async (id) => {
  if (activeTab.value === 'session' && id) {
    await loadSessionDetail(id)
  }
})

onMounted(loadInitial)
</script>

<template>
  <div class="expert">
    <main class="expert__wrap">
      <!-- 상단 유틸리티 바 -->
      <div class="expert__topbar no-print">
        <button
          type="button"
          class="expert__back"
          @click="router.push({ name: ROUTE_NAMES.GUARDIAN_REPORTS })"
        >
          <ChevronLeft :size="18" :stroke-width="1.8" aria-hidden="true" />
          성장 리포트
        </button>

        <button type="button" class="expert__print-btn" @click="printPage">
          <Printer :size="15" :stroke-width="1.7" aria-hidden="true" />
          인쇄 · PDF
        </button>
      </div>

      <p v-if="loading" class="expert__state" role="status">리포트를 불러오고 있어요…</p>
      <p v-else-if="errorMsg && !overview" class="expert__state is-danger" role="alert">
        {{ errorMsg }}
      </p>

      <article v-else class="expert__sheet">
        <!-- 시트 상단 밑줄 탭 -->
        <div class="expert__tabs no-print">
          <button
            type="button"
            class="expert__tab"
            :class="{ 'is-active': activeTab === 'overall' }"
            @click="activeTab = 'overall'"
          >
            종합 경과 리포트
          </button>
          <button
            type="button"
            class="expert__tab"
            :class="{ 'is-active': activeTab === 'session' }"
            @click="activeTab = 'session'"
          >
            회기별 상세 기록지
          </button>
        </div>

        <!-- HIL 상태 및 액션 바 (종합) -->
        <div
          v-if="activeTab === 'overall' && overallDisplay"
          class="hil-bar no-print"
          :class="{ 'is-editing': overallEditing }"
        >
          <div class="hil-bar__status">
            <strong :class="{ 'is-accent': overallEditing || overallDisplay.status === 'APPROVED' }">
              {{
                overallEditing
                  ? '상담사 수정 중'
                  : overallDisplay.status === 'APPROVED'
                    ? '상담사 검토 완료'
                    : 'AI 초안 · 검토 전'
              }}
            </strong>
            <span>
              {{
                overallEditing
                  ? '측정 수치는 고정되며 소견·계획·서명란만 수정됩니다.'
                  : overallDisplay.status === 'APPROVED'
                    ? `${overallDisplay.reviewerName} · ${formatDate(overallDisplay.reviewedAt)}`
                    : '내용을 검토하고 필요 시 수정한 뒤 확정할 수 있습니다.'
              }}
            </span>
          </div>

          <div class="hil-bar__actions">
            <template v-if="overallEditing">
              <button
                type="button"
                class="hil-btn"
                :disabled="saving"
                @click="overallEditing = false"
              >
                취소
              </button>
              <button
                type="button"
                class="hil-btn is-primary"
                :disabled="saving"
                @click="submitOverall(overallDisplay.status)"
              >
                수정 저장
              </button>
            </template>
            <template v-else-if="overallDisplay.status === 'APPROVED'">
              <button
                type="button"
                class="hil-btn"
                @click="syncOverallDraftFromCurrent(); overallEditing = true"
              >
                다시 수정
              </button>
            </template>
            <template v-else>
              <button
                type="button"
                class="hil-btn"
                @click="syncOverallDraftFromCurrent(); overallEditing = true"
              >
                내용 수정
              </button>
              <button
                type="button"
                class="hil-btn is-primary"
                :disabled="saving"
                @click="submitOverall('APPROVED')"
              >
                검토 완료 확정
              </button>
            </template>
          </div>
        </div>

        <!-- HIL 상태 및 액션 바 (회기별) -->
        <div
          v-if="activeTab === 'session' && sessionDisplay"
          class="hil-bar no-print"
          :class="{ 'is-editing': sessionEditing }"
        >
          <div class="hil-bar__status">
            <strong :class="{ 'is-accent': sessionEditing || sessionDisplay.status === 'APPROVED' }">
              {{
                sessionEditing
                  ? '상담사 수정 중'
                  : sessionDisplay.status === 'APPROVED'
                    ? '상담사 검토 완료'
                    : 'AI 초안 · 검토 전'
              }}
            </strong>
            <span>
              {{
                sessionEditing
                  ? '측정 수치는 고정되며 소견·계획·촉구 수준·서명란만 수정됩니다.'
                  : sessionDisplay.status === 'APPROVED'
                    ? `${sessionDisplay.reviewerName} · ${formatDate(sessionDisplay.reviewedAt)}`
                    : '내용을 검토하고 필요 시 수정한 뒤 확정할 수 있습니다.'
              }}
            </span>
          </div>

          <div class="hil-bar__actions">
            <template v-if="sessionEditing">
              <button
                type="button"
                class="hil-btn"
                :disabled="saving"
                @click="sessionEditing = false"
              >
                취소
              </button>
              <button
                type="button"
                class="hil-btn is-primary"
                :disabled="saving"
                @click="submitSession(sessionDisplay.status)"
              >
                수정 저장
              </button>
            </template>
            <template v-else-if="sessionDisplay.status === 'APPROVED'">
              <button
                type="button"
                class="hil-btn"
                @click="syncSessionDraftFromCurrent(); sessionEditing = true"
              >
                다시 수정
              </button>
            </template>
            <template v-else>
              <button
                type="button"
                class="hil-btn"
                @click="syncSessionDraftFromCurrent(); sessionEditing = true"
              >
                내용 수정
              </button>
              <button
                type="button"
                class="hil-btn is-primary"
                :disabled="saving"
                @click="submitSession('APPROVED')"
              >
                검토 완료 확정
              </button>
            </template>
          </div>
        </div>

        <p v-if="noticeMsg" class="expert__notice no-print">{{ noticeMsg }}</p>
        <p v-if="errorMsg" class="expert__notice is-danger no-print">{{ errorMsg }}</p>

        <!-- TAB A: 종합 경과 리포트 -->
        <div v-if="activeTab === 'overall' && overview && overallDisplay" class="expert__body">
          <div class="expert__controls no-print">
            <div class="seg-group">
              <button
                type="button"
                :class="{ 'is-active': period === '1W' }"
                @click="changePeriod('1W')"
              >
                최근 1주
              </button>
              <button
                type="button"
                :class="{ 'is-active': period === '4W' }"
                @click="changePeriod('4W')"
              >
                최근 4주
              </button>
            </div>
            <span class="expert__hint">회기별 상세 내용은 아래 표의 ‘상세 보기’에서 열립니다.</span>
          </div>

          <header class="doc-head">
            <div>
              <h1>종합 경과 리포트</h1>
              <p>
                <template v-if="overview.child">
                  {{ overview.child.nickname }} (만 {{ overview.child.age }}세 · 표현
                  {{ overview.child.commLevel }}단계) ·
                </template>
                언어·사회성 화용 의사소통 누적 추이
              </p>
            </div>
            <div class="doc-head__meta">
              <p>대상기간: {{ overview.fromDate }} ~ {{ overview.toDate }}</p>
              <p>누적 회기: {{ overview.sessionCount }}회</p>
            </div>
          </header>

          <div class="doc-kpis">
            <div class="doc-kpi">
              <span>누적 회기</span>
              <strong>{{ overview.sessionCount }}회</strong>
            </div>
            <div class="doc-kpi">
              <span>평균 대화 정반응</span>
              <strong>
                {{
                  overview.avgFirstTryAccuracy !== null
                    ? `${overview.avgFirstTryAccuracy.toFixed(1)}%`
                    : '—'
                }}
              </strong>
            </div>
            <div class="doc-kpi">
              <span>평균 눈맞춤</span>
              <strong>
                {{
                  overview.avgEyeContactRatio !== null
                    ? `${overview.avgEyeContactRatio.toFixed(1)}%`
                    : '—'
                }}
              </strong>
            </div>
            <div class="doc-kpi">
              <span>평균 발화길이</span>
              <strong>
                {{
                  overview.avgSpeechWordCount !== null
                    ? `${overview.avgSpeechWordCount.toFixed(1)}어절`
                    : '—'
                }}
              </strong>
            </div>
          </div>

          <section class="doc-sec">
            <h2>1. 감정별 누적 수행 현황</h2>
            <div class="table-wrap">
              <table class="clinical-table">
                <thead>
                  <tr>
                    <th>감정</th>
                    <th>시도 수</th>
                    <th>정반응률</th>
                    <th>평균 눈맞춤</th>
                    <th>주요 혼동 감정</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="row in overview.emotionStats" :key="row.emotion">
                    <td>{{ EMOTION_LABELS[row.emotion] ?? row.emotion }}</td>
                    <td class="num">{{ row.attempts }}회</td>
                    <td class="num">{{ row.successRate !== null ? `${row.successRate}%` : '—' }}</td>
                    <td class="num">
                      {{ row.avgEyeContactRatio !== null ? `${row.avgEyeContactRatio}%` : '—' }}
                    </td>
                    <td>{{ row.confusedWith ? (EMOTION_LABELS[row.confusedWith] ?? row.confusedWith) : '특이 없음' }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          <section class="doc-sec">
            <h2>2. 최근 회기별 수행 요약</h2>
            <div class="table-wrap">
              <table class="clinical-table">
                <thead>
                  <tr>
                    <th>일시</th>
                    <th>회기 주제</th>
                    <th>목표</th>
                    <th>정반응</th>
                    <th>눈맞춤</th>
                    <th>상태</th>
                    <th class="no-print">상세</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="item in overview.recentSessions" :key="item.reportId">
                    <td class="num nowrap">{{ item.createdAt.slice(5, 10).replace('-', '.') }}</td>
                    <td>{{ item.topicTitle }}</td>
                    <td class="nowrap">
                      {{ item.npcEmotion ? (EMOTION_LABELS[item.npcEmotion] ?? item.npcEmotion) : '—' }}
                      · {{ item.targetSkill ?? '—' }}
                    </td>
                    <td class="num nowrap">
                      {{ item.firstTryAccuracy !== null && item.firstTryAccuracy !== undefined ? `${Math.round(item.firstTryAccuracy)}%` : '—' }}
                    </td>
                    <td class="num nowrap">
                      {{ item.avgEyeContactRatio !== null && item.avgEyeContactRatio !== undefined ? `${Math.round(item.avgEyeContactRatio)}%` : '—' }}
                    </td>
                    <td class="nowrap">
                      <span v-if="item.hasAlert" class="txt-danger">확인 필요</span>
                      <span v-else-if="item.reviewStatus === 'APPROVED'" class="txt-accent">검토 완료</span>
                      <span v-else class="txt-muted">검토 전</span>
                    </td>
                    <td class="no-print nowrap">
                      <button
                        v-if="item.status === 'DONE'"
                        type="button"
                        class="tbl-link"
                        @click="jumpToSession(item.reportId)"
                      >
                        상세 보기
                      </button>
                      <span v-else class="txt-muted">—</span>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          <section class="doc-sec">
            <h2>3. 안전 관찰 누적 이력</h2>
            <div
              class="safety-block"
              :class="{ 'is-alert': overview.safetyAlerts.length > 0 }"
            >
              <p v-if="overview.safetyAlerts.length === 0">
                해당 기간 내 자해·폭력·심한 불안 등 안전 관찰 특이사항이 없습니다.
              </p>
              <ul v-else>
                <li v-for="a in overview.safetyAlerts" :key="a.alertId">
                  {{ a.createdAt.slice(0, 10).replaceAll('-', '.') }} ({{ a.placeName ?? '—' }} ·
                  {{ a.category }}) — {{ a.topicTitle }}
                </li>
              </ul>
            </div>
          </section>

          <section class="doc-sec doc-sec--rule">
            <div class="doc-sec__head">
              <h2>4. 종합 임상 소견 (A)</h2>
              <button
                v-if="overallEditing && overallDraft.assessment !== overview.aiDraftAssessment"
                type="button"
                class="restore-btn no-print"
                @click="overallDraft.assessment = overview.aiDraftAssessment"
              >
                초안 복원
              </button>
              <span v-else-if="!overallEditing && overallDisplay.assessmentEdited" class="edited-tag no-print">
                상담사 수정
              </span>
            </div>
            <textarea
              v-if="overallEditing"
              v-model="overallDraft.assessment"
              class="hil-textarea"
              rows="4"
            />
            <p v-else class="doc-prose">{{ overallDisplay.assessment }}</p>
          </section>

          <section class="doc-sec doc-sec--rule">
            <div class="doc-sec__head">
              <h2>5. 향후 중재 목표 및 권고 (P)</h2>
              <button
                v-if="overallEditing && overallDraft.plan !== overview.aiDraftPlan"
                type="button"
                class="restore-btn no-print"
                @click="overallDraft.plan = overview.aiDraftPlan"
              >
                초안 복원
              </button>
              <span v-else-if="!overallEditing && overallDisplay.planEdited" class="edited-tag no-print">
                상담사 수정
              </span>
            </div>
            <textarea
              v-if="overallEditing"
              v-model="overallDraft.plan"
              class="hil-textarea"
              rows="3"
            />
            <p v-else class="doc-prose">{{ overallDisplay.plan }}</p>
          </section>

          <section class="doc-sign">
            <table class="clinical-table">
              <tbody>
                <tr>
                  <th class="w-sign">기관명</th>
                  <td>
                    <input
                      v-if="overallEditing"
                      v-model="overallDraft.orgName"
                      type="text"
                      class="hil-input"
                      placeholder="기관명 입력"
                    />
                    <span v-else>{{ overallDisplay.orgName }}</span>
                  </td>
                  <th class="w-sign">담당 상담사</th>
                  <td>
                    <input
                      v-if="overallEditing"
                      v-model="overallDraft.reviewerName"
                      type="text"
                      class="hil-input"
                      placeholder="성명 / 자격 입력"
                    />
                    <span v-else>{{ overallDisplay.reviewerName }}</span>
                  </td>
                  <th class="w-sign">보호자 확인</th>
                  <td class="txt-muted">성명 / 서명</td>
                </tr>
              </tbody>
            </table>
            <p class="doc-disclaimer">
              ※ 본 문서는 AI 분석 보조 기록지이며 전문의·임상가의 진단을 대체하지 않습니다.
            </p>
          </section>
        </div>

        <!-- TAB B: 회기별 상세 기록지 -->
        <div v-else-if="activeTab === 'session'" class="expert__body">
          <div class="expert__controls no-print">
            <label class="session-picker">
              <span>회기 선택</span>
              <select v-model.number="selectedReportId" class="hil-select">
                <option v-for="r in doneReports" :key="r.reportId" :value="r.reportId">
                  {{ r.createdAt.slice(5, 10).replace('-', '.') }} · {{ r.topicTitle }}
                  ({{ r.placeName ?? '—' }} · {{ r.npcEmotion ? (EMOTION_LABELS[r.npcEmotion] ?? r.npcEmotion) : '—' }})
                  {{ r.hasAlert ? '— 확인 필요' : r.reviewStatus === 'APPROVED' ? '— 검토 완료' : '' }}
                </option>
              </select>
            </label>
            <div class="session-nav">
              <button
                type="button"
                class="hil-btn"
                :disabled="currentIdx <= 0"
                @click="moveSession(-1)"
              >
                이전
              </button>
              <button
                type="button"
                class="hil-btn"
                :disabled="currentIdx < 0 || currentIdx >= doneReports.length - 1"
                @click="moveSession(1)"
              >
                다음
              </button>
            </div>
          </div>

          <p v-if="doneReports.length === 0" class="expert__state">
            완료된 회기 리포트가 아직 없습니다.
          </p>
          <p v-else-if="sessionLoading" class="expert__state">회기 기록지를 불러오고 있어요…</p>

          <template v-else-if="sessionDetail && sessionDisplay && sessionOrig">
            <header class="doc-head">
              <div>
                <h1>발달재활서비스 제공기록지</h1>
                <p>사회성 화용 의사소통 훈련 · 회기별 상세 기록 (SOAP)</p>
              </div>
              <div class="doc-head__meta">
                <p>문서번호: OS-{{ sessionDetail.reportId }}</p>
                <p>제공일시: {{ dateTimeLabel(sessionDetail.startedAt) }}</p>
              </div>
            </header>

            <div class="table-wrap">
              <table class="clinical-table">
                <tbody>
                  <tr>
                    <th class="w-lbl">회기 주제</th>
                    <td>{{ sessionDetail.topicTitle }}</td>
                    <th class="w-lbl">장소 · 친구</th>
                    <td>{{ sessionDetail.placeName ?? '—' }} ({{ sessionDetail.npcName ?? '—' }})</td>
                  </tr>
                  <tr>
                    <th>목표 기술 · 감정</th>
                    <td>
                      {{ sessionDetail.targetSkill ?? '—' }} ·
                      {{
                        sessionDetail.npcEmotion
                          ? (EMOTION_LABELS[sessionDetail.npcEmotion] ?? sessionDetail.npcEmotion)
                          : '—'
                      }}
                    </td>
                    <th>소요 시간</th>
                    <td class="num">{{ formatDuration(sessionDetail.durationSeconds) }}</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <section class="doc-sec">
              <h2>1. 회기 목표 및 수행 결과 (O)</h2>

              <p class="doc-sub">가. 수용·사회인지 (짧은 대화 1~3턴)</p>
              <div class="table-wrap">
                <table class="clinical-table">
                  <thead>
                    <tr>
                      <th>영역</th>
                      <th>1차 정반응</th>
                      <th>시도 수</th>
                      <th>촉구 수준</th>
                      <th>반응 잠복기</th>
                      <th>비고</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="(turn, tIdx) in (sessionDetail.clinicalMetrics?.turns ?? [])" :key="turn.turnNo">
                      <td class="nowrap">
                        {{ TURN_ROLE_KO[turn.turnRole] ?? turn.turnRole }} ({{ turn.turnNo }}턴)
                      </td>
                      <td>{{ turn.firstTryCorrect ? '예' : '아니오' }}</td>
                      <td class="num">{{ turn.totalAttempts }}회</td>
                      <td>
                        <select
                          v-if="sessionEditing && sessionDraft.turns[tIdx]"
                          v-model="sessionDraft.turns[tIdx]!.promptCode"
                          class="hil-select w-prompt"
                        >
                          <option v-for="code in ['I', 'V', 'Vis', 'M']" :key="code" :value="code">
                            {{ code }}
                          </option>
                        </select>
                        <strong v-else>{{ sessionDisplay.turns[tIdx]?.promptCode ?? turn.promptCode }}</strong>
                      </td>
                      <td class="num nowrap">
                        {{ turn.avgResponseLatencyMs !== null ? `${(turn.avgResponseLatencyMs / 1000).toFixed(1)}초` : '—' }}
                      </td>
                      <td>
                        <input
                          v-if="sessionEditing && sessionDraft.turns[tIdx]"
                          v-model="sessionDraft.turns[tIdx]!.note"
                          type="text"
                          class="hil-input"
                        />
                        <span v-else>{{ sessionDisplay.turns[tIdx]?.note ?? turn.note }}</span>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <p class="doc-caption">촉구 수준: I 독립 수행 / V 언어적 촉구 / Vis 시각적 단서 / M 모델링</p>

              <p class="doc-sub" style="margin-top: 14px">나. 표현·화용·비언어 (영상편지 시도별 · 고정 원문)</p>
              <div class="table-wrap">
                <table class="clinical-table">
                  <thead>
                    <tr>
                      <th>차수</th>
                      <th>목표 → 인식 표정</th>
                      <th>신뢰도</th>
                      <th>눈맞춤</th>
                      <th>MLU-w</th>
                      <th>실제 자발화 원문</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-if="(sessionDetail.clinicalMetrics?.videoAttempts ?? []).length === 0">
                      <td colspan="6" class="txt-muted">영상편지 시도 기록이 없습니다.</td>
                    </tr>
                    <tr v-for="a in (sessionDetail.clinicalMetrics?.videoAttempts ?? [])" :key="a.attemptNo">
                      <td class="nowrap">{{ a.attemptNo }}차</td>
                      <td class="nowrap">
                        {{ a.targetEmotion ? (EMOTION_LABELS[a.targetEmotion] ?? a.targetEmotion) : '—' }} →
                        {{ a.detectedEmotion ? (EMOTION_LABELS[a.detectedEmotion] ?? a.detectedEmotion) : '미인식' }}
                      </td>
                      <td class="num">{{ a.confidence !== null ? a.confidence.toFixed(2) : '—' }}</td>
                      <td class="num">{{ a.eyeContactRatio !== null ? `${Math.round(a.eyeContactRatio)}%` : '—' }}</td>
                      <td class="num nowrap">{{ a.speechWordCount ? `${a.speechWordCount}어절` : '—' }}</td>
                      <td>{{ a.speechText || '(발화 미기록)' }}</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <div class="goal-bar">
                <template v-if="sessionEditing">
                  <select v-model="sessionDraft.goalStatus" class="hil-select w-goal">
                    <option value="달성">달성</option>
                    <option value="부분 달성">부분 달성</option>
                    <option value="미달성">미달성</option>
                  </select>
                  <input v-model="sessionDraft.goalDetail" type="text" class="hil-input" />
                </template>
                <template v-else>
                  <span>
                    <strong>목표 달성 판정:</strong> {{ sessionDisplay.goalStatus }}
                    <template v-if="sessionDisplay.goalDetail">({{ sessionDisplay.goalDetail }})</template>
                    <span v-if="sessionDisplay.goalEdited" class="edited-tag no-print"> 상담사 수정</span>
                  </span>
                  <span>
                    <strong>관찰 기능:</strong>
                    {{
                      (sessionDetail.clinicalMetrics?.observedCommFunctions ?? []).join(', ') || '—'
                    }}
                  </span>
                </template>
              </div>
            </section>

            <section class="doc-sec doc-sec--rule">
              <div class="doc-sec__head">
                <h2>2. 임상 소견 및 안전 관찰 (A)</h2>
                <button
                  v-if="sessionEditing && sessionDraft.clinicalAssessment !== sessionOrig.clinicalAssessment"
                  type="button"
                  class="restore-btn no-print"
                  @click="sessionDraft.clinicalAssessment = sessionOrig.clinicalAssessment"
                >
                  초안 복원
                </button>
                <span v-else-if="!sessionEditing && sessionDisplay.assessmentEdited" class="edited-tag no-print">
                  상담사 수정
                </span>
              </div>
              <textarea
                v-if="sessionEditing"
                v-model="sessionDraft.clinicalAssessment"
                class="hil-textarea"
                rows="4"
              />
              <p v-else class="doc-prose">{{ sessionDisplay.clinicalAssessment }}</p>

              <p class="doc-sub" style="margin-top: 8px">
                혼동 감정 쌍:
                <strong>
                  {{ (sessionDetail.clinicalMetrics?.confusedEmotions ?? []).join(', ') || '특이 없음' }}
                </strong>
              </p>

              <div
                class="safety-block"
                :class="{ 'is-alert': (sessionDetail.clinicalMetrics?.alerts?.length ?? 0) > 0 }"
              >
                <p class="safety-block__title">안전 관찰 · 상담사 후속 조치 메모</p>
                <input
                  v-if="sessionEditing"
                  v-model="sessionDraft.safetyFollowUp"
                  type="text"
                  class="hil-input"
                />
                <p v-else>{{ sessionDisplay.safetyFollowUp || '특이사항 없음' }}</p>
              </div>
            </section>

            <section class="doc-sec doc-sec--rule">
              <div class="doc-sec__head">
                <h2>3. 차기 중재 및 가정 연계 계획 (P)</h2>
                <button
                  v-if="sessionEditing && sessionDraft.nextPlan !== sessionOrig.nextPlan"
                  type="button"
                  class="restore-btn no-print"
                  @click="sessionDraft.nextPlan = sessionOrig.nextPlan"
                >
                  초안 복원
                </button>
                <span v-else-if="!sessionEditing && sessionDisplay.planEdited" class="edited-tag no-print">
                  상담사 수정
                </span>
              </div>
              <textarea
                v-if="sessionEditing"
                v-model="sessionDraft.nextPlan"
                class="hil-textarea"
                rows="3"
              />
              <p v-else class="doc-prose">{{ sessionDisplay.nextPlan }}</p>

              <div class="table-wrap">
                <table class="clinical-table">
                  <thead>
                    <tr>
                      <th>가정 연계 활동</th>
                      <th>목표</th>
                      <th>권장 시간</th>
                      <th>촉진 문장 요약</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="(m, mIdx) in (sessionDetail.detail?.homeMissions ?? [])" :key="m.title">
                      <td>{{ m.title }}</td>
                      <td>{{ m.targetSkill }}</td>
                      <td class="num nowrap">{{ m.durationMinutes }}분</td>
                      <td>
                        <input
                          v-if="sessionEditing"
                          v-model="sessionDraft.missionScripts[mIdx]"
                          type="text"
                          class="hil-input"
                        />
                        <span v-else>
                          {{ sessionDisplay.missionScripts[mIdx]?.text }}
                          <span
                            v-if="sessionDisplay.missionScripts[mIdx]?.edited"
                            class="edited-tag no-print"
                          >
                            (수정)
                          </span>
                        </span>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <label v-if="sessionEditing" class="sync-check no-print">
                <input v-model="sessionDraft.syncToGuardian" type="checkbox" />
                <span>검토 확정 시 보호자 회기 요약에 수정한 권고·가정 활동 문장 반영</span>
              </label>
              <p
                v-else-if="sessionDisplay.status === 'APPROVED' && sessionDisplay.syncToGuardian"
                class="doc-caption is-accent no-print"
              >
                보호자 회기 요약에 검토 완료 상태와 수정된 권고·가정 활동이 반영되어 있습니다.
              </p>
            </section>

            <section class="doc-sign">
              <table class="clinical-table">
                <tbody>
                  <tr>
                    <th class="w-sign">기관명</th>
                    <td>
                      <input
                        v-if="sessionEditing"
                        v-model="sessionDraft.orgName"
                        type="text"
                        class="hil-input"
                        placeholder="기관명 입력"
                      />
                      <span v-else>{{ sessionDisplay.orgName }}</span>
                    </td>
                    <th class="w-sign">담당 제공인력</th>
                    <td>
                      <input
                        v-if="sessionEditing"
                        v-model="sessionDraft.reviewerName"
                        type="text"
                        class="hil-input"
                        placeholder="성명 / 자격 입력"
                      />
                      <span v-else>{{ sessionDisplay.reviewerName }}</span>
                    </td>
                    <th class="w-sign">보호자 확인</th>
                    <td class="txt-muted">성명 / 서명</td>
                  </tr>
                </tbody>
              </table>
              <p class="doc-disclaimer">
                ※ 본 문서는 AI 분석 보조 기록지이며 전문의·임상가의 진단을 대체하지 않습니다.
              </p>
            </section>

            <div class="expert__footer no-print">
              <button
                type="button"
                class="tbl-link"
                @click="
                  router.push({
                    name: ROUTE_NAMES.GUARDIAN_REPORT_DETAIL,
                    params: { id: sessionDetail.reportId },
                  })
                "
              >
                ← 이 회기의 보호자 요약 보기
              </button>
            </div>
          </template>
        </div>
      </article>
    </main>
  </div>
</template>

<style scoped lang="scss">
@use '@/assets/styles/variables' as *;
@use '@/assets/styles/mixins' as *;

.expert__wrap {
  max-width: 820px;
  padding: 20px 20px 48px;

  @include tablet {
    padding: 36px 36px 60px;
  }

  @include desktop {
    padding: 44px 52px 68px;
  }

  @include landscape-compact {
    max-width: 960px;
    padding: 16px 20px 28px;
  }
}

.expert__topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 18px;

  @include landscape-compact {
    margin-bottom: 12px;
  }
}

.expert__back {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 14px;
  font-weight: 500;
  color: #113322;
  @include focus-ring;
}

.expert__print-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 12px;
  border-radius: 8px;
  border: 1px solid #c9d9ce;
  background: #fff;
  font-size: 12px;
  font-weight: 600;
  color: #113322;
  @include focus-ring;

  &:hover {
    background: #f6faf7;
  }
}

.expert__state {
  margin-top: 24px;
  font-size: 14px;
  color: #5a7064;

  &.is-danger {
    color: #9f2d2d;
  }
}

.expert__sheet {
  background: #fff;
  border: 1px solid #d9e6dc;
  border-radius: 16px;
  overflow: hidden;
}

.expert__tabs {
  display: flex;
  gap: 24px;
  padding: 0 24px;
  border-bottom: 1px solid #e0ece3;
  overflow-x: auto;
  white-space: nowrap;

  @include tablet {
    padding: 0 32px;
  }

  @include landscape-compact {
    padding: 0 18px;
  }
}

.expert__tab {
  padding: 14px 0;
  border-bottom: 2px solid transparent;
  font-size: 14px;
  font-weight: 500;
  color: #5a7064;
  @include focus-ring;

  &.is-active {
    border-bottom-color: #2f7a52;
    font-weight: 600;
    color: #113322;
  }
}

.hil-bar {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px 24px;
  border-bottom: 1px solid #e0ece3;
  background: #f6faf7;

  @include guardian-rail {
    flex-direction: row;
    align-items: center;
    justify-content: space-between;
    padding: 12px 32px;
  }

  @include landscape-compact {
    padding: 10px 18px;
  }

  &.is-editing {
    background: #eaf4ed;
  }
}

.hil-bar__status {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 6px 10px;
  font-size: 12px;
  color: #5a7064;

  strong {
    color: #113322;
    font-weight: 600;

    &.is-accent {
      color: #2f7a52;
    }
  }
}

.hil-bar__actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.hil-btn {
  padding: 7px 12px;
  border-radius: 8px;
  border: 1px solid #c9d9ce;
  background: #fff;
  font-size: 12px;
  font-weight: 600;
  color: #113322;
  @include focus-ring;

  &:disabled {
    opacity: 0.45;
    cursor: default;
  }

  &.is-primary {
    border-color: #2f7a52;
    background: #2f7a52;
    color: #fff;
  }
}

.expert__notice {
  padding: 10px 24px;
  font-size: 12px;
  font-weight: 500;
  color: #2f7a52;
  border-bottom: 1px solid #e0ece3;

  @include tablet {
    padding: 10px 32px;
  }

  &.is-danger {
    color: #9f2d2d;
    background: #fcf4f4;
  }
}

.expert__body {
  padding: 24px;
  display: flex;
  flex-direction: column;
  gap: 22px;

  @include tablet {
    padding: 30px 32px;
  }
}

.expert__controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.seg-group {
  display: inline-flex;
  border: 1px solid #c9d9ce;
  border-radius: 8px;
  overflow: hidden;

  button {
    padding: 6px 12px;
    font-size: 12px;
    font-weight: 600;
    color: #5a7064;
    background: #fff;

    & + button {
      border-left: 1px solid #c9d9ce;
    }

    &.is-active {
      background: #2f7a52;
      color: #fff;
    }
  }
}

.expert__hint {
  font-size: 12px;
  color: #788f82;
}

.session-picker {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 1;
  min-width: 0;
  font-size: 12px;
  color: #5a7064;

  span {
    flex-shrink: 0;
    font-weight: 600;
    color: #113322;
  }

  select {
    flex: 1;
    min-width: 0;
  }
}

.session-nav {
  display: flex;
  gap: 6px;
}

.doc-head {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-bottom: 16px;
  border-bottom: 2px solid #113322;

  @include guardian-rail {
    flex-direction: row;
    align-items: flex-end;
    justify-content: space-between;
  }

  h1 {
    font-size: 20px;
    font-weight: 700;
    color: #113322;
  }

  p {
    margin-top: 4px;
    font-size: 12px;
    color: #5a7064;
  }
}

.doc-head__meta {
  font-variant-numeric: tabular-nums;

  @include guardian-rail {
    text-align: right;
  }
}

.doc-kpis {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  border: 1px solid #e0ece3;
  border-radius: 12px;
  background: #f6faf7;

  @include guardian-rail {
    grid-template-columns: repeat(4, 1fr);
  }
}

.doc-kpi {
  padding: 14px 16px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  border-bottom: 1px solid #e0ece3;

  @include guardian-rail {
    border-bottom: none;
  }

  &:nth-child(even) {
    border-left: 1px solid #e0ece3;
  }

  @include guardian-rail {
    & + & {
      border-left: 1px solid #e0ece3;
    }
  }

  span {
    font-size: 12px;
    color: #5a7064;
  }

  strong {
    font-size: 18px;
    font-weight: 700;
    color: #113322;
    font-variant-numeric: tabular-nums;
  }
}

.doc-sec {
  display: flex;
  flex-direction: column;
  gap: 10px;

  &--rule {
    padding-top: 14px;
    border-top: 1px solid #e0ece3;
  }

  h2 {
    font-size: 14px;
    font-weight: 700;
    color: #113322;
  }
}

.doc-sec__head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
}

.doc-sub {
  font-size: 12px;
  font-weight: 600;
  color: #5a7064;
}

.doc-caption {
  font-size: 12px;
  color: #788f82;

  &.is-accent {
    color: #2f7a52;
  }
}

.doc-prose {
  font-size: 13px;
  line-height: 1.7;
  color: #1f392c;
  white-space: pre-line;
}

.table-wrap {
  overflow-x: auto;
}

.clinical-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12px;
  line-height: 1.5;

  th,
  td {
    border: 1px solid #c9d9ce;
    padding: 8px 10px;
    text-align: left;
    vertical-align: top;
  }

  th {
    background: #f6faf7;
    color: #5a7064;
    font-weight: 600;
    white-space: nowrap;
  }
}

.w-lbl {
  width: 112px;
}

.w-sign {
  width: 96px;
  text-align: center !important;
}

.w-prompt {
  width: 72px;
}

.w-goal {
  width: 130px;
}

.num {
  font-variant-numeric: tabular-nums;
}

.nowrap {
  white-space: nowrap;
}

.txt-danger {
  color: #9f2d2d;
  font-weight: 600;
}

.txt-accent {
  color: #2f7a52;
  font-weight: 500;
}

.txt-muted {
  color: #788f82;
}

.tbl-link {
  font-size: 12px;
  font-weight: 600;
  color: #2f7a52;

  &:hover {
    text-decoration: underline;
    text-underline-offset: 4px;
  }
}

.goal-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 20px;
  padding: 10px 12px;
  border-radius: 8px;
  border: 1px solid #c9d9ce;
  background: #f6faf7;
  font-size: 12px;
  color: #113322;

  strong {
    color: #5a7064;
  }
}

.safety-block {
  padding: 12px;
  border-radius: 8px;
  border: 1px solid #c9d9ce;
  background: #f6faf7;
  font-size: 12px;
  line-height: 1.6;
  color: #2a4336;
  display: flex;
  flex-direction: column;
  gap: 6px;

  &.is-alert {
    border-color: #e6c6c6;
    background: #fcf4f4;
    color: #5b1d1d;
  }

  ul {
    margin: 0;
    padding-left: 18px;
    list-style: disc;
  }
}

.safety-block__title {
  font-weight: 600;
}

.hil-input,
.hil-textarea,
.hil-select {
  width: 100%;
  border: 1px solid #c9d9ce;
  border-radius: 6px;
  background: #fff;
  color: #113322;
  font: inherit;
  font-size: 12px;
  line-height: 1.55;
  padding: 6px 8px;

  &:focus {
    outline: none;
    border-color: #2f7a52;
  }
}

.hil-textarea {
  resize: vertical;
}

.restore-btn {
  font-size: 12px;
  font-weight: 500;
  color: #5a7064;
  text-decoration: underline;
  text-underline-offset: 4px;
}

.edited-tag {
  font-size: 12px;
  font-weight: 500;
  color: #2f7a52;
}

.sync-check {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  color: #113322;
  cursor: pointer;

  input {
    accent-color: #2f7a52;
  }
}

.doc-sign {
  padding-top: 8px;
}

.doc-disclaimer {
  margin-top: 12px;
  font-size: 12px;
  color: #788f82;
}

.expert__footer {
  padding-top: 16px;
  border-top: 1px solid #e0ece3;
}

@media print {
  .no-print {
    display: none !important;
  }

  .expert__wrap {
    max-width: 100% !important;
    padding: 0 !important;
  }

  .expert__sheet {
    border: none !important;
    border-radius: 0 !important;
  }

  .expert__body {
    padding: 0 !important;
    gap: 16px !important;
  }

  .clinical-table th,
  .clinical-table td {
    padding: 6px 8px !important;
  }
}
</style>
