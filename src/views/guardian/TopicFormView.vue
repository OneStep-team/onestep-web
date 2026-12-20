<!--
  SCR-GRD-004 주제 만들기 / 수정 (시안 20).
  - 만들기: POST /api/topics → 만든 주제 상세로
  - 수정: GET /api/topics/{id} 로 채우고 PUT. 내가 만든 주제(editable)만 고칠 수 있다.
  난이도는 시안에 없어 만들 때는 보내지 않고, 수정할 때는 원래 값을 그대로 보낸다.
-->
<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { isApiError } from '@/api/http'
import { createTopic, getTopic, updateTopic } from '@/api/topic'
import GlassButton from '@/components/common/GlassButton.vue'
import SelectField from '@/components/common/SelectField.vue'
import TextField from '@/components/common/TextField.vue'
import GuardianHeader from '@/components/guardian/GuardianHeader.vue'
import { EMOTION_LABELS, EMOTIONS, TARGET_SKILLS } from '@/constants/guardian'
import { ROUTE_NAMES } from '@/constants/routes'
import { useGuardianStore } from '@/stores/guardian'
import type { Emotion } from '@/types/topic'

const route = useRoute()
const router = useRouter()
const guardian = useGuardianStore()

const editId = route.params.id ? Number(route.params.id) : null
const title = editId ? '주제 고치기' : '주제 만들기'

const form = reactive({
  title: '',
  placeId: null as number | null,
  npcEmotion: null as Emotion | null,
  situation: '',
  targetSkill: null as string | null,
})
const difficulty = ref<number | null>(null)
const errors = reactive({ title: '', placeId: '', npcEmotion: '', targetSkill: '' })
const loading = ref(true)
const loadError = ref('')
const saving = ref(false)
const saveError = ref('')

const placeOptions = computed(() =>
  (guardian.places ?? []).map((place) => ({
    value: place.placeId,
    label: place.name,
  })),
)
const emotionOptions = EMOTIONS.map((value) => ({ value, label: EMOTION_LABELS[value] }))
const skillOptions = computed(() => {
  const skills: string[] = [...TARGET_SKILLS]
  // 고치는 주제의 목표가 목록에 없으면 덧붙인다
  if (form.targetSkill && !skills.includes(form.targetSkill)) {
    skills.push(form.targetSkill)
  }
  return skills.map((value) => ({ value, label: value }))
})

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
      Object.assign(form, {
        title: topic.title,
        placeId: topic.place.placeId,
        npcEmotion: topic.npcEmotion,
        situation: topic.situation ?? '',
        targetSkill: topic.targetSkill,
      })
      difficulty.value = topic.difficulty
    }
  } catch {
    loadError.value = editId ? '주제를 불러오지 못했어요.' : '장소 목록을 불러오지 못했어요.'
  } finally {
    loading.value = false
  }
}

function validate() {
  errors.title = form.title.trim() ? '' : '제목을 적어 주세요.'
  errors.placeId = form.placeId === null ? '장소를 골라 주세요.' : ''
  errors.npcEmotion = form.npcEmotion === null ? '친구의 감정을 골라 주세요.' : ''
  errors.targetSkill = form.targetSkill ? '' : '목표 기술을 골라 주세요.'
  return !Object.values(errors).some(Boolean)
}

async function save() {
  saveError.value = ''
  if (!validate() || form.placeId === null || form.npcEmotion === null || !form.targetSkill) {
    return
  }
  saving.value = true
  const body = {
    placeId: form.placeId,
    title: form.title.trim(),
    npcEmotion: form.npcEmotion,
    targetSkill: form.targetSkill,
    ...(form.situation.trim() ? { situation: form.situation.trim() } : {}),
    ...(difficulty.value ? { difficulty: difficulty.value } : {}),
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
  <div class="topic-form">
    <GuardianHeader :title="title" back-label="돌아가기" @back="back" />

    <main class="topic-form__body">
      <p v-if="loading" class="topic-form__state" role="status">불러오고 있어요…</p>
      <div v-else-if="loadError" class="topic-form__state" role="alert">
        {{ loadError }}
        <button type="button" class="topic-form__link" @click="load">다시 불러오기</button>
      </div>

      <form v-else class="topic-form__form" novalidate @submit.prevent="save">
        <TextField
          v-model="form.title"
          label="제목"
          placeholder="예) 친구에게 먼저 인사해요"
          :maxlength="100"
          :error="errors.title"
        />
        <SelectField
          v-model="form.placeId"
          label="장소"
          placeholder="장소를 골라 주세요"
          :options="placeOptions"
          :error="errors.placeId"
        />
        <SelectField
          v-model="form.npcEmotion"
          label="친구의 감정"
          placeholder="친구의 감정을 골라 주세요"
          :options="emotionOptions"
          :error="errors.npcEmotion"
        />
        <div class="topic-form__field">
          <label for="topic-situation" class="topic-form__label">
            상황 설명<span class="topic-form__optional">선택</span>
          </label>
          <textarea
            id="topic-situation"
            v-model="form.situation"
            class="topic-form__textarea"
            rows="3"
            maxlength="500"
            placeholder="친구에게 무슨 일이 있었나요?"
          />
        </div>
        <SelectField
          v-model="form.targetSkill"
          label="목표 기술"
          placeholder="목표 기술을 골라 주세요"
          :options="skillOptions"
          :error="errors.targetSkill"
        />

        <p v-if="saveError" class="topic-form__error" role="alert">{{ saveError }}</p>
        <div class="topic-form__submit">
          <GlassButton type="submit" :loading="saving">저장하기</GlassButton>
        </div>
      </form>
    </main>
  </div>
</template>

<style scoped lang="scss">
@use '@/assets/styles/variables' as *;
@use '@/assets/styles/mixins' as *;

.topic-form__body {
  padding: 16px 20px 40px;
  max-width: 640px;

  @include tablet {
    padding: 24px 40px 56px;
  }

  @include desktop {
    padding: 24px 62px 64px;
  }
}

.topic-form__form {
  display: flex;
  flex-direction: column;
  gap: 24px;
}

.topic-form__label {
  display: block;
  margin: 0 0 6px 4px;
  font-size: 14px;
  font-weight: 700;
}

.topic-form__optional {
  margin-left: 6px;
  font-size: 12px;
  font-weight: 500;
  color: $color-text-sub;
}

.topic-form__textarea {
  width: 100%;
  min-height: 96px;
  padding: 15px 16px;
  border-radius: $radius-field;
  border: 1px solid $color-field-border;
  background: rgb(255 255 255 / 83%);
  font: inherit;
  font-size: 15px;
  font-weight: 500;
  line-height: 1.5;
  color: $color-text;
  resize: vertical;

  &::placeholder {
    color: $color-text-sub;
    opacity: 0.75;
  }

  &:focus {
    outline: none;
    border-color: $color-accent;
    box-shadow: 0 0 0 3px rgb(48 124 85 / 18%);
  }
}

.topic-form__error {
  color: $color-danger;
  font-weight: 600;
}

.topic-form__submit {
  margin-top: 20px;
}

.topic-form__state {
  color: $color-text-sub;
}

.topic-form__link {
  display: block;
  margin-top: 12px;
  color: $color-link;
  font-weight: 700;
  text-decoration: underline;
  @include focus-ring;
}
</style>
