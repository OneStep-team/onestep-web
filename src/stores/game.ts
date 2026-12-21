// 아동 학습 흐름(마을 → 짧은 대화 → 영상편지) 사이에 넘겨줄 값.
// - 날씨: 마을과 대화 화면이 같은 날씨 상태를 공유한다.
// - 시작 응답(POST /game/sessions): 웰컴 연출 뒤 ChatView 에서 추가 GET 없이 바로 첫 턴을 띄운다.
// - 마무리 인사 음성(POST /closing 응답): 다시 받을 수 없으므로 대화 화면에서 영상편지 화면으로 넘긴다.
import { defineStore } from 'pinia'
import { ref } from 'vue'

import type { GameClosingResponse, GamePlace, GameStartResponse, Weather } from '@/types/game'

export interface PendingSessionStart {
  sessionId: number
  place: GamePlace
  start: GameStartResponse
}

export const useGameStore = defineStore('game', () => {
  const weather = ref<Weather | null>(null)
  const pendingStart = ref<PendingSessionStart | null>(null)
  const closing = ref<{ sessionId: number; response: GameClosingResponse } | null>(null)

  function setWeather(value: Weather) {
    weather.value = value
  }

  function keepStart(place: GamePlace, start: GameStartResponse) {
    pendingStart.value = { sessionId: start.sessionId, place, start }
  }

  /** 이 세션의 시작 응답을 한 번 꺼내고 비운다. 다른 세션 것이면 null */
  function takeStart(sessionId: number) {
    const current = pendingStart.value
    if (!current || current.sessionId !== sessionId) {
      return null
    }
    pendingStart.value = null
    return current
  }

  function keepClosing(sessionId: number, response: GameClosingResponse) {
    closing.value = { sessionId, response }
  }

  /** 이 세션의 마무리 인사. 다른 세션 것이면 null */
  function closingOf(sessionId: number) {
    return closing.value?.sessionId === sessionId ? closing.value.response : null
  }

  function reset() {
    weather.value = null
    pendingStart.value = null
    closing.value = null
  }

  return { weather, setWeather, keepStart, takeStart, keepClosing, closingOf, reset }
})
