<!--
  리포트 상세 (시안 17 '대화 기록').
  서버 리포트에는 대화 원문이 없어서, 시안의 말풍선 자리에 AI 가 정리한 리포트(요약, 관찰, 가정 연계 미션)를 보여 준다.
  - 만드는 중(GENERATING): 잠시 뒤 다시 확인
  - 실패(FAILED): 다시 만들기 (POST /api/reports/{id}/regenerate)
-->
<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Clock, RefreshCw } from 'lucide-vue-next'

import { getReport, regenerateReport } from '@/api/report'
import { getTopics } from '@/api/topic'
import GlassButton from '@/components/common/GlassButton.vue'
import FriendAvatar from '@/components/guardian/FriendAvatar.vue'
import GuardianHeader from '@/components/guardian/GuardianHeader.vue'
import { EMOTION_LABELS, dateTimeLabel, npcOfPlaceName } from '@/constants/guardian'
import { ROUTE_NAMES } from '@/constants/routes'
import type { ReportDetail } from '@/types/report'
import type { TopicSummary } from '@/types/topic'

const route = useRoute()
const router = useRouter()
const reportId = Number(route.params.id)

const report = ref<ReportDetail | null>(null)
const topic = ref<TopicSummary | null>(null)
const loading = ref(true)
const loadError = ref('')
const retrying = ref(false)
const retryError = ref('')

const meta = computed(() =>
  [topic.value?.placeName, topic.value?.targetSkill].filter(Boolean).join(' · '),
)

/** 리포트 본문: 값이 있는 칸만 순서대로 보여 준다 */
const sections = computed(() => {
  const detail = report.value?.detail
  if (!detail) {
    return []
  }
  return [
    { title: '오늘의 연습', body: detail.sessionOverview },
    { title: '잘한 점', body: detail.parentStrengthSummary },
    { title: '이해하고 생각한 모습', body: detail.receptiveCognitiveAnalysis },
    { title: '말과 표정으로 표현한 모습', body: detail.expressiveNonverbalAnalysis },
    { title: '전문가 소견', body: detail.counselorClinicalImpression },
    { title: '살펴볼 점', body: detail.safetyObservation },
  ].filter((section): section is { title: string; body: string } => Boolean(section.body))
})

const missions = computed(() => report.value?.detail?.homeMissions ?? [])
const plan = computed(() => report.value?.detail?.nextSessionPlan ?? null)

