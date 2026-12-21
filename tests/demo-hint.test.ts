import assert from 'node:assert/strict'
import { test } from 'node:test'

import { respondDemo } from '../src/api/demo/index.ts'
import type { GameAnswerResponse, GameStartResponse } from '../src/types/game.ts'

test('demo answer gives soft verbal hint on 1st wrong and strong hint + highlight on 2nd wrong', async () => {
  const started = await respondDemo<GameStartResponse>({
    method: 'POST',
    url: '/game/sessions',
    data: { childId: 1, placeId: 1 },
  })
  assert.equal(started.turn.turnNo, 1)

  // Playground turn 1: choiceIndex 2 is distractor ("슬퍼 보여"), 1 is correct ("기뻐 보여")
  const firstWrong = await respondDemo<GameAnswerResponse>({
    method: 'POST',
    url: `/game/sessions/${started.sessionId}/answers`,
    data: { turnNo: 1, choiceIndex: 2, responseLatencyMs: 500 },
  })
  assert.equal(firstWrong.result, 'RETRY')
  assert.equal(firstWrong.highlightCorrectChoice, false)
  assert.equal(firstWrong.correctChoiceIndex, undefined)
  assert.ok(firstWrong.npcReaction && firstWrong.npcReaction.length > 0)
  assert.ok(!firstWrong.npcReaction.includes('기뻐'))
  assert.ok(!firstWrong.npcReaction.includes('웃고'))

  const secondWrong = await respondDemo<GameAnswerResponse>({
    method: 'POST',
    url: `/game/sessions/${started.sessionId}/answers`,
    data: { turnNo: 1, choiceIndex: 2, responseLatencyMs: 500 },
  })
  assert.equal(secondWrong.result, 'RETRY')
  assert.equal(secondWrong.highlightCorrectChoice, true)
  assert.equal(secondWrong.correctChoiceIndex, 1)
  assert.ok(secondWrong.npcReaction && secondWrong.npcReaction.includes('웃고'))
})
