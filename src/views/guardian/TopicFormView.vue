<!--
  SCR-GRD-004 연습 주제 만들기 / 수정 (단일 입력 카드 + 우측 실시간 미리 보기).
  - 장소·감정 선택 또는 짧은 메모만으로 gpt-4.1 초안·1턴 미리 보기·지도 팁 생성 (POST /api/topics/summarize)
  - 위험 표현 차단, 다른 주제 추천(excludeTitles), 되돌리기 지원
-->
<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ChevronLeft } from 'lucide-vue-next'

import { isApiError } from '@/api/http'
import { createTopic, getTopic, summarizeTopic, updateTopic } from '@/api/topic'
import { EMOTION_LABELS, EMOTIONS, TARGET_SKILLS } from '@/constants/guardian'
import { ROUTE_NAMES } from '@/constants/routes'
import { useGuardianStore } from '@/stores/guardian'
import type { Emotion, TopicFirstTurnPreview } from '@/types/topic'

const route = useRoute()
const router = useRouter()
const guardian = useGuardianStore()

const editId = route.params.id ? Number(route.params.id) : null
const pageTitle = editId ? '연습 주제 수정' : '연습 주제 만들기'

const form = reactive({
  title: '',
  placeId: null as number | null,
  npcEmotion: 'SAD' as Emotion,
  situation: '',
  targetSkill: '위로하기',
  difficulty: 2 as number,
})
const memo = ref('')
const errors = reactive({ title: '', placeId: '', targetSkill: '' })
const loading = ref(true)
const loadError = ref('')
const saving = ref(false)
const saveError = ref('')

const generating = ref(false)
const safetyBlockedMsg = ref('')
const draftError = ref('')
const excludeTitles = ref<string[]>([])
const preview = ref<TopicFirstTurnPreview | null>(null)
const coachingTip = ref('')

interface FormSnapshot {
  title: string
  npcEmotion: Emotion
  situation: string
  targetSkill: string
  difficulty: number
  preview: TopicFirstTurnPreview | null
  coachingTip: string
}
const snapshot = ref<FormSnapshot | null>(null)

const places = computed(() => guardian.places ?? [])
const selectedPlace = computed(
  () => places.value.find((p) => p.placeId === form.placeId) ?? places.value[0] ?? null,
)

const skillOptions = computed(() => {
  const skills: string[] = [
    '감정 알아차리기',
    '상황 이해하기',
    '위로하기',
    '사과하기',
    '부탁·거절하기',
    '차례 지키기',
    ...TARGET_SKILLS,
  ]
  const unique = [...new Set(skills)]
  if (form.targetSkill && !unique.includes(form.targetSkill)) {
    unique.push(form.targetSkill)
  }
  return unique
})

const previewMeta = computed(() => {
  const place = selectedPlace.value
  const emo = EMOTION_LABELS[form.npcEmotion] ?? form.npcEmotion
  return [place?.name, place?.npcName, emo].filter(Boolean).join(' · ')
})

const displayBubble = computed(
  () =>
    preview.value?.npcLine ??
    (form.situation.trim()
      ? `“${form.situation.trim().slice(0, 60)}${form.situation.trim().length > 60 ? '…' : ''}” 상황에 맞는 첫 대사가 만들어집니다.`
      : '초안 자동 완성을 누르면 1턴 예상 대사와 선택지를 미리 볼 수 있습니다.'),
)

const displayChoices = computed(
  () =>
    preview.value?.choices ?? [
      { text: '친구의 마음을 먼저 알아주는 말', recommended: true },
      { text: '상황과 맞지 않는 반응', recommended: false },
      { text: '잘 모르겠어', recommended: false },
    ],
)

async function load() {
  loading.value = true
  loadError.value = ''
  try {
    await guardian.loadPlaces()
    if (editId) {
      const topic = await getTopic(editId)
      if (!topic.editable) {
        await router.replace({ name: ROUTE_NAMES.GUARDIAN_TOPIC_DETAIL, params: { id: editId } })
        return
      }
      form.title = topic.title
      form.placeId = topic.place.placeId
      form.npcEmotion = topic.npcEmotion
      form.situation = topic.situation ?? ''
      form.targetSkill = topic.targetSkill
      form.difficulty = topic.difficulty ?? 2
    } else if (places.value[0]) {
      form.placeId = places.value[0].placeId
    }
  } catch {
    loadError.value = editId ? '주제를 불러오지 못했어요.' : '장소 목록을 불러오지 못했어요.'
  } finally {
    loading.value = false
  }
}

