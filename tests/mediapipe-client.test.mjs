import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  calibrateNeutralBaseline,
  classifyBlendshapes,
  isRestingNeutralFrame,
} from '../src/mediapipe/client/emotionClassifier.js'
import { createSessionTracker } from '../src/mediapipe/client/eyeContactTracker.js'
import { useVideoLetterAi } from '../src/mediapipe/client/useVideoLetterAi.js'

test('emotionClassifier calibrates non-HAPPY emotions and detects resting neutral frames', () => {
  assert.equal(isRestingNeutralFrame([]), true)
  assert.equal(isRestingNeutralFrame([{ categoryName: 'mouthSmileLeft', score: 0.7 }, { categoryName: 'mouthSmileRight', score: 0.7 }]), false)

  const baseline = calibrateNeutralBaseline([
    [{ categoryName: 'mouthSmileLeft', score: 0.5 }, { categoryName: 'mouthSmileRight', score: 0.5 }],
  ])
  assert.equal(baseline.mouthSmileLeft, 0.25)

  const sad = classifyBlendshapes([
    { categoryName: 'mouthFrownLeft', score: 0.6 },
    { categoryName: 'mouthFrownRight', score: 0.6 },
    { categoryName: 'browInnerUp', score: 0.5 },
  ])
  assert.equal(sad.detectedEmotion, 'SAD')
})

test('eyeContactTracker passes expression at 0.50 confidence threshold', () => {
  const tracker = createSessionTracker({ targetEmotion: 'HAPPY' })
  const smileShapes = [
    { categoryName: 'mouthSmileLeft', score: 0.6 },
    { categoryName: 'mouthSmileRight', score: 0.6 },
  ]
  for (let t = 0; t <= 1200; t += 100) {
    tracker.pushFrame({
      timestampMs: t,
      faceDetected: true,
      blendshapes: smileShapes,
      landmarks: null,
      speechDetected: t >= 300,
    })
  }
  const summary = tracker.summarize({ audioDetected: true })
  assert.equal(summary.isExpressionOk, true)
  assert.ok(summary.peakConfidence >= 0.5)
})

test('useVideoLetterAi records only audio tracks even if given a video+audio stream (NF1305)', async () => {
  const origMediaStream = globalThis.MediaStream
  const origMediaRecorder = globalThis.MediaRecorder
  const origRaf = globalThis.requestAnimationFrame
  const origCancelRaf = globalThis.cancelAnimationFrame
  const origPerf = globalThis.performance

  const audioTrack = { kind: 'audio', id: 'a1' }
  const videoTrack = { kind: 'video', id: 'v1' }
  const recordedStreams = []

  class FakeMediaStream {
    constructor(tracks = []) {
      this._tracks = tracks
    }
    getTracks() {
      return this._tracks
    }
    getAudioTracks() {
      return this._tracks.filter((t) => t.kind === 'audio')
    }
    getVideoTracks() {
      return this._tracks.filter((t) => t.kind === 'video')
    }
  }

  class FakeMediaRecorder {
    constructor(stream) {
      recordedStreams.push(stream)
      this.state = 'inactive'
      this.mimeType = 'audio/webm'
      this.ondataavailable = null
      this.onstop = null
    }
    start() {
      this.state = 'recording'
    }
    stop() {
      this.state = 'inactive'
      if (this.onstop) this.onstop()
    }
  }

  globalThis.MediaStream = FakeMediaStream
  globalThis.MediaRecorder = FakeMediaRecorder
  globalThis.requestAnimationFrame = () => 1
  globalThis.cancelAnimationFrame = () => {}
  if (!globalThis.performance) globalThis.performance = { now: () => 0 }

  try {
    const ai = useVideoLetterAi()
    const combinedStream = new FakeMediaStream([videoTrack, audioTrack])
    const fakeLandmarker = {
      detectForVideo: () => ({ faceLandmarks: [], faceBlendshapes: [] }),
    }
    await ai.startHandsFreeSession({
      videoElement: { readyState: 0, currentTime: 0 },
      audioStream: combinedStream,
      landmarker: fakeLandmarker,
    })
    await ai.stopCall()

    assert.equal(recordedStreams.length, 1)
    assert.deepEqual(recordedStreams[0].getAudioTracks(), [audioTrack])
    assert.deepEqual(recordedStreams[0].getVideoTracks(), [])
  } finally {
    globalThis.MediaStream = origMediaStream
    globalThis.MediaRecorder = origMediaRecorder
    globalThis.requestAnimationFrame = origRaf
    globalThis.cancelAnimationFrame = origCancelRaf
    globalThis.performance = origPerf
  }
})
