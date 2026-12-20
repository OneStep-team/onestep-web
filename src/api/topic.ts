import type {
  Place,
  TopicCreateResponse,
  TopicDetail,
  TopicDraft,
  TopicSummarizeRequest,
  TopicSummary,
  TopicUpsertRequest,
} from '@/types/topic'

import { request } from './http'

/** 장소 목록 (등록 폼 선택용, GUARDIAN) */
export function getPlaces() {
  return request<Place[]>({ method: 'GET', url: '/places' })
}

/** 연습 주제 목록 (기본 + 본인이 만든 주제, GUARDIAN) */
export function getTopics() {
  return request<TopicSummary[]>({ method: 'GET', url: '/topics' })
}

/** 연습 주제 상세 (GUARDIAN) — 404 NOT_FOUND */
export function getTopic(topicId: number) {
  return request<TopicDetail>({ method: 'GET', url: `/topics/${topicId}` })
}

/** 연습 주제 등록 (GUARDIAN) — 201, 400 INVALID_INPUT */
export function createTopic(body: TopicUpsertRequest) {
  return request<TopicCreateResponse>({ method: 'POST', url: '/topics', data: body })
}

/** 연습 주제 수정 (GUARDIAN) — 403 FORBIDDEN (기본·다른 보호자 주제), 404 NOT_FOUND */
export function updateTopic(topicId: number, body: TopicUpsertRequest) {
  return request<TopicDetail>({ method: 'PUT', url: `/topics/${topicId}`, data: body })
}

/** 연습 주제 삭제 (논리 삭제, GUARDIAN) — 403 FORBIDDEN, 404 NOT_FOUND */
export function deleteTopic(topicId: number) {
  return request<void>({ method: 'DELETE', url: `/topics/${topicId}` })
}

/** 보호자가 쓴 긴 설명을 AI 가 폼 값으로 요약 (GUARDIAN, 선택 기능) — 503 AI_UNAVAILABLE */
export function summarizeTopic(body: TopicSummarizeRequest) {
  return request<TopicDraft>({ method: 'POST', url: '/topics/summarize', data: body })
}
