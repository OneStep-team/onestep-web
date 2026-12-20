<!--
  보호자 화면 목록의 동그란 친구 얼굴 (시안 16~19 비눗방울 얼굴).
  장소의 친구(modelKey)를 알면 그 친구의 웃는 얼굴, 모르면 아이 얼굴을 보여 준다.
-->
<script setup lang="ts">
import { computed } from 'vue'

import childAvatar from '@/assets/images/avatar/child.png'
import { npcFace } from '@/game/npcFaces'

const props = withDefaults(defineProps<{ modelKey?: string | null; size?: number }>(), {
  modelKey: null,
  size: 56,
})

const src = computed(() => npcFace(props.modelKey, 'HAPPY') ?? childAvatar)
</script>

<template>
  <span class="friend-avatar" :style="{ width: `${size}px`, height: `${size}px` }">
    <img :src="src" alt="" class="friend-avatar__img" />
  </span>
</template>

<style scoped lang="scss">
.friend-avatar {
  position: relative;
  flex: none;
  display: block;
  border-radius: 50%;
  overflow: hidden;
  background: radial-gradient(circle at 35% 30%, #fff 0%, #e8f6ef 60%, #cdeedd 100%);
  box-shadow:
    inset 0 0 0 2px rgb(255 255 255 / 90%),
    0 2px 6px rgb(48 124 85 / 14%);

  // 비눗방울 반사광
  &::after {
    content: '';
    position: absolute;
    inset: 6% 18% auto auto;
    width: 26%;
    height: 16%;
    border-radius: 50%;
    background: rgb(255 255 255 / 55%);
    transform: rotate(30deg);
  }
}

.friend-avatar__img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: center 30%;
}
</style>
