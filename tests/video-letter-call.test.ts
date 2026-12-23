import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'

import type { InternalAxiosRequestConfig } from 'axios'

type Reply = { status: number; body: Record<string, unknown> }

const ok = (result: unknown): Reply => ({
  status: 200,
  body: { isSuccess: true, code: 'OK', result },
})
const fail = (status: number, code: string): Reply => ({
  status,
  body: { isSuccess: false, code, message: code },
})
const attempt = (failureReason: string, finished = false) =>
  ok({
    failureReason,
    finished,
    isSuccess: false,
    isBlocked: false,
    remainingChances: 2,
    feedbackAudios: [],
  })

/** 체험 흐름(몇 초마다 제출)으로 통화를 돌리고, 서버 응답은 reply 로 정한다 */
async function startCall(t: TestContext, reply: (url: string) => Reply) {
  const storage = { getItem: () => null, setItem() {}, removeItem() {} }
  Object.assign(globalThis, { window: globalThis, localStorage: storage, sessionStorage: storage })
  const { AxiosError } = await import('axios')
  const { default: http } = await import('../src/api/http.ts')
  const { useVideoLetterCall } = await import('../src/mediapipe/useVideoLetterCall.ts')
  const calls: string[] = []
  http.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
    const url = config.url ?? ''
    calls.push(url)
    const { status, body } = reply(url)
    const response = { status, data: body, statusText: '', headers: {}, config }
    if (status >= 400) {
      throw new AxiosError('fail', undefined, config, null, response)
    }
    return response
  }
  t.mock.method(console, 'warn', () => undefined)
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] })
  const call = useVideoLetterCall({ sessionId: 1, commLevel: 2, targetEmotion: 'HAPPY' })
  call.startDemo()
  const next = async () => {
    t.mock.timers.tick(4000)
    for (let i = 0; i < 20; i += 1) {
      await new Promise((resolve) => setImmediate(resolve))
    }
  }
  return { call, calls, next }
}

test('종료 저장이 실패하면 알려 주고, 다시 저장하면 풀린다', async (t) => {
  let down = true
  const { call, next } = await startCall(t, (url) => {
    if (url.endsWith('/finish')) {
      return down ? fail(500, 'INTERNAL_ERROR') : ok({ status: 'DONE' })
    }
    return attempt('BOTH_MISMATCH', true)
  })
  await next()
  assert.equal(call.phase.value, 'finished')
  assert.equal(call.saveFailed.value, true)
  down = false
  await call.save()
  assert.equal(call.saveFailed.value, false)
})

test('응답을 놓친 사이 서버에서 끝난 세션이면 통화를 끝낸다', async (t) => {
  const { call, next } = await startCall(t, (url) => {
    if (url.endsWith('/video-letters')) {
      return fail(409, 'INVALID_STATUS')
    }
    return ok({ status: 'DONE' })
  })
  await next()
  assert.equal(call.phase.value, 'stopped')
})

test('무응답이 5번 이어질 때만 통화를 끝낸다', async (t) => {
  const reasons = ['NO_FACE', 'NO_RESPONSE', 'SPEECH_MISMATCH', ...Array(5).fill('NO_RESPONSE')]
  let index = 0
  const { call, calls, next } = await startCall(t, (url) =>
    url.endsWith('/video-letters') ? attempt(reasons[index++] ?? '') : ok({ status: 'DONE' }),
  )
  for (let i = 0; i < 7; i += 1) {
    await next()
  }
  assert.equal(call.phase.value, 'calling')
  await next()
  assert.equal(call.phase.value, 'finished')
  assert.equal(call.ending.value, 'AWAY')
  assert.equal(calls.filter((url) => url.endsWith('/finish')).length, 1)
})