async function generateDraft(cycleNext: boolean) {
  if (!form.placeId) {
    errors.placeId = '장소를 골라 주세요.'
    return
  }
  errors.placeId = ''
  safetyBlockedMsg.value = ''
  draftError.value = ''
  saveError.value = ''
  generating.value = true

  const previousTitle = form.title.trim()
  if (cycleNext && previousTitle && !excludeTitles.value.includes(previousTitle)) {
    excludeTitles.value = [...excludeTitles.value, previousTitle].slice(-8)
  }

  const prevSnapshot: FormSnapshot = {
    title: form.title,
    npcEmotion: form.npcEmotion,
    situation: form.situation,
    targetSkill: form.targetSkill,
    difficulty: form.difficulty,
    preview: preview.value,
    coachingTip: coachingTip.value,
  }

  try {
    const draft = await summarizeTopic({
      placeId: form.placeId,
      rawGuardianPrompt: memo.value.trim(),
      preferredEmotion: form.npcEmotion,
      titleHint: cycleNext ? '' : form.title.trim(),
      preferredSkill: form.targetSkill,
      preferredDifficulty: form.difficulty,
      excludeTitles: excludeTitles.value,
    })

    if (draft.blocked) {
      safetyBlockedMsg.value =
        draft.stabilizingMessage ||
        '폭력·자해·위협 표현 대신 일상에서 겪는 감정 상황으로 다시 입력해 주세요.'
      return
    }

    snapshot.value = prevSnapshot
    if (draft.title) {
      form.title = draft.title
    }
    if (draft.npcEmotion) {
      form.npcEmotion = draft.npcEmotion
    }
    if (draft.situation) {
      form.situation = draft.situation
    }
    if (draft.targetSkill) {
      form.targetSkill = draft.targetSkill
    }
    if (draft.difficulty) {
      form.difficulty = draft.difficulty
    }
    preview.value = draft.firstTurnPreview ?? null
    coachingTip.value = draft.coachingTip ?? ''
  } catch {
    draftError.value = '초안을 생성하지 못했어요. 잠시 후 다시 시도해 주세요.'
  } finally {
    generating.value = false
  }
}

function undoDraft() {
  if (!snapshot.value) {
    return
  }
  const s = snapshot.value
  form.title = s.title
  form.npcEmotion = s.npcEmotion
  form.situation = s.situation
  form.targetSkill = s.targetSkill
  form.difficulty = s.difficulty
  preview.value = s.preview
  coachingTip.value = s.coachingTip
  snapshot.value = null
  safetyBlockedMsg.value = ''
}

function validate() {
  errors.title = form.title.trim() ? '' : '제목을 적어 주세요.'
  errors.placeId = form.placeId === null ? '장소를 골라 주세요.' : ''
  errors.targetSkill = form.targetSkill ? '' : '목표 기술을 골라 주세요.'
  return !Object.values(errors).some(Boolean)
}

async function save() {
  saveError.value = ''
  if (!validate() || form.placeId === null) {
    return
  }
  saving.value = true
  const body = {
    placeId: form.placeId,
    title: form.title.trim(),
    npcEmotion: form.npcEmotion,
    targetSkill: form.targetSkill,
    ...(form.situation.trim() ? { situation: form.situation.trim() } : {}),
    difficulty: form.difficulty,
  }
  try {
    const id = editId
      ? (await updateTopic(editId, body)).topicId
      : (await createTopic(body)).topicId
    await router.replace({ name: ROUTE_NAMES.GUARDIAN_TOPIC_DETAIL, params: { id } })
  } catch (error) {
    saveError.value =
      isApiError(error) && error.code === 'INVALID_INPUT'
        ? '입력한 내용을 다시 확인해 주세요.'
        : '저장하지 못했어요. 잠시 후 다시 시도해 주세요.'
  } finally {
    saving.value = false
  }
}

function back() {
  void router.push(
    editId
      ? { name: ROUTE_NAMES.GUARDIAN_TOPIC_DETAIL, params: { id: editId } }
      : { name: ROUTE_NAMES.GUARDIAN_TOPICS },
  )
}

onMounted(load)
</script>

