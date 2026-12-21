<!--
  SCR-GRD-002 보호자 회기 요약 (단일 문서 시트).
  - 상담사가 회기 기록지를 검토·확정하고 보호자 반영을 켜두면 검토 완료 표기와 수정 문장이 반영된다.
  - 상단·하단에서 해당 회기의 '회기 기록지 보기 →'(ReportExpertView)로 바로 이동한다.
-->
<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ChevronLeft, Clock, RefreshCw } from 'lucide-vue-next'

import { getReport, regenerateReport } from '@/api/report'
import GlassButton from '@/components/common/GlassButton.vue'
import { EMOTION_LABELS, dateTimeLabel } from '@/constants/guardian'
import { ROUTE_NAMES } from '@/constants/routes'
import type { ReportDetail } from '@/types/report'

const route = useRoute()
const router = useRouter()
const reportId = Number(route.params.id)

const report = ref<ReportDetail | null>(null)
const loading = ref(true)
const loadError = ref('')
const retrying = ref(false)
const retryError = ref('')

const TURN_ROLE_LABELS: Record<string, string> = {
  EMOTION: '감정 읽기',
  SITUATION: '상황 이해',
  REACTION: '반응 고르기',
}

const isSyncedReview = computed(
  () =>
    report.value?.reviewStatus === 'APPROVED' &&
    report.value?.counselorReview?.syncToGuardian !== false,
)

const metaLine = computed(() => {
  const r = report.value
  if (!r) {
    return ''
  }
  const bits = [
    dateTimeLabel(r.startedAt),
    r.placeName ? (r.npcName ? `${r.placeName}(${r.npcName})` : r.placeName) : null,
    r.npcEmotion ? `목표 감정: ${EMOTION_LABELS[r.npcEmotion] ?? r.npcEmotion}` : null,
    r.targetSkill ? `목표 기술: ${r.targetSkill}` : null,
    r.durationSeconds ? formatDuration(r.durationSeconds) : null,
  ].filter(Boolean)
  return bits.join(' · ')
})

const hasAlert = computed(() => (report.value?.clinicalMetrics?.alerts?.length ?? 0) > 0)

const observationSummary = computed(
  () => report.value?.detail?.parentStrengthSummary ?? report.value?.summary ?? null,
)

const chatTurns = computed(() => report.value?.clinicalMetrics?.turns ?? [])
const primaryVideoAttempt = computed(() => {
  const attempts = report.value?.clinicalMetrics?.videoAttempts ?? []
  return attempts.find((a) => a.isSuccess) ?? attempts[attempts.length - 1] ?? null
})

const missions = computed(() => {
  const list = report.value?.detail?.homeMissions ?? []
  const synced = isSyncedReview.value
  const overrideScripts = report.value?.counselorReview?.missionScripts ?? []
  return list.map((m, idx) => {
    const edited = synced && overrideScripts[idx] && overrideScripts[idx] !== m.parentScriptExample
    return {
      ...m,
      script: edited ? overrideScripts[idx]! : m.parentScriptExample,
      isEdited: Boolean(edited),
    }
  })
})

const nextDirection = computed(() => {
  const plan = report.value?.detail?.nextSessionPlan
  const synced = isSyncedReview.value
  const reviewPlan = report.value?.counselorReview?.nextPlan
  const target = [
    plan?.recommendedEmotion ? EMOTION_LABELS[plan.recommendedEmotion] : null,
    plan?.recommendedTargetSkill,
  ]
    .filter(Boolean)
    .join(' · ')

  const isEdited = Boolean(synced && reviewPlan && reviewPlan.trim())
  const text = isEdited
    ? reviewPlan!.trim()
    : [plan?.commLevelGuidance, plan?.therapistFocusPoints].filter(Boolean).join(' ')
  return { target, text, isEdited }
})

function formatDuration(seconds: number) {
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  return m > 0 ? `${m}분 ${s}초` : `${s}초`
}

async function load() {
  loading.value = true
  loadError.value = ''
  try {
    report.value = await getReport(reportId)
  } catch {
    loadError.value = '리포트를 불러오지 못했어요.'
  } finally {
    loading.value = false
  }
}

