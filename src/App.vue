<!--
  주소의 경로가 바뀌면 화면을 새로 만든다.
  같은 화면에서 번호만 바뀔 때(예: /session/3/call → /session/4/call) 이전 세션의 상태가 남지 않게 한다.
  마을 ↔ 짧은 대화(villageStage)와 보호자 화면(requiresGuardian)은 틀을 그대로 두고 안의 화면만 바꾼다.
-->
<script setup lang="ts">
import LandscapeGate from '@/components/common/LandscapeGate.vue'
</script>

<template>
  <RouterView v-slot="{ Component, route }">
    <component
      :is="Component"
      :key="route.meta.requiresGuardian ? 'guardian' : route.meta.villageStage ? 'village' : route.path"
    />
  </RouterView>
  <LandscapeGate />
</template>
