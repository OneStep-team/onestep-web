<!--
  대화·영상편지 화면의 친구 얼굴 (시안 09~15).
  위가 둥근 아치 틀 안에 감정 얼굴을 아래에 붙여 놓고, 왼쪽 아래에 노란 이름표를 단다.
  장소 사진이 아직 없어 장소별 색 그라데이션을 배경으로 쓴다.
-->
<script setup lang="ts">
import { computed } from 'vue'

import { npcFace } from '@/game/npcFaces'
import type { Emotion, PlaceCode } from '@/types/topic'

const props = withDefaults(
  defineProps<{
    modelKey: string | null
    emotion: Emotion | null
    name: string
    place?: PlaceCode | null
    /** arch: 위가 둥근 틀(대화), panel: 네모 틀(완료), call: 영상통화 타일 */
    shape?: 'arch' | 'panel' | 'call'
    /** 이름표를 숨긴다 */
    hideName?: boolean
  }>(),
  { place: null, shape: 'arch', hideName: false },
)

const face = computed(() => npcFace(props.modelKey, props.emotion))
</script>

<template>
  <figure
    class="npc-portrait"
    :class="[`npc-portrait--${shape}`, place ? `npc-portrait--${place.toLowerCase()}` : '']"
  >
    <div class="npc-portrait__frame">
      <Transition name="npc-portrait__fade" mode="out-in">
        <img
          v-if="face"
          :key="face"
          class="npc-portrait__face"
          :src="face"
          :alt="`${name}의 얼굴`"
          width="640"
          height="640"
        />
      </Transition>
    </div>
    <figcaption v-if="!hideName" class="npc-portrait__name">{{ name }}</figcaption>
  </figure>
</template>

<style scoped lang="scss">
@use '@/assets/styles/mixins' as *;

.npc-portrait {
  position: relative;
  margin: 0;
}

.npc-portrait__frame {
  display: flex;
  align-items: flex-end;
  justify-content: center;
  // 장소 사진이 없을 때 기본: 하늘 → 풀밭
  background:
    radial-gradient(120% 70% at 50% 100%, #b9e08f 0%, transparent 60%),
    linear-gradient(180deg, #cbe9fb 0%, #e9f6e1 70%, #cfe8a9 100%);

  overflow: hidden;

  .npc-portrait--arch & {
    aspect-ratio: 1 / 0.68;
    border-radius: 50% 50% 0 0 / 34% 34% 0 0;
  }

  .npc-portrait--panel & {
    aspect-ratio: 1.48;
    border-radius: 24px 24px 0 0;
  }

  .npc-portrait--call & {
    width: 100%;
    height: 100%;
    aspect-ratio: auto;
    border-radius: 0;
  }

  .npc-portrait--bakery & {
    background:
      radial-gradient(120% 70% at 50% 100%, #f3d3a1 0%, transparent 60%),
      linear-gradient(180deg, #fbe7cf 0%, #fff4e4 70%, #f5d9ae 100%);
  }
}

.npc-portrait__face {
  display: block;
  width: 64%;
  height: auto;
  margin-bottom: -2%;
  filter: drop-shadow(0 6px 10px rgb(60 40 20 / 18%));
}

.npc-portrait--call {
  width: 100%;
  height: 100%;

  .npc-portrait__face {
    width: auto;
    max-width: 82%;
    max-height: 92%;
    height: auto;
    object-fit: contain;
    margin-bottom: -1%;
  }
}

.npc-portrait__name {
  position: absolute;
  left: 5%;
  bottom: 0;
  z-index: 1;
  padding: 7px 20px;
  border-radius: 16px 16px 16px 4px;
  background: #ffd75e;
  font-size: 15px;
  font-weight: 800;
  color: #3a2a12;
  transform: translateY(40%) rotate(-3deg);
}

.npc-portrait--panel .npc-portrait--call {
  width: 100%;
  height: 100%;

  .npc-portrait__face {
    width: auto;
    max-width: 82%;
    max-height: 92%;
    height: auto;
    object-fit: contain;
    margin-bottom: -1%;
  }
}

.npc-portrait__name {
  transform: none;
  bottom: 12px;
}

.npc-portrait__fade-enter-active,
.npc-portrait__fade-leave-active {
  transition: opacity 0.2s;

  @include reduced-motion {
    transition: none;
  }
}

.npc-portrait__fade-enter-from,
.npc-portrait__fade-leave-to {
  opacity: 0;
}
</style>