async function regenerate() {
  retrying.value = true
  retryError.value = ''
  try {
    await regenerateReport(reportId)
    await load()
  } catch {
    retryError.value = '다시 만들기를 요청하지 못했어요. 잠시 후 다시 시도해 주세요.'
  } finally {
    retrying.value = false
  }
}

function openRecord() {
  void router.push({
    name: ROUTE_NAMES.GUARDIAN_REPORT_EXPERT,
    query: { tab: 'session', reportId: String(reportId) },
  })
}

onMounted(load)
</script>

<template>
  <div class="detail">
    <main class="detail__wrap">
      <div class="detail__topbar">
        <button
          type="button"
          class="detail__back"
          @click="router.push({ name: ROUTE_NAMES.GUARDIAN_REPORTS })"
        >
          <ChevronLeft :size="18" :stroke-width="1.8" aria-hidden="true" />
          성장 리포트
        </button>

        <button
          v-if="report?.status === 'DONE'"
          type="button"
          class="detail__top-link"
          @click="openRecord"
        >
          회기 기록지 보기 →
        </button>
      </div>

      <p v-if="loading" class="detail__state" role="status">리포트를 불러오고 있어요…</p>
      <div v-else-if="loadError || !report" class="detail__state" role="alert">
        {{ loadError || '리포트를 찾을 수 없어요.' }}
        <button type="button" class="detail__retry" @click="load">다시 불러오기</button>
      </div>

      <article v-else class="detail__sheet">
        <!-- 생성 중 / 실패 상태 -->
        <div v-if="report.status === 'GENERATING'" class="detail__notice">
          <Clock :size="24" aria-hidden="true" />
          <div>
            <h2>리포트를 만들고 있어요</h2>
            <p>연습이 끝나고 몇 분 안에 완성돼요.</p>
            <button type="button" class="detail__retry" @click="load">다시 확인하기</button>
          </div>
        </div>

        <div v-else-if="report.status === 'FAILED'" class="detail__notice">
          <RefreshCw :size="24" aria-hidden="true" />
          <div>
            <h2>리포트를 만들지 못했어요</h2>
            <p>다시 만들기를 누르면 같은 연습으로 리포트를 새로 만들어요.</p>
            <p v-if="retryError" class="detail__error" role="alert">{{ retryError }}</p>
            <div class="detail__retry-btn">
              <GlassButton :loading="retrying" @click="regenerate">다시 만들기</GlassButton>
            </div>
          </div>
        </div>

        <!-- 완료된 회기 요약 -->
        <template v-else>
          <header class="detail__head">
            <div class="detail__title-row">
              <h1 class="detail__title">{{ report.topicTitle }}</h1>
              <span v-if="hasAlert" class="detail__alert-tag">확인 필요</span>
            </div>
            <p class="detail__meta">{{ metaLine }}</p>
            <p v-if="isSyncedReview" class="detail__reviewed">
              담당 상담사 검토 완료
              <template v-if="report.reviewerName"> · {{ report.reviewerName }}</template>
            </p>

            <div class="detail__kpis">
              <div class="detail__kpi">
                <span>대화 1차 정반응</span>
                <strong>
                  {{
                    report.clinicalMetrics?.firstTryAccuracy !== null &&
                    report.clinicalMetrics?.firstTryAccuracy !== undefined
                      ? `${Math.round(report.clinicalMetrics.firstTryAccuracy)}%`
                      : '—'
                  }}
                </strong>
              </div>
              <div class="detail__kpi">
                <span>평균 눈맞춤</span>
                <strong>
                  {{
                    report.clinicalMetrics?.avgEyeContactRatio !== null &&
                    report.clinicalMetrics?.avgEyeContactRatio !== undefined
                      ? `${Math.round(report.clinicalMetrics.avgEyeContactRatio)}%`
                      : '—'
                  }}
                </strong>
              </div>
              <div class="detail__kpi">
                <span>평균 발화길이</span>
                <strong>
                  {{
                    report.clinicalMetrics?.avgSpeechWordCount !== null &&
                    report.clinicalMetrics?.avgSpeechWordCount !== undefined
                      ? `${report.clinicalMetrics.avgSpeechWordCount.toFixed(1)}어절`
                      : '—'
                  }}
                </strong>
              </div>
            </div>
          </header>

          <div v-if="hasAlert && report.detail?.safetyObservation" class="detail__safety-box">
            <p class="detail__safety-label">안전 관찰 안내</p>
            <p class="detail__safety-text">{{ report.detail.safetyObservation }}</p>
          </div>

          <section v-if="observationSummary" class="detail__section">
            <h2 class="detail__sec-title">오늘의 관찰 요약</h2>
            <p class="detail__prose">{{ observationSummary }}</p>
          </section>

          <section v-if="chatTurns.length > 0 || primaryVideoAttempt" class="detail__section">
            <h2 class="detail__sec-title">아이의 실제 반응</h2>

            <div v-if="chatTurns.length > 0" class="detail__turns">
              <div v-for="turn in chatTurns" :key="turn.turnNo" class="detail__turn-row">
                <div class="detail__turn-left">
                  <span class="detail__turn-role">
                    {{ turn.turnNo }}턴 · {{ TURN_ROLE_LABELS[turn.turnRole] ?? turn.turnRole }}
                  </span>
                  <span class="detail__turn-note">{{ turn.note }}</span>
                </div>
                <span class="detail__turn-status" :class="{ 'is-indep': turn.firstTryCorrect }">
                  {{ turn.firstTryCorrect ? '독립' : '힌트 후 해결' }}
                </span>
              </div>
            </div>

            <div v-if="primaryVideoAttempt" class="detail__video-box">
              <p class="detail__video-label">영상편지 실제 발화</p>
              <p class="detail__video-quote">
                {{
                  primaryVideoAttempt.speechText
                    ? `“${primaryVideoAttempt.speechText}”`
                    : '(인식된 발화 없음)'
                }}
              </p>
              <p class="detail__video-meta">
                인식 표정:
                {{
                  primaryVideoAttempt.detectedEmotion
                    ? (EMOTION_LABELS[primaryVideoAttempt.detectedEmotion] ??
                      primaryVideoAttempt.detectedEmotion)
                    : '미인식'
                }}
                <template v-if="primaryVideoAttempt.confidence !== null">
                  (신뢰도 {{ primaryVideoAttempt.confidence.toFixed(2) }})
                </template>
                <template v-if="primaryVideoAttempt.eyeContactRatio !== null">
                  · 눈맞춤 {{ Math.round(primaryVideoAttempt.eyeContactRatio) }}%
                </template>
              </p>
            </div>
          </section>

          <section v-if="missions.length > 0 || report.homeMission" class="detail__section">
            <h2 class="detail__sec-title">가정 연계 활동</h2>
            <p v-if="missions.length === 0" class="detail__prose">{{ report.homeMission }}</p>
            <div v-else class="detail__missions">
              <div v-for="(mission, idx) in missions" :key="mission.title" class="detail__mission">
                <div class="detail__mission-head">
                  <h3>{{ idx + 1 }}. {{ mission.title }}</h3>
                  <span>약 {{ mission.durationMinutes }}분</span>
                </div>
                <p class="detail__mission-desc">{{ mission.situationAndPrep }}</p>
                <blockquote class="detail__script">
                  “{{ mission.script }}”
                  <span v-if="mission.isEdited" class="detail__edited-note">(상담사 수정 반영)</span>
                </blockquote>
                <p class="detail__tip">지도 팁: {{ mission.coachingTip }}</p>
              </div>
            </div>
          </section>

          <section v-if="nextDirection.text" class="detail__section detail__section--last">
            <div class="detail__next-head">
              <div class="detail__title-row">
                <h2 class="detail__sec-title">다음 연습 방향</h2>
                <span v-if="nextDirection.isEdited" class="detail__edited-note">상담사 수정 반영</span>
              </div>
              <span v-if="nextDirection.target" class="detail__next-target">
                {{ nextDirection.target }}
              </span>
            </div>
            <p class="detail__prose">{{ nextDirection.text }}</p>
          </section>

          <footer class="detail__share-bar">
            <div>
              <p class="detail__share-title">상담사·기관 공유용 기록지</p>
              <p class="detail__share-desc">
                수용·표현 수행 표와 SOAP 임상 소견을 확인하고 수정·인쇄할 수 있습니다.
              </p>
            </div>
            <button type="button" class="detail__share-btn" @click="openRecord">
              회기 기록지 보기 →
            </button>
          </footer>
        </template>
      </article>
    </main>
  </div>