<template>
  <div class="topic">
    <main class="topic__wrap">
      <div class="topic__topbar">
        <button type="button" class="topic__back" @click="back">
          <ChevronLeft :size="18" :stroke-width="1.8" aria-hidden="true" />
          {{ editId ? '주제 상세' : '연습 주제' }}
        </button>
      </div>

      <header class="topic__head">
        <h1>{{ pageTitle }}</h1>
        <p>장소와 감정을 고르거나 짧은 메모를 남기면 대화 설정을 채워 드립니다.</p>
      </header>

      <p v-if="loading" class="topic__state" role="status">불러오고 있어요…</p>
      <div v-else-if="loadError" class="topic__state" role="alert">
        {{ loadError }}
        <button type="button" class="topic__retry" @click="load">다시 불러오기</button>
      </div>

      <div v-else class="topic__grid">
        <!-- 좌측: 단일 입력 폼 카드 -->
        <form class="topic-card topic__form" novalidate @submit.prevent="save">
          <div class="topic__sec">
            <span class="topic__label">장소</span>
            <div class="topic__places">
              <button
                v-for="place in places"
                :key="place.placeId"
                type="button"
                class="topic__seg-btn"
                :class="{ 'is-active': form.placeId === place.placeId }"
                @click="form.placeId = place.placeId"
              >
                {{ place.name }} · {{ place.npcName }}
              </button>
            </div>
            <p v-if="errors.placeId" class="topic__err">{{ errors.placeId }}</p>
          </div>

          <div class="topic__sec">
            <span class="topic__label">친구의 감정</span>
            <div class="topic__emotions">
              <button
                v-for="emo in EMOTIONS"
                :key="emo"
                type="button"
                class="topic__seg-btn"
                :class="{ 'is-active': form.npcEmotion === emo }"
                @click="form.npcEmotion = emo"
              >
                {{ EMOTION_LABELS[emo] }}
              </button>
            </div>
          </div>

          <div class="topic__sec">
            <label for="topic-title-input" class="topic__label">제목</label>
            <input
              id="topic-title-input"
              v-model="form.title"
              type="text"
              maxlength="100"
              class="topic__input"
              placeholder="예: 지유가 아끼는 빵을 떨어뜨렸어요"
            />
            <p v-if="errors.title" class="topic__err">{{ errors.title }}</p>
          </div>

          <div class="topic__sec topic__two-col">
            <div>
              <label for="topic-skill-select" class="topic__label">목표 기술</label>
              <select id="topic-skill-select" v-model="form.targetSkill" class="topic__input">
                <option v-for="skill in skillOptions" :key="skill" :value="skill">
                  {{ skill }}
                </option>
              </select>
              <p v-if="errors.targetSkill" class="topic__err">{{ errors.targetSkill }}</p>
            </div>

            <div>
              <span class="topic__label">난이도</span>
              <div class="topic__diff">
                <button
                  v-for="level in [1, 2, 3]"
                  :key="level"
                  type="button"
                  :class="{ 'is-active': form.difficulty === level }"
                  @click="form.difficulty = level"
                >
                  {{ level === 1 ? '기초' : level === 2 ? '보통' : '심화' }}
                </button>
              </div>
            </div>
          </div>

          <div class="topic__sec">
            <div class="topic__label-row">
              <label for="topic-memo-input" class="topic__label">초안 자동 채우기</label>
              <span class="topic__subtle">선택 사항</span>
            </div>
            <input
              id="topic-memo-input"
              v-model="memo"
              type="text"
              maxlength="1000"
              class="topic__input"
              placeholder="예: 비 와서 못 나가 아쉬워함"
            />

            <div class="topic__draft-actions">
              <button
                type="button"
                class="topic__btn-primary"
                :disabled="generating"
                @click="generateDraft(false)"
              >
                {{ generating ? '생성 중…' : '초안 자동 완성' }}
              </button>
              <button
                type="button"
                class="topic__btn-outline"
                :disabled="generating"
                @click="generateDraft(true)"
              >
                다른 주제 추천
              </button>
              <button
                v-if="snapshot"
                type="button"
                class="topic__undo"
                @click="undoDraft"
              >
                되돌리기
              </button>
            </div>

            <div v-if="safetyBlockedMsg" class="topic__safety" role="alert">
              <p class="topic__safety-title">부적절하거나 위험한 표현이 포함되어 초안을 생성하지 않았습니다.</p>
              <p>{{ safetyBlockedMsg }}</p>
            </div>
            <p v-if="draftError" class="topic__err" role="alert">{{ draftError }}</p>
          </div>

          <div class="topic__sec">
            <div class="topic__label-row">
              <label for="topic-situation-input" class="topic__label">상황 설명</label>
              <span class="topic__subtle num">{{ form.situation.length }} / 500</span>
            </div>
            <textarea
              id="topic-situation-input"
              v-model="form.situation"
              rows="4"
              maxlength="500"
              class="topic__input topic__textarea"
              placeholder="어떤 일이 있었는지, 친구가 왜 그런 감정을 느끼는지 간단히 적어 주세요."
            />
          </div>

          <div class="topic__footer">
            <span v-if="saveError" class="topic__err" role="alert">{{ saveError }}</span>
            <span v-else />
            <div class="topic__footer-btns">
              <button type="button" class="topic__btn-outline" @click="back">취소</button>
              <button type="submit" class="topic__btn-primary" :disabled="saving">
                {{ saving ? '저장 중…' : '저장하기' }}
              </button>
            </div>
          </div>
        </form>

        <!-- 우측: 스티키 미리 보기 카드 -->
        <aside class="topic-card topic__preview">
          <div class="topic__preview-head">
            <h2>미리 보기</h2>
            <span>{{ previewMeta }}</span>
          </div>

          <div class="topic__preview-body">
            <div>
              <p class="topic__npc-name">{{ selectedPlace?.npcName ?? '친구' }}</p>
              <div class="topic__bubble">{{ displayBubble }}</div>
            </div>

            <div class="topic__choices">
              <p class="topic__subtle">예시 선택지 (1턴)</p>
              <div
                v-for="choice in displayChoices"
                :key="choice.text"
                class="topic__choice-row"
              >
                <span>{{ choice.text }}</span>
                <span v-if="choice.recommended" class="topic__rec">권장 반응</span>
              </div>
            </div>

            <p v-if="coachingTip" class="topic__tip">
              <strong>지도 팁</strong> · {{ coachingTip }}
            </p>
          </div>

          <p class="topic__preview-note">
            저장 시 실제 연습에서는 아이의 당일 반응과 이전 기록에 맞춰 대사가 새로 구성됩니다.
          </p>
        </aside>
      </div>
    </main>
  </div>
