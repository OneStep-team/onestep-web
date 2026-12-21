import { computed, ref } from 'vue'
import { defineStore } from 'pinia'

import { getProfiles } from '@/api/profile'
import type { ProfilesResponse } from '@/types/profile'

const CHILD_ID_KEY = 'onestep.selectedChildId'

function readChildId(): number | null {
  try {
    const raw = sessionStorage.getItem(CHILD_ID_KEY)
    return raw ? Number(raw) : null
  } catch {
    return null
  }
}

function writeChildId(value: number | null) {
  try {
    if (value === null) {
      sessionStorage.removeItem(CHILD_ID_KEY)
    } else {
      sessionStorage.setItem(CHILD_ID_KEY, String(value))
    }
  } catch {
    // storage unavailable
  }
}

/**
 * 프로필 선택 상태 (SCR-AUTH-003)
 * 아이 프로필 선택은 서버 API 가 없고 프론트가 childId 로 게임에 진입하므로,
 * 선택한 childId 는 새로고침에도 유지되도록 sessionStorage 에 둔다.
 */
export const useProfileStore = defineStore('profile', () => {
  const profiles = ref<ProfilesResponse | null>(null)
  const selectedChildId = ref<number | null>(readChildId())

  const selectedChild = computed(
    () => profiles.value?.children.find((child) => child.childId === selectedChildId.value) ?? null,
  )

  async function fetchProfiles() {
    profiles.value = await getProfiles()
    return profiles.value
  }

  function selectChild(childId: number) {
    selectedChildId.value = childId
    writeChildId(childId)
  }

  function reset() {
    profiles.value = null
    selectedChildId.value = null
    writeChildId(null)
  }

  return { profiles, selectedChildId, selectedChild, fetchProfiles, selectChild, reset }
})