</template>

<style scoped lang="scss">
@use '@/assets/styles/variables' as *;
@use '@/assets/styles/mixins' as *;

.detail__wrap {
  max-width: 780px;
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

.detail__topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 18px;
}

.detail__back {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 14px;
  font-weight: 500;
  color: #113322;
  @include focus-ring;

  &:hover {
    opacity: 0.78;
  }
}

.detail__top-link {
  font-size: 12px;
  font-weight: 600;
  color: #2f7a52;
  @include focus-ring;

  &:hover {
    text-decoration: underline;
    text-underline-offset: 4px;
  }
}

.detail__state {
  margin-top: 24px;
  font-size: 14px;
  color: #5a7064;
}

.detail__retry {
  display: block;
  margin-top: 10px;
  font-size: 13px;
  font-weight: 600;
  color: #2f7a52;
  text-decoration: underline;
  @include focus-ring;
}

.detail__sheet {
  background: #fff;
  border: 1px solid #d9e6dc;
  border-radius: 16px;
  padding: 24px;

  @include tablet {
    padding: 32px;
  }

  @include landscape-compact {
    padding: 18px 20px;
  }
}

.detail__notice {
  display: flex;
  gap: 14px;
  color: #2f7a52;

  h2 {
    font-size: 17px;
    font-weight: 600;
    color: #113322;
  }

  p {
    margin-top: 6px;
    font-size: 14px;
    color: #5a7064;
    line-height: 1.6;
  }
}