</template>

<style scoped lang="scss">
@use '@/assets/styles/variables' as *;
@use '@/assets/styles/mixins' as *;

.topic__wrap {
  max-width: 1040px;
  padding: 20px 20px 48px;

  @include tablet {
    padding: 36px 36px 60px;
  }

  @include desktop {
    padding: 44px 52px 68px;
  }

  @include landscape-compact {
    padding: 16px 20px 28px;
  }
}

.topic__topbar {
  margin-bottom: 14px;
}

.topic__back {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 14px;
  font-weight: 500;
  color: #113322;
  @include focus-ring;
}

.topic__head {
  h1 {
    font-size: 26px;
    font-weight: 700;
    letter-spacing: -0.02em;
    color: #113322;

    @include landscape-compact {
      font-size: 21px;
    }
  }

  p {
    margin-top: 6px;
    font-size: 14px;
    color: #5a7064;
  }
}

.topic__state {
  margin-top: 28px;
  font-size: 14px;
  color: #5a7064;
}

.topic__retry {
  display: block;
  margin-top: 10px;
  font-size: 13px;
  font-weight: 600;
  color: #2f7a52;
  text-decoration: underline;
}

.topic__grid {
  margin-top: 24px;
  display: grid;
  grid-template-columns: 1fr;
  gap: 20px;
  align-items: start;

  @media (min-width: 820px) {
    grid-template-columns: minmax(0, 7fr) minmax(0, 5fr);
  }

  @include landscape-compact {
    margin-top: 14px;
    gap: 14px;
  }
}

.topic-card {
  background: #fff;
  border: 1px solid #e0ece3;
  border-radius: 16px;
}

.topic__sec {
  padding: 22px 24px;
  display: flex;
  flex-direction: column;
  gap: 10px;

  @include landscape-compact {
    padding: 14px 16px;
    gap: 8px;
  }

  & + & {
    border-top: 1px solid #e0ece3;
  }
}

.topic__two-col {
  display: grid;
  grid-template-columns: 1fr;
  gap: 16px;

  @include guardian-rail {
    grid-template-columns: 1fr 1fr;
  }

  > div {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
}

.topic__label-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
}

.topic__label {
  font-size: 14px;
  font-weight: 600;
  color: #113322;
}

.topic__subtle {
  font-size: 12px;
  color: #788f82;
}

