<!--
  시안 C 하이브리드용 2계층(몸통 + 감정 머리) 상반신 리깅 캐릭터.
  - 민수(npc_minsu)·지유(npc_jiyu)는 전신 일러스트(npc-*.webp)의 상반신과 감정 얼굴(faces/*.webp)을
    목선 기준으로 정밀 결합해 팔·몸통·빵·손까지 자연스럽게 보이고, 머리와 몸통이 따로 숨 쉬고 움직인다.
  - 표정이 바뀔 때는 머리 레이어의 두 장을 크로스페이드해서 깜빡임 없이 부드럽게 전환한다.
-->
<script setup lang="ts">
import gsap from 'gsap'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'

import jiyuBodyUrl from '@/assets/images/character/npc-jiyu.webp'
import minsuBodyUrl from '@/assets/images/character/npc-minsu.webp'
import StageParticles, { type ParticleState } from '@/components/session/StageParticles.vue'
import { npcFace } from '@/game/npcFaces'
import { characterTint } from '@/game/village/Daylight'
import type { TimeOfDay, WeatherType } from '@/types/game'
import type { Emotion, PlaceCode } from '@/types/topic'

export type NpcMotionState = ParticleState

const props = withDefaults(
  defineProps<{
    modelKey: string | null
    place: PlaceCode | null
    emotion: Emotion | null
    name: string
    motionState: NpcMotionState
    motionNonce?: number
    weather?: WeatherType
    timeOfDay?: TimeOfDay
  }>(),
  { motionNonce: 0, weather: 'SUNNY', timeOfDay: 'DAY' },
)

const atmosphereFilter = computed(() => {
  const { stageFilter } = characterTint(props.weather, props.timeOfDay)
  const shadow =
    props.timeOfDay === 'NIGHT'
      ? 'drop-shadow(0 14px 28px rgb(8 16 34 / 45%))'
      : 'drop-shadow(0 14px 26px rgb(18 42 26 / 24%))'
  return stageFilter === 'none' ? shadow : `${stageFilter} ${shadow}`
})

const isMinsu = computed(() => props.modelKey === 'npc_minsu')
const isJiyu = computed(() => props.modelKey === 'npc_jiyu')
const hasRig = computed(() => isMinsu.value || isJiyu.value)
const bodySrc = computed(() => (isMinsu.value ? minsuBodyUrl : isJiyu.value ? jiyuBodyUrl : null))

const nextFaceSrc = computed(() => npcFace(props.modelKey, props.emotion))
const currentFace = ref<string | null>(nextFaceSrc.value)
const prevFace = ref<string | null>(null)
let faceFadeTimer: number | undefined

watch(nextFaceSrc, (src) => {
  if (!src || src === currentFace.value) {
    return
  }
  window.clearTimeout(faceFadeTimer)
  prevFace.value = currentFace.value
  currentFace.value = src
  faceFadeTimer = window.setTimeout(() => {
    prevFace.value = null
  }, 280)
})

const characterEl = ref<HTMLElement | null>(null)
const bodyEl = ref<HTMLElement | null>(null)
const headIdleEl = ref<HTMLElement | null>(null)
const headEl = ref<HTMLElement | null>(null)

const reducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

const rigScale = () =>
  Math.min(1.55, Math.max(0.85, (characterEl.value?.clientWidth || 280) / 260))

let idleCtx: gsap.Context | null = null
let actionCtx: gsap.Context | null = null

function startIdleLoop() {
  idleCtx?.revert()
  idleCtx = null
  if (reducedMotion() || !bodyEl.value || !headIdleEl.value) {
    return
  }
  const s = rigScale()
  const bakery = isJiyu.value || props.place === 'BAKERY'
  const breathDur = bakery ? 2.6 : 2.2
  idleCtx = gsap.context(() => {
    gsap.to(bodyEl.value, {
      scaleY: 1.018,
      scaleX: 0.994,
      duration: breathDur,
      repeat: -1,
      yoyo: true,
      ease: 'sine.inOut',
    })
    // 몸통 호흡과 주기를 맞춰 턱과 목이 벌어지지 않게 한다
    gsap.to(headIdleEl.value, {
      y: -2.2 * s,
      rotation: bakery ? 1.4 : 1.7,
      duration: breathDur,
      repeat: -1,
      yoyo: true,
      ease: 'sine.inOut',
    })
  })
}

function playMotion(state: NpcMotionState) {
  actionCtx?.revert()
  actionCtx = null
  const char = characterEl.value
  const head = headEl.value
  const body = bodyEl.value
  if (!char || reducedMotion()) {
    return
  }
  const s = rigScale()
  const bakery = isJiyu.value || props.place === 'BAKERY'

  actionCtx = gsap.context(() => {
    if (state === 'entering') {
      gsap.fromTo(
        char,
        { y: 42 * s, scale: 0.92, opacity: 0 },
        { y: 0, scale: 1, opacity: 1, duration: 0.56, ease: 'back.out(1.28)' },
      )
      return
    }

    if (state === 'welcome') {
      gsap.fromTo(
        char,
        { y: 36 * s, scale: 0.94, opacity: 0 },
        { y: 0, scale: 1, opacity: 1, duration: 0.52, ease: 'back.out(1.3)' },
      )
      if (bakery) {
        // 지유(빵집): 빵을 들고 따뜻하게 살랑살랑 인사
        gsap.to(char, {
          rotation: 2.4,
          duration: 1.15,
          delay: 0.45,
          repeat: -1,
          yoyo: true,
          ease: 'sine.inOut',
        })
        if (head) {
          gsap.to(head, {
            y: -1.5 * s,
            rotation: -3,
            duration: 1.05,
            delay: 0.45,
            repeat: -1,
            yoyo: true,
            ease: 'sine.inOut',
          })
        }
      } else {
        // 민수(놀이터): 신나게 통통 튀며 반기는 인사
        const bounce = gsap.timeline({ delay: 0.48, repeat: -1, repeatDelay: 0.55 })
        bounce
          .to(char, { y: -10 * s, scaleY: 1.04, scaleX: 0.97, duration: 0.24, ease: 'power2.out' })
          .to(char, { y: 0, scaleY: 0.96, scaleX: 1.03, duration: 0.22, ease: 'power2.in' })
          .to(char, { y: -6 * s, scaleY: 1.02, scaleX: 0.99, duration: 0.2, ease: 'power2.out' })
          .to(char, { y: 0, scaleY: 1, scaleX: 1, duration: 0.22, ease: 'power1.out' })
        if (head) {
          gsap.to(head, {
            rotation: 5,
            duration: 0.65,
            delay: 0.45,
            repeat: -1,
            yoyo: true,
            ease: 'sine.inOut',
          })
        }
      }
      return
    }

    if (state === 'reveal') {
      const emotion = props.emotion ?? 'NEUTRAL'
      if (emotion === 'SAD') {
        const tl = gsap.timeline()
        tl.to(char, { y: 3 * s, duration: 0.35, ease: 'power2.out' })
        if (head) {
          tl.to(head, { rotation: -3.2, y: 1.5 * s, duration: 0.55, ease: 'sine.inOut' }, 0).to(
            head,
            { rotation: -1.2, y: 0, duration: 0.55, ease: 'sine.inOut' },
          )
        }
      } else if (emotion === 'SURPRISED') {
        gsap
          .timeline()
          .to(char, { y: -12 * s, scale: 1.05, duration: 0.2, ease: 'power2.out' })
          .to(char, { y: 0, scale: 1, duration: 0.34, ease: 'back.out(1.6)' })
      } else if (emotion === 'ANGRY') {
        gsap
          .timeline()
          .to(char, { scale: 1.035, x: -3 * s, duration: 0.14, ease: 'power2.out' })
          .to(char, { x: 3 * s, duration: 0.12, ease: 'power1.inOut' })
          .to(char, { scale: 1, x: 0, duration: 0.28, ease: 'power2.out' })
      } else if (emotion === 'HAPPY') {
        gsap
          .timeline()
          .to(char, { y: -10 * s, scaleY: 1.03, duration: 0.22, ease: 'power2.out' })
          .to(char, { y: 0, scaleY: 1, duration: 0.3, ease: 'bounce.out' })
      } else {
        gsap
          .timeline()
          .to(char, { y: 4 * s, duration: 0.24, ease: 'power2.out' })
          .to(char, { y: 0, duration: 0.32, ease: 'power2.out' })
      }
      return
    }

    if (state === 'correct' || state === 'correct-final' || state === 'done') {
      const jump = (bakery ? -12 : -16) * s
      const tl = gsap.timeline()
      tl.to(char, { scaleY: 0.94, scaleX: 1.04, y: 3 * s, duration: 0.11, ease: 'power1.in' })
        .to(char, {
          scaleY: 1.05,
          scaleX: 0.96,
          y: jump,
          rotation: bakery ? -3.5 : 0,
          duration: 0.26,
          ease: 'power2.out',
        })
        .to(char, { scaleY: 0.96, scaleX: 1.03, y: 0, rotation: 0, duration: 0.22, ease: 'power2.in' })
        .to(char, {
          scaleY: 1.03,
          scaleX: 0.98,
          y: jump * 0.62,
          rotation: bakery ? 3.5 : 0,
          duration: 0.22,
          ease: 'power2.out',
        })
        .to(char, { scaleY: 1, scaleX: 1, y: 0, rotation: 0, duration: 0.28, ease: 'bounce.out' })
      if (head) {
        gsap
          .timeline()
          .to(head, { rotation: -5, duration: 0.18, ease: 'power1.out' })
          .to(head, { rotation: 6, duration: 0.24, ease: 'sine.inOut' })
          .to(head, { rotation: -3, duration: 0.22, ease: 'sine.inOut' })
          .to(head, { rotation: 0, duration: 0.28, ease: 'power2.out' })
      }
      return
    }

    if (state === 'retry') {
      // "음~ 다시 한번 생각해 보자!" 3박자 표현 (목 중심축 회전만 사용해 머리가 목에서 떨어지지 않게 한다)
      gsap
        .timeline()
        .to(char, { rotation: -2.5, y: 3 * s, scale: 1.03, duration: 0.42, ease: 'power2.out' })
        .to(char, { rotation: -1.8, y: 1.5 * s, scale: 1.03, duration: 0.58, ease: 'sine.inOut' })
        .to(char, { rotation: 1.8, y: -2 * s, scale: 1.015, duration: 0.38, ease: 'sine.inOut' })
        .to(char, { rotation: 0, y: 0, scale: 1, duration: 0.42, ease: 'power2.out' })
      if (head) {
        const headTl = gsap.timeline()
        headTl
          .to(head, {
            rotation: -9.5,
            y: 1.5 * s,
            duration: 0.44,
            ease: 'back.out(1.3)',
          })
          .to(head, {
            rotation: -8,
            y: 0.5 * s,
            duration: 0.56,
            ease: 'sine.inOut',
          })
          .to(head, {
            rotation: 4.5,
            y: -0.5 * s,
            duration: 0.36,
            ease: 'sine.inOut',
          })
          .to(head, {
            y: 3.5 * s,
            rotation: 0,
            duration: 0.24,
            ease: 'power2.out',
          })
          .to(head, {
            y: 0,
            duration: 0.26,
            ease: 'power2.out',
          })
          .to(head, {
            rotation: -3.2,
            duration: 0.85,
            ease: 'sine.inOut',
          })
          .to(head, {
            rotation: 2.8,
            duration: 1.7,
            repeat: -1,
            yoyo: true,
            ease: 'sine.inOut',
          })
      }
      return
    }

    if (state === 'unknown') {
      gsap
        .timeline()
        .to(char, { scale: 1.04, duration: 0.3, ease: 'power2.out' })
        .to(char, { scale: 1.02, duration: 0.55, ease: 'sine.inOut' })
      if (head) {
        gsap
          .timeline()
          .to(head, { y: 3.5 * s, rotation: 2, duration: 0.22, ease: 'power2.out' })
          .to(head, { y: -0.5 * s, rotation: 0, duration: 0.2, ease: 'power2.out' })
          .to(head, { y: 2.5 * s, rotation: -1.2, duration: 0.22, ease: 'power2.out' })
          .to(head, { y: 0, rotation: 0, duration: 0.24, ease: 'power2.out' })
      }
      return
    }

    if (state === 'closing' && body) {
      gsap.to(char, {
        y: -5 * s,
        duration: 1.35,
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
      })
    }
  })
}

watch(
  () => [props.motionState, props.motionNonce],
  () => {
    playMotion(props.motionState)
  },
)

onMounted(() => {
  startIdleLoop()
  playMotion(props.motionState)
})

onBeforeUnmount(() => {
  window.clearTimeout(faceFadeTimer)
  idleCtx?.revert()
  actionCtx?.revert()
})
</script>

<template>
  <figure
    class="npc-rig"
    :class="{
      'npc-rig--minsu': isMinsu,
      'npc-rig--jiyu': isJiyu,
      'npc-rig--fallback': !hasRig,
    }"
  >
    <StageParticles :place="place" :motion-state="motionState" :motion-nonce="motionNonce" />

    <div class="npc-rig__clip">
      <div ref="characterEl" class="npc-rig__character" :style="{ filter: atmosphereFilter }">
        <template v-if="hasRig && bodySrc">
          <!-- 몸통 레이어 (숨쉬기) -->
          <div ref="bodyEl" class="npc-rig__body-wrap">
            <img
              class="npc-rig__body"
              :class="{ 'npc-rig__body--minsu': isMinsu, 'npc-rig__body--jiyu': isJiyu }"
              :src="bodySrc"
              :alt="''"
              aria-hidden="true"
              draggable="false"
            />
          </div>

          <!-- 머리 레이어 (호흡 래퍼와 액션 래퍼 분리로 트윈 충돌 방지) -->
          <div
            ref="headIdleEl"
            class="npc-rig__head-idle"
            :class="{ 'npc-rig__head-idle--minsu': isMinsu, 'npc-rig__head-idle--jiyu': isJiyu }"
          >
            <div ref="headEl" class="npc-rig__head-wrap">
              <img
                v-if="prevFace"
                :src="prevFace"
                class="npc-rig__face npc-rig__face--leaving"
                :class="{ 'npc-rig__face--minsu': isMinsu, 'npc-rig__face--jiyu': isJiyu }"
                alt=""
                aria-hidden="true"
                draggable="false"
              />
              <img
                v-if="currentFace"
                :key="currentFace"
                :src="currentFace"
                class="npc-rig__face npc-rig__face--active"
                :class="{ 'npc-rig__face--minsu': isMinsu, 'npc-rig__face--jiyu': isJiyu }"
                :alt="`${name}의 모습`"
                draggable="false"
              />
            </div>
          </div>
        </template>

        <!-- 다른 캐릭터가 추가되었을 때의 기본 상반신 폴백 -->
        <div v-else ref="headEl" class="npc-rig__fallback-wrap">
          <img
            v-if="currentFace"
            :key="currentFace"
            :src="currentFace"
            class="npc-rig__fallback-face"
            :alt="`${name}의 모습`"
            draggable="false"
          />
        </div>
      </div>
    </div>
  </figure>
</template>

<style scoped lang="scss">
@use '@/assets/styles/variables' as *;
@use '@/assets/styles/mixins' as *;

.npc-rig {
  --rig-w: clamp(210px, min(36vw, 35dvh), 440px);

  position: relative;
  margin: 0;
  width: var(--rig-w);
  display: flex;
  justify-content: center;
  pointer-events: none;
  user-select: none;

  // 세로가 아주 짧은 노트북 화면에서도 머리/모자/생각구름이 상단 바를 가리지 않도록 비율 조정
  @media (max-height: 760px) {
    --rig-w: clamp(190px, 33dvh, 270px);
  }

  // 모바일 세로 화면에서는 화면 비율에 맞게 상반신을 시원하게 보여 준다
  @media (max-width: #{$bp-tablet - 1px}) {
    --rig-w: clamp(210px, min(72vw, 36dvh), 340px);
  }

  // 모바일 가로 화면은 상단 배지를 왼쪽으로 옮기고 선택지를 1행으로 줄여 캐릭터를 크게 보여 준다
  @include landscape-compact {
    --rig-w: clamp(148px, 47dvh, 210px);
  }
}

.npc-rig__clip {
  position: relative;
  z-index: 2;
  width: var(--rig-w);
  height: calc(var(--rig-w) * 1.18);
  // 위·좌·우는 점프/갸웃/파티클이 잘리지 않고, 아래 허리선만 대화창 뒤로 깔끔하게 정리
  clip-path: inset(-60% -60% 0% -60%);

  .npc-rig--jiyu & {
    // 지유는 빵 전체와 앞치마·두 손이 여유 있게 보이도록 조금 더 길게 노출
    height: calc(var(--rig-w) * 1.24);
  }

  .npc-rig--fallback & {
    height: var(--rig-w);
  }
}

.npc-rig__character {
  position: relative;
  width: 100%;
  height: 100%;
  transform-origin: 50% 94%;
  filter: drop-shadow(0 14px 26px rgb(18 42 26 / 24%));
  transition: filter 0.55s ease;
  will-change: transform;

  @include reduced-motion {
    transition: none;
  }
}

.npc-rig__body-wrap {
  position: absolute;
  inset: 0;
  transform-origin: 50% 94%;
  will-change: transform;
}

.npc-rig__body {
  position: absolute;
  left: 0;
  top: 0;
  width: 100%;
  height: auto;
  max-width: none;

  // 민수: 목 전체(55.2%)부터 스웨터·양팔·손까지 유지해 고개가 움직여도 목이 끊기지 않는다
  &--minsu {
    clip-path: inset(55.2% 0 0 0);
  }

  // 지유: 양 갈래 머리와 턱 끝 조각을 제외하고 목(56.8%)·앞치마 끈·흰 소매·빵·손만 유지한다
  &--jiyu {
    clip-path: polygon(
      42% 56.8%,
      58% 56.8%,
      66% 58%,
      73% 59%,
      76% 60.5%,
      100% 60.5%,
      100% 100%,
      0% 100%,
      0% 60.5%,
      29.5% 60.5%,
      33% 59%,
      38% 58%
    );
  }
}

.npc-rig__head-idle {
  position: absolute;
  will-change: transform;

  &--minsu {
    width: 99.3%;
    aspect-ratio: 1;
    left: 0.35%;
    top: calc(var(--rig-w) * -0.02);
    transform-origin: 50% 87.5%;
  }

  &--jiyu {
    width: 99.8%;
    aspect-ratio: 1;
    left: 0.1%;
    top: calc(var(--rig-w) * 0.018);
    transform-origin: 50% 84%;
  }
}

.npc-rig__head-wrap {
  position: relative;
  width: 100%;
  height: 100%;
  transform-origin: inherit;
  will-change: transform;
}

.npc-rig__face {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  max-width: none;
  object-fit: contain;

  // 민수 얼굴: 턱선(87.7%)까지만 남기고 파란 스웨터 깃은 몸통 레이어에만 둔다
  &--minsu {
    clip-path: polygon(
      0% 0%,
      100% 0%,
      100% 84%,
      70% 84.5%,
      61% 86.2%,
      55% 87.3%,
      50% 87.7%,
      45% 87.3%,
      39% 86.2%,
      30% 84.5%,
      0% 84%
    );
  }

  // 지유 얼굴: 양 갈래 머리는 끝(93%)까지 남기고, 턱(84.4%) 아래 흰 소매·앞치마 끈은 완전히 제외한다
  &--jiyu {
    clip-path: polygon(
      0% 0%,
      100% 0%,
      100% 93%,
      75% 93%,
      72% 88%,
      69% 85%,
      65% 82.8%,
      57% 84.1%,
      50% 84.4%,
      43% 84.1%,
      35% 82.8%,
      31.5% 85%,
      29% 88%,
      25% 93%,
      0% 93%
    );
  }

  &--active {
    animation: face-in 0.26s ease both;
  }

  &--leaving {
    animation: face-out 0.26s ease both;
  }
}

.npc-rig__fallback-wrap {
  position: relative;
  width: 100%;
  height: 100%;
  display: flex;
  align-items: flex-end;
  justify-content: center;
}

.npc-rig__fallback-face {
  width: 96%;
  height: 96%;
  object-fit: contain;
}

@keyframes face-in {
  from {
    opacity: 0;
  }

  to {
    opacity: 1;
  }
}

@keyframes face-out {
  from {
    opacity: 1;
  }

  to {
    opacity: 0;
  }
}

@include reduced-motion {
  .npc-rig__face--active,
  .npc-rig__face--leaving {
    animation: none;
  }
}
</style>