async function load() {
  loading.value = true
  loadError.value = ''
  try {
    const [detail, topics] = await Promise.all([getReport(reportId), getTopics().catch(() => [])])
    report.value = detail
    topic.value = topics.find((item) => item.title === detail.topicTitle) ?? null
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

onMounted(load)
</script>

<template>
  <div class="record">
    <GuardianHeader
      title="대화 기록"
      back-label="성장 리포트로"
      @back="router.push({ name: ROUTE_NAMES.GUARDIAN_REPORTS })"
    />

    <main class="record__body">
      <p v-if="loading" class="record__state" role="status">리포트를 불러오고 있어요…</p>
      <div v-else-if="loadError || !report" class="record__state" role="alert">
        {{ loadError || '리포트를 찾을 수 없어요.' }}
        <button type="button" class="record__link" @click="load">다시 불러오기</button>
      </div>

      <template v-else>
        <header class="record__head">
          <FriendAvatar :model-key="npcOfPlaceName(topic?.placeName)" :size="92" />
          <h1 class="record__title">{{ report.topicTitle }}</h1>
          <p class="record__meta">
            <span v-if="meta">{{ meta }}</span>
            <span>{{ dateTimeLabel(report.startedAt) }}</span>
          </p>
        </header>

        <section v-if="report.status === 'GENERATING'" class="record__card record__notice">
          <Clock :size="26" aria-hidden="true" />
          <div>
            <h2>리포트를 만들고 있어요</h2>
            <p>연습이 끝나고 몇 분 안에 완성돼요.</p>
            <button type="button" class="record__link" @click="load">다시 확인하기</button>
          </div>
        </section>

        <section v-else-if="report.status === 'FAILED'" class="record__card record__notice">
          <RefreshCw :size="26" aria-hidden="true" />
          <div>
            <h2>리포트를 만들지 못했어요</h2>
            <p>다시 만들기를 누르면 같은 연습으로 리포트를 새로 만들어요.</p>
            <p v-if="retryError" class="record__error" role="alert">{{ retryError }}</p>
            <div class="record__action">
              <GlassButton :loading="retrying" @click="regenerate">다시 만들기</GlassButton>
            </div>
          </div>
        </section>

        <template v-else>
          <section v-if="report.summary" class="record__card" aria-labelledby="record-summary">
            <h2 id="record-summary" class="record__label">한눈에 보기</h2>
            <p class="record__text">{{ report.summary }}</p>
          </section>

          <section
            v-for="section in sections"
            :key="section.title"
            class="record__card"
            :aria-label="section.title"
          >
            <h2 class="record__label">{{ section.title }}</h2>
            <p class="record__text">{{ section.body }}</p>
          </section>

          <section
            v-if="missions.length > 0 || report.homeMission"
            class="record__card"
            aria-labelledby="record-missions"
          >
            <h2 id="record-missions" class="record__label">집에서 함께 해 보세요</h2>
            <p v-if="missions.length === 0" class="record__text">{{ report.homeMission }}</p>
            <ol v-else class="record__missions">
              <li v-for="mission in missions" :key="mission.title" class="record__mission">
                <h3>{{ mission.title }}</h3>
                <p class="record__chips">
                  <span>{{ mission.targetSkill }}</span>
                  <span>{{ mission.durationMinutes }}분</span>
                </p>
                <p class="record__text">{{ mission.situationAndPrep }}</p>
                <p class="record__script">“{{ mission.parentScriptExample }}”</p>
                <p class="record__tip">{{ mission.coachingTip }}</p>
              </li>
            </ol>
          </section>

          <section v-if="plan" class="record__card" aria-labelledby="record-plan">
            <h2 id="record-plan" class="record__label">다음 연습 제안</h2>
            <dl class="record__plan">
              <template v-if="plan.recommendedEmotion">
                <dt>추천 감정</dt>
                <dd>{{ EMOTION_LABELS[plan.recommendedEmotion] }}</dd>
              </template>
              <template v-if="plan.recommendedTargetSkill">
                <dt>추천 목표</dt>
                <dd>{{ plan.recommendedTargetSkill }}</dd>
              </template>
              <template v-if="plan.commLevelGuidance">
                <dt>대화 수준</dt>
                <dd>{{ plan.commLevelGuidance }}</dd>
              </template>
              <template v-if="plan.therapistFocusPoints">
                <dt>살펴볼 점</dt>
                <dd>{{ plan.therapistFocusPoints }}</dd>
              </template>
            </dl>
          </section>

          <p
            v-if="!report.summary && sections.length === 0 && missions.length === 0"
            class="record__state"
          >
            리포트 내용이 비어 있어요.
          </p>
        </template>
      </template>
    </main>
  </div>
</template>

<style scoped lang="scss">
@use '@/assets/styles/variables' as *;
@use '@/assets/styles/mixins' as *;

.record__body {
  display: flex;
  flex-direction: column;
  gap: 18px;
  padding: 16px 20px 40px;
  max-width: 760px;

  @include tablet {
    padding: 24px 40px 56px;
  }

  @include desktop {
    padding: 24px 62px 64px;
  }
}

.record__head {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 10px;
  margin-bottom: 8px;
}

.record__title {
  margin-top: 10px;
  font-size: 28px;
  font-weight: 800;
  letter-spacing: -0.02em;
}

.record__meta {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 14px;
  font-size: 15px;
  color: $color-text-sub;
}

.record__card {
  @include glass-card;
  padding: 22px 24px;
}

.record__notice {
  display: flex;
  gap: 16px;
  color: $color-accent;

  h2 {
    font-size: 18px;
    font-weight: 800;
    color: $color-text;
  }

  p {
    margin-top: 6px;
    color: $color-text-sub;
    line-height: 1.55;
  }

  > div {
    flex: 1;
  }
}

.record__action {
  margin-top: 16px;
  max-width: 280px;
}

.record__error {
  color: $color-danger !important;
}

.record__label {
  font-size: 15px;
  font-weight: 800;
  color: $color-accent;
  margin-bottom: 10px;
}

.record__text {
  font-size: 16px;
  line-height: 1.65;
  color: $color-text;
  white-space: pre-line;
}

.record__missions {
  display: flex;
  flex-direction: column;
  gap: 22px;
}

.record__mission {
  display: flex;
  flex-direction: column;
  gap: 8px;

  & + & {
    padding-top: 20px;
    border-top: 1px solid rgb(48 124 85 / 12%);
  }

  h3 {
    font-size: 18px;
    font-weight: 800;
  }
}

.record__chips {
  display: flex;
  gap: 8px;

  span {
    padding: 4px 12px;
    border-radius: 999px;
    background: #e3f5d6;
    font-size: 13px;
    font-weight: 700;
    color: $color-accent-strong;
  }
}

.record__script {
  padding: 12px 16px;
  border-radius: 16px;
  background: #e3f5d6;
  font-weight: 700;
  line-height: 1.55;
}

.record__tip {
  font-size: 14px;
  line-height: 1.6;
  color: $color-text-sub;
}

.record__plan {
  display: grid;
  grid-template-columns: max-content 1fr;
  gap: 10px 18px;
  font-size: 15px;
  line-height: 1.55;

  dt {
    font-weight: 700;
    color: $color-text-sub;
  }
}

.record__state {
  color: $color-text-sub;
  font-size: 16px;
}

.record__link {
  display: block;
  margin-top: 12px;
  color: $color-link;
  font-weight: 700;
  text-decoration: underline;
  @include focus-ring;
}
</style>
