<!--
  SCR-GRD-002 연습 주제 목록 (시안 18). 전체 · 기본 · 내가 만든 주제로 나눠 본다.
  GET /api/topics 는 기본 주제와 내가 만든 주제를 함께 준다 (isDefault 로 구분).
-->
<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { ChevronRight, Plus } from 'lucide-vue-next'

import { getTopics } from '@/api/topic'
import GlassButton from '@/components/common/GlassButton.vue'
import FriendAvatar from '@/components/guardian/FriendAvatar.vue'
import { EMOTION_LABELS, npcOfPlaceName } from '@/constants/guardian'
import { ROUTE_NAMES } from '@/constants/routes'
import type { TopicSummary } from '@/types/topic'

type Filter = 'ALL' | 'DEFAULT' | 'MINE'

const FILTERS: { value: Filter; label: string }[] = [
  { value: 'ALL', label: '전체' },
  { value: 'DEFAULT', label: '기본' },
  { value: 'MINE', label: '내가 만든 주제' },
]

const router = useRouter()
const topics = ref<TopicSummary[]>([])
const filter = ref<Filter>('ALL')
const loading = ref(true)
const loadError = ref('')

const shown = computed(() =>
  topics.value.filter((topic) =>
    filter.value === 'ALL' ? true : filter.value === 'DEFAULT' ? topic.isDefault : !topic.isDefault,
  ),
)

async function load() {
  loading.value = true
  loadError.value = ''
  try {
    topics.value = await getTopics()
  } catch {
    loadError.value = '연습 주제를 불러오지 못했어요.'
  } finally {
    loading.value = false
  }
}

onMounted(load)
</script>

<template>
  <main class="topics">
    <h1 class="topics__title">연습 주제</h1>

    <div class="topics__filters" role="tablist" aria-label="주제 나눠 보기">
      <button
        v-for="item in FILTERS"
        :key="item.value"
        type="button"
        role="tab"
        class="topics__filter"
        :class="{ 'is-active': filter === item.value }"
        :aria-selected="filter === item.value"
        @click="filter = item.value"
      >
        {{ item.label }}
      </button>
    </div>

    <p v-if="loading" class="topics__state" role="status">연습 주제를 불러오고 있어요…</p>
    <div v-else-if="loadError" class="topics__state" role="alert">
      {{ loadError }}
      <button type="button" class="topics__retry" @click="load">다시 불러오기</button>
    </div>
    <p v-else-if="shown.length === 0" class="topics__state">
      {{
        filter === 'MINE'
          ? '아직 만든 주제가 없어요. 아이에게 필요한 상황을 직접 만들어 보세요.'
          : '연습 주제가 없어요.'
      }}
    </p>
    <ul v-else class="topics__list">
      <li v-for="topic in shown" :key="topic.topicId">
        <RouterLink
          :to="{ name: ROUTE_NAMES.GUARDIAN_TOPIC_DETAIL, params: { id: topic.topicId } }"
          class="topics__card"
        >
          <FriendAvatar :model-key="npcOfPlaceName(topic.placeName)" :size="58" />
          <span class="topics__text">
            <strong>{{ topic.title }}</strong>
            <span>
              {{ topic.placeName }} · {{ EMOTION_LABELS[topic.npcEmotion] }} ·
              {{ topic.targetSkill }}
            </span>
          </span>
          <span v-if="!topic.isDefault" class="topics__mine">내가 만든</span>
          <ChevronRight :size="22" class="topics__chevron" aria-hidden="true" />
        </RouterLink>
      </li>
    </ul>

    <div class="topics__create">
      <GlassButton @click="router.push({ name: ROUTE_NAMES.GUARDIAN_TOPIC_NEW })">
        <Plus :size="20" :stroke-width="2.6" class="topics__plus" aria-hidden="true" />
        주제 만들기
      </GlassButton>
    </div>
  </main>
</template>

<style scoped lang="scss">
@use '@/assets/styles/variables' as *;
@use '@/assets/styles/mixins' as *;

.topics {
  display: flex;
  flex-direction: column;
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

.topics__title {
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

.topics__filters {
  display: flex;
  gap: 6px;
  margin-top: 26px;

  @include landscape-compact {
    margin-top: 14px;
  }
}

.topics__filter {
  padding: 10px 18px;
  border-radius: 999px;
  font-size: 16px;
  font-weight: 600;
  color: $color-text;
  transition: background 0.15s;
  @include focus-ring;

  @include landscape-compact {
    padding: 7px 14px;
    font-size: 14px;
  }

  &.is-active {
    background: $color-text;
    color: #fff;
    font-weight: 700;
  }
}

.topics__state {
  margin-top: 32px;
  color: $color-text-sub;
  line-height: 1.6;
}

.topics__retry {
  display: block;
  margin-top: 12px;
  color: $color-link;
  font-weight: 700;
  text-decoration: underline;
  @include focus-ring;
}

.topics__list {
  display: flex;
  flex-direction: column;
  gap: 14px;
  margin-top: 24px;

  @include landscape-compact {
    margin-top: 14px;
    gap: 10px;
  }

  @media (orientation: landscape) and (max-height: 540px) and (min-width: 680px) {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

.topics__card {
  @include glass-card;
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 16px 18px;
  color: $color-text;
  text-decoration: none;
  transition: transform 0.12s;
  @include focus-ring;

  @include landscape-compact {
    padding: 12px 14px;
    gap: 10px;
  }

  &:hover {
    transform: translateY(-1px);
  }

  @include reduced-motion {
    transition: none;

    &:hover {
      transform: none;
    }
  }
}

.topics__text {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 5px;

  strong {
    font-size: 18px;
    font-weight: 700;

    @include landscape-compact {
      font-size: 15px;
    }
  }

  span {
    font-size: 14px;
    color: $color-text-sub;
  }
}

.topics__mine {
  flex: none;
  padding: 4px 10px;
  border-radius: 999px;
  background: #e3f5d6;
  font-size: 12px;
  font-weight: 700;
  color: $color-accent-strong;
}

.topics__chevron {
  flex: none;
}

.topics__create {
  margin-top: 28px;

  @include tablet {
    max-width: 360px;
  }

  @include landscape-compact {
    margin-top: 16px;
    max-width: 280px;
  }
}

.topics__plus {
  vertical-align: -3px;
  margin-right: 4px;
}
</style>
