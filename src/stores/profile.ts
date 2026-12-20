import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { useSessionStorage } from '@vueuse/core'

import { getProfiles } from '@/api/profile'
import type { ProfilesResponse } from '@/types/profile'

/**
 * 프로필 선택 상태 (SCR-AUTH-003)
 * 아이 프로필 선택은 서버 API 가 없고 프론트가 childId 로 게임에 진입하므로,
 * 선택한 childId 는 새로고침에도 유지되도록 sessionStorage 에 둔다.
 */
export const useProfileStore = defineStore('profile', () => {
  const profiles = ref<ProfilesResponse | null>(null)
  const selectedChildId = useSessionStorage<number | null>('onestep.selectedChildId', null, {
    serializer: {
      read: (raw) => (raw ? Number(raw) : null),
      write: (value) => (value === null ? '' : String(value)),
    },
  })

  const selectedChild = computed(
    () => profiles.value?.children.find((child) => child.childId === selectedChildId.value) ?? null,
  )

  async function fetchProfiles() {
    profiles.value = await getProfiles()
    return profiles.value
  }

  function selectChild(childId: number) {
    selectedChildId.value = childId
  }

  function reset() {
    profiles.value = null
    selectedChildId.value = null
  }

  return { profiles, selectedChildId, selectedChild, fetchProfiles, selectChild, reset }
})