.detail__retry-btn {
  margin-top: 14px;
  max-width: 240px;
}

.detail__error {
  color: #9f2d2d !important;
}

.detail__head {
  padding-bottom: 24px;
  border-bottom: 1px solid #e0ece3;
}

.detail__title-row {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 8px 10px;
}

.detail__title {
  font-size: 22px;
  font-weight: 700;
  letter-spacing: -0.02em;
  color: #113322;

  @include landscape-compact {
    font-size: 19px;
  }
}

.detail__alert-tag {
  font-size: 12px;
  font-weight: 600;
  color: #9f2d2d;
}

.detail__meta {
  margin-top: 8px;
  font-size: 13px;
  color: #5a7064;
  font-variant-numeric: tabular-nums;
}

.detail__reviewed {
  margin-top: 6px;
  font-size: 12px;
  font-weight: 500;
  color: #2f7a52;
}

.detail__kpis {
  margin-top: 20px;
  display: grid;
  grid-template-columns: 1fr;
  border: 1px solid #e0ece3;
  border-radius: 12px;
  background: #f6faf7;

  @include guardian-rail {
    grid-template-columns: repeat(3, 1fr);
  }
}

.detail__kpi {
  padding: 14px 16px;
  display: flex;
  flex-direction: column;
  gap: 4px;

  & + & {
    border-top: 1px solid #e0ece3;

    @include guardian-rail {
      border-top: none;
      border-left: 1px solid #e0ece3;
    }
  }

  span {
    font-size: 12px;
    color: #5a7064;
  }

  strong {
    font-size: 20px;
    font-weight: 700;
    color: #113322;
    font-variant-numeric: tabular-nums;
  }
}

.detail__safety-box {
  margin-top: 24px;
  padding: 16px;
  border-radius: 12px;
  border: 1px solid #e6c6c6;
  background: #fcf4f4;
}

.detail__safety-label {
  font-size: 12px;
  font-weight: 600;
  color: #9f2d2d;
}

.detail__safety-text {
  margin-top: 6px;
  font-size: 14px;
  line-height: 1.65;
  color: #5b1d1d;
}

