// 아동 학습 흐름(짧은 대화 → 영상편지) 사이에 넘겨줄 값.
// 마무리 인사 음성(POST /closing 응답)은 다시 받을 수 없으므로 대화 화면에서 받아 영상편지 화면으로 넘긴다.
// 새로고침하면 사라지며, 그때 영상편지 화면은 기본 안내 문구를 쓴다.
import { defineStore } from 'pinia'
import { ref } from 'vue'

import type { GameClosingResponse } from '@/types/game'

export const useGameStore = defineStore('game', () => {
  const closing = ref<{ sessionId: number; response: GameClosingResponse } | null>(null)

  function keepClosing(sessionId: number, response: GameClosingResponse) {
    closing.value = { sessionId, response }
  }

  /** 이 세션의 마무리 인사. 다른 세션 것이면 null */
  function closingOf(sessionId: number) {
    return closing.value?.sessionId === sessionId ? closing.value.response : null
  }

  return { keepClosing, closingOf }
})
