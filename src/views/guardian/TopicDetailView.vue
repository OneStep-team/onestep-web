<!--
  SCR-GRD-003 연습 주제 상세 (시안 19).
  시안의 '연습 시작' 은 서버가 주제를 골라 세션을 시작하지 않아(장소만 고른다) 넣지 않았다.
  내가 만든 주제(editable)만 수정·삭제할 수 있다.
-->
<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { deleteTopic, getTopic } from '@/api/topic'
import GlassButton from '@/components/common/GlassButton.vue'
import FriendAvatar from '@/components/guardian/FriendAvatar.vue'
import GuardianHeader from '@/components/guardian/GuardianHeader.vue'
import { EMOTION_LABELS, npcOfPlaceName } from '@/constants/guardian'
import { ROUTE_NAMES } from '@/constants/routes'
import type { TopicDetail } from '@/types/topic'

const route = useRoute()
const router = useRouter()
const topicId = Number(route.params.id)

const topic = ref<TopicDetail | null>(null)
const loading = ref(true)
const loadError = ref('')
const confirming = ref(false)
const deleting = ref(false)
const deleteError = ref('')

const meta = computed(() =>
  topic.value
    ? [
        topic.value.place.name,
        EMOTION_LABELS[topic.value.npcEmotion],
        topic.value.targetSkill,
      ].join(' · ')
    : '',
)

async function load() {
  loading.value = true
  loadError.value = ''
  try {
    topic.value = await getTopic(topicId)
  } catch {
    loadError.value = '연습 주제를 불러오지 못했어요.'
  } finally {
    loading.value = false
  }
}

async function remove() {
  deleting.value = true
  deleteError.value = ''
  try {
    await deleteTopic(topicId)
    await router.replace({ name: ROUTE_NAMES.GUARDIAN_TOPICS })
  } catch {
    deleteError.value = '주제를 지우지 못했어요. 잠시 후 다시 시도해 주세요.'
  } finally {
    deleting.value = false
  }
}

onMounted(load)
</script>

<template>
  <div class="topic">
    <GuardianHeader
      title="연습 주제"
      back-label="연습 주제 목록으로"
      @back="router.push({ name: ROUTE_NAMES.GUARDIAN_TOPICS })"
    />

    <main class="topic__body">
      <p v-if="loading" class="topic__state" role="status">연습 주제를 불러오고 있어요…</p>
      <div v-else-if="loadError || !topic" class="topic__state" role="alert">
        {{ loadError || '연습 주제를 찾을 수 없어요.' }}
        <button type="button" class="topic__link" @click="load">다시 불러오기</button>
      </div>

      <template v-else>
        <header class="topic__head">
          <FriendAvatar :model-key="npcOfPlaceName(topic.place.name)" :size="92" />
          <h1 class="topic__title">{{ topic.title }}</h1>
          <p class="topic__meta">{{ meta }}</p>
        </header>

        <section class="topic__card">
          <h2 class="topic__label">상황</h2>
          <p class="topic__text">{{ topic.situation || '상황 설명이 없어요.' }}</p>
          <h2 class="topic__label">연습 목표</h2>
          <p class="topic__text">{{ topic.targetSkill }}</p>
          <template v-if="topic.difficulty">
            <h2 class="topic__label">난이도</h2>
            <p class="topic__text">{{ topic.difficulty }}단계</p>
          </template>
          <p class="topic__owner">
            {{
              topic.isDefault
                ? '한걸음 기본 주제'
                : topic.editable
                  ? '내가 만든 주제'
                  : `${topic.authorName ?? '보호자'} 님이 만든 주제`
            }}
          </p>
        </section>

        <div v-if="topic.editable" class="topic__actions">
          <GlassButton
            @click="router.push({ name: ROUTE_NAMES.GUARDIAN_TOPIC_EDIT, params: { id: topicId } })"
          >
            수정하기
          </GlassButton>

          <div
            v-if="confirming"
            class="topic__confirm"
            role="alertdialog"
            aria-labelledby="topic-del"
          >
            <p id="topic-del">이 주제를 지울까요? 지운 주제는 되돌릴 수 없어요.</p>
            <p v-if="deleteError" class="topic__error" role="alert">{{ deleteError }}</p>
            <div class="topic__confirm-buttons">
              <button type="button" class="topic__plain" @click="confirming = false">취소</button>
              <button
                type="button"
                class="topic__danger"
                :disabled="deleting"
                :aria-busy="deleting || undefined"
                @click="remove"
              >
                지우기
              </button>
            </div>
          </div>
          <button v-else type="button" class="topic__plain" @click="confirming = true">
            주제 지우기
          </button>
        </div>
      </template>
    </main>
  </div>
</template>

<style scoped lang="scss">
@use '@/assets/styles/variables' as *;
@use '@/assets/styles/mixins' as *;

.topic__body {
  display: flex;
  flex-direction: column;
  gap: 20px;
  padding: 16px 20px 40px;
  max-width: 760px;

  @include tablet {
    padding: 24px 40px 56px;
  }

  @include desktop {
    padding: 24px 62px 64px;
  }

  @include landscape-compact {
    max-width: 920px;
    padding: 12px 20px 24px;
    gap: 14px;
  }
}

.topic__head {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 10px;
}

.topic__title {
  margin-top: 14px;
  font-size: 30px;
  font-weight: 800;
  letter-spacing: -0.02em;

  @include landscape-compact {
    margin-top: 6px;
    font-size: 23px;
  }
}

.topic__meta {
  font-size: 16px;
  color: $color-text-sub;
}

.topic__card {
  @include glass-card;
  padding: 24px 26px;

  @include landscape-compact {
    padding: 16px 18px;
  }
}

.topic__label {
  font-size: 16px;
  font-weight: 800;
  color: $color-accent;

  &:not(:first-child) {
    margin-top: 22px;
  }
}

.topic__text {
  margin-top: 10px;
  font-size: 17px;
  line-height: 1.6;
}

.topic__owner {
  margin-top: 22px;
  font-size: 13px;
  color: $color-text-sub;
}

.topic__actions {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 14px;
  margin-top: 12px;

  @include tablet {
    max-width: 360px;
  }

  @include landscape-compact {
    flex-direction: row;
    align-items: center;
    max-width: none;
  }
}

.topic__plain {
  padding: 10px;
  font-size: 15px;
  font-weight: 700;
  color: $color-text-sub;
  @include focus-ring;
}

.topic__confirm {
  @include glass-card;
  padding: 18px 20px;
  line-height: 1.55;
}

.topic__confirm-buttons {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 12px;
}

.topic__danger {
  padding: 10px 18px;
  border-radius: 999px;
  background: $color-danger;
  color: #fff;
  font-weight: 700;
  @include focus-ring;

  &:disabled {
    opacity: 0.6;
  }
}

.topic__error {
  margin-top: 8px;
  color: $color-danger;
}

.topic__state {
  color: $color-text-sub;
}

.topic__link {
  display: block;
  margin-top: 12px;
  color: $color-link;
  font-weight: 700;
  text-decoration: underline;
  @include focus-ring;
}
</style>
