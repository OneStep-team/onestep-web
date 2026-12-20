<!--
  연습 완료 (시안 15). 대화만 하고 끝냈을 때와 영상편지가 끝났을 때 함께 쓴다.
-->
<script setup lang="ts">
import { useRouter } from 'vue-router'

import NpcPortrait from '@/components/session/NpcPortrait.vue'
import { ROUTE_NAMES } from '@/constants/routes'
import type { Emotion, PlaceCode } from '@/types/topic'

withDefaults(
  defineProps<{
    modelKey: string | null
    npcName: string
    place?: PlaceCode | null
    emotion?: Emotion
    title?: string
    message?: string
  }>(),
  {
    place: null,
    emotion: 'HAPPY',
    title: '함께해 줘서 고마워!',
    message: '오늘의 대화를 마쳤어요.',
  },
)

const router = useRouter()
</script>

<template>
  <section class="session-done" aria-live="polite">
    <NpcPortrait
      class="session-done__portrait"
      shape="panel"
      hide-name
      :model-key="modelKey"
      :emotion="emotion"
      :name="npcName"
      :place="place"
    />
    <div class="session-done__body">
      <h2 class="session-done__title">{{ title }}</h2>
      <p class="session-done__message">{{ message }}</p>
      <button
        type="button"
        class="session-done__button"
        @click="router.replace({ name: ROUTE_NAMES.VILLAGE })"
      >
        마을로 돌아가기
      </button>
    </div>
  </section>
</template>

<style scoped lang="scss">
@use '@/assets/styles/variables' as *;
@use '@/assets/styles/mixins' as *;

.session-done {
  width: 100%;
}

.session-done__portrait :deep(.npc-portrait__frame) {
  border-radius: 28px 28px 0 0;
}

.session-done__body {
  padding: 26px 22px 28px;
  border-radius: 0 0 28px 28px;
  background: #fffdf8;
}

.session-done__title {
  font-size: 26px;
  font-weight: 800;
  line-height: 1.3;
  color: #2e2a24;
}

.session-done__message {
  margin-top: 8px;
  font-size: 15px;
  font-weight: 500;
  line-height: 1.5;
  color: #6b675f;
}

.session-done__button {
  width: 100%;
  height: 56px;
  margin-top: 24px;
  border-radius: 18px;
  background: $color-accent-strong;
  font-size: 17px;
  font-weight: 700;
  color: #fff;
  @include focus-ring;

  &:hover {
    background: #1f6340;
  }
}
</style>
