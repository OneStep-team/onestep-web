import { ref } from 'vue'
import { defineStore } from 'pinia'

import { getAlerts } from '@/api/alert'
import { getMe } from '@/api/member'
import { getPlaces } from '@/api/topic'
import type { MemberMe } from '@/types/member'
import type { Place } from '@/types/topic'

/**
 * 보호자 화면 공용 정보: 내 정보(아이 이름), 장소 목록, 확인하지 않은 알림 수.
 * 화면을 옮겨 다녀도 한 번만 불러오고, 바뀌면 각 화면이 다시 부른다.
 */
export const useGuardianStore = defineStore('guardian', () => {
  const me = ref<MemberMe | null>(null)
  const places = ref<Place[] | null>(null)
  const uncheckedAlerts = ref(0)

  async function loadMe(force = false) {
    if (!me.value || force) {
      me.value = await getMe()
    }
    return me.value
  }

  async function loadPlaces() {
    places.value ??= await getPlaces()
    return places.value
  }

  async function refreshAlerts() {
    const { uncheckedCount } = await getAlerts({ checked: false })
    uncheckedAlerts.value = uncheckedCount
  }

  function reset() {
    me.value = null
    places.value = null
    uncheckedAlerts.value = 0
  }

  return { me, places, uncheckedAlerts, loadMe, loadPlaces, refreshAlerts, reset }
})