.num {
  font-variant-numeric: tabular-nums;
}

.topic__places {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 10px;
}

.topic__emotions {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;

  @include guardian-rail {
    grid-template-columns: repeat(5, 1fr);
  }
}

.topic__seg-btn {
  padding: 9px 10px;
  border-radius: 9px;
  border: 1px solid #c9d9ce;
  background: #fff;
  font-size: 13px;
  font-weight: 500;
  color: #113322;
  transition: background 0.15s ease, border-color 0.15s ease;
  @include focus-ring;

  &.is-active {
    background: #2f7a52;
    border-color: #2f7a52;
    color: #fff;
  }
}

.topic__input {
  width: 100%;
  padding: 9px 12px;
  border: 1px solid #c9d9ce;
  border-radius: 10px;
  background: #fff;
  font: inherit;
  font-size: 14px;
  color: #113322;

  &:focus {
    outline: none;
    border-color: #2f7a52;
  }
}

.topic__textarea {
  resize: vertical;
  line-height: 1.6;
}

.topic__diff {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  border: 1px solid #c9d9ce;
  border-radius: 10px;
  overflow: hidden;

  button {
    padding: 9px 8px;
    font-size: 13px;
    font-weight: 500;
    color: #113322;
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

.topic__draft-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.topic__btn-primary {
  padding: 9px 16px;
  border-radius: 9px;
  border: 1px solid #2f7a52;
  background: #2f7a52;
  color: #fff;
  font-size: 13px;
  font-weight: 600;
  @include focus-ring;

  &:disabled {
    opacity: 0.55;
    cursor: default;
  }
}

.topic__btn-outline {
  padding: 9px 15px;
  border-radius: 9px;
  border: 1px solid #c9d9ce;
  background: #fff;
  color: #113322;
  font-size: 13px;
  font-weight: 500;
  @include focus-ring;

  &:hover {
    background: #f6faf7;
  }

  &:disabled {
    opacity: 0.55;
    cursor: default;
  }
}

.topic__undo {
  padding: 8px 10px;
  font-size: 13px;
  font-weight: 500;
  color: #5a7064;
  text-decoration: underline;
  text-underline-offset: 4px;
}

.topic__safety {
  padding: 12px;
  border-radius: 9px;
  border: 1px solid #e6c6c6;
  background: #fcf4f4;
  font-size: 12px;
  line-height: 1.55;
  color: #6b2424;
}

.topic__safety-title {
  font-weight: 600;
  color: #9f2d2d;
  margin-bottom: 2px;
}

.topic__err {
  font-size: 12px;
  font-weight: 500;
  color: #9f2d2d;
}

.topic__footer {
  padding: 16px 24px;
  border-top: 1px solid #e0ece3;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.topic__footer-btns {
  display: flex;
  gap: 8px;
}

.topic__preview {
  padding: 24px;
  display: flex;
  flex-direction: column;
  gap: 18px;

  @media (min-width: 820px) {
    position: sticky;
    top: 20px;
  }

  @include landscape-compact {
    padding: 16px;
    gap: 12px;
  }
}

.topic__preview-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  padding-bottom: 14px;
  border-bottom: 1px solid #e0ece3;

  h2 {
    font-size: 14px;
    font-weight: 600;
    color: #113322;
  }

  span {
    font-size: 12px;
    color: #5a7064;
  }
}

.topic__preview-body {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.topic__npc-name {
  font-size: 12px;
  font-weight: 600;
  color: #5a7064;
  margin-bottom: 6px;
}

.topic__bubble {
  padding: 14px 16px;
  border-radius: 12px;
  border: 1px solid #e0ece3;
  background: #f6faf7;
  font-size: 14px;
  line-height: 1.6;
  color: #113322;
}

.topic__choices {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.topic__choice-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 10px 14px;
  border-radius: 10px;
  border: 1px solid #e0ece3;
  font-size: 13px;
  color: #113322;
}

.topic__rec {
  flex-shrink: 0;
  font-size: 12px;
  font-weight: 500;
  color: #2f7a52;
}

.topic__tip {
  padding-top: 14px;
  border-top: 1px solid #e0ece3;
  font-size: 12px;
  line-height: 1.6;
  color: #5a7064;

  strong {
    color: #113322;
  }
}

.topic__preview-note {
  padding-top: 14px;
  border-top: 1px solid #e0ece3;
  font-size: 12px;
  line-height: 1.55;
  color: #788f82;
}
</style>