.detail__section {
  padding: 24px 0;
  border-bottom: 1px solid #e0ece3;

  @include landscape-compact {
    padding: 16px 0;
  }

  &--last {
    border-bottom: none;
    padding-bottom: 0;
  }
}

.detail__sec-title {
  font-size: 14px;
  font-weight: 600;
  color: #113322;
}

.detail__prose {
  margin-top: 10px;
  font-size: 14px;
  line-height: 1.7;
  color: #243f31;
  white-space: pre-line;
}

.detail__turns {
  margin-top: 12px;
}

.detail__turn-row {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 10px 0;

  @include guardian-rail {
    flex-direction: row;
    align-items: baseline;
    justify-content: space-between;
    gap: 16px;
  }

  & + & {
    border-top: 1px solid #eef4f0;
  }
}

.detail__turn-left {
  display: flex;
  flex-direction: column;
  gap: 2px;

  @include guardian-rail {
    flex-direction: row;
    align-items: baseline;
    gap: 12px;
  }
}

.detail__turn-role {
  flex-shrink: 0;
  width: 112px;
  font-size: 12px;
  font-weight: 600;
  color: #5a7064;
}

.detail__turn-note {
  font-size: 14px;
  color: #113322;
}

.detail__turn-status {
  flex-shrink: 0;
  font-size: 12px;
  font-weight: 500;
  color: #5a7064;

  &.is-indep {
    color: #2f7a52;
  }
}

.detail__video-box {
  margin-top: 14px;
  padding: 16px;
  border-radius: 12px;
  border: 1px solid #e0ece3;
  background: #f6faf7;
}

.detail__video-label {
  font-size: 12px;
  font-weight: 500;
  color: #788f82;
}

.detail__video-quote {
  margin-top: 6px;
  font-size: 16px;
  font-weight: 600;
  color: #113322;
}

.detail__video-meta {
  margin-top: 6px;
  font-size: 12px;
  color: #5a7064;
  font-variant-numeric: tabular-nums;
}

.detail__missions {
  margin-top: 14px;
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.detail__mission + .detail__mission {
  padding-top: 20px;
  border-top: 1px solid #e0ece3;
}

.detail__mission-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;

  h3 {
    font-size: 14px;
    font-weight: 600;
    color: #113322;
  }

  span {
    flex-shrink: 0;
    font-size: 12px;
    color: #788f82;
    font-variant-numeric: tabular-nums;
  }
}

.detail__mission-desc {
  margin-top: 6px;
  font-size: 14px;
  color: #5a7064;
}

.detail__script {
  margin: 8px 0 0;
  padding: 2px 0 2px 14px;
  border-left: 2px solid #2f7a52;
  font-size: 14px;
  font-weight: 500;
  color: #113322;
}

.detail__edited-note {
  font-size: 12px;
  font-weight: 400;
  color: #2f7a52;
}

.detail__tip {
  margin-top: 8px;
  font-size: 12px;
  color: #788f82;
  line-height: 1.55;
}

.detail__next-head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
}

.detail__next-target {
  font-size: 12px;
  font-weight: 500;
  color: #2f7a52;
}

.detail__share-bar {
  margin-top: 28px;
  padding-top: 22px;
  border-top: 1px solid #e0ece3;
  display: flex;
  flex-direction: column;
  gap: 14px;

  @include guardian-rail {
    flex-direction: row;
    align-items: center;
    justify-content: space-between;
  }
}

.detail__share-title {
  font-size: 14px;
  font-weight: 600;
  color: #113322;
}

.detail__share-desc {
  margin-top: 4px;
  font-size: 12px;
  color: #5a7064;
}

.detail__share-btn {
  align-self: flex-start;
  flex-shrink: 0;
  padding: 9px 14px;
  border-radius: 10px;
  border: 1px solid #c9d9ce;
  background: #fff;
  font-size: 12px;
  font-weight: 600;
  color: #113322;
  white-space: nowrap;
  @include focus-ring;

  @include guardian-rail {
    align-self: auto;
  }

  &:hover {
    background: #f6faf7;
  }
}
</style>
