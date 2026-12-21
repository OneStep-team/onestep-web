<!--
  장소별(놀이터·빵집) 반응 SVG 파티클 & 포커스 링 & 힌트 전구.
  디자인 원칙상 유니코드 이모지를 쓰지 않고 순수 SVG 로만 그린다.
-->
<script setup lang="ts">
import gsap from 'gsap'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'

import type { PlaceCode } from '@/types/topic'

export type ParticleState =
  | 'entering'
  | 'welcome'
  | 'idle'
  | 'reveal'
  | 'correct'
  | 'correct-final'
  | 'retry'
  | 'unknown'
  | 'closing'
  | 'done'

const props = withDefaults(
  defineProps<{
    place: PlaceCode | null
    motionState: ParticleState
    motionNonce?: number
  }>(),
  { motionNonce: 0 },
)

const root = ref<HTMLElement | null>(null)
const isBakery = computed(() => props.place === 'BAKERY')
const showWelcomePlayground = computed(
  () => !isBakery.value && props.motionState === 'welcome',
)
const showWelcomeBakery = computed(() => isBakery.value && props.motionState === 'welcome')
const showCorrect = computed(
  () =>
    props.motionState === 'correct' ||
    props.motionState === 'correct-final' ||
    props.motionState === 'done',
)
const showFinalHearts = computed(
  () => props.motionState === 'correct-final' || props.motionState === 'done' || isBakery.value,
)
const showRetryThink = computed(() => props.motionState === 'retry')
const showUnknownBulb = computed(() => props.motionState === 'unknown')

const reducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

let ctx: gsap.Context | null = null

const PLAYGROUND_BUBBLES = [
  { left: '6%', top: '52%', size: 22 },
  { left: '16%', top: '26%', size: 16 },
  { left: '84%', top: '44%', size: 24 },
  { left: '92%', top: '24%', size: 15 },
  { left: '76%', top: '16%', size: 12 },
]

const CORRECT_ITEMS = [
  { id: 'c1', kind: 'star', x: -126, y: -116, rot: -22, size: 28, color: '#ffd04d', delay: 0 },
  { id: 'c2', kind: 'clover', x: -158, y: -44, rot: 18, size: 24, color: '#4eb878', delay: 0.05 },
  { id: 'c3', kind: 'bubble', x: -102, y: -154, rot: 0, size: 22, color: '#9ee6ff', delay: 0.08 },
  { id: 'c4', kind: 'heart', x: 122, y: -118, rot: 16, size: 26, color: '#ff8a9e', delay: 0.03 },
  { id: 'c5', kind: 'star', x: 156, y: -46, rot: 20, size: 22, color: '#ffe066', delay: 0.06 },
  { id: 'c6', kind: 'clover', x: 108, y: -156, rot: -14, size: 21, color: '#66cc88', delay: 0.1 },
  { id: 'c7', kind: 'bubble', x: 168, y: 12, rot: 0, size: 19, color: '#c4f1ff', delay: 0.07 },
  { id: 'c8', kind: 'star', x: -140, y: 16, rot: -18, size: 20, color: '#ffcf54', delay: 0.09 },
  { id: 'c9', kind: 'heart', x: -64, y: -172, rot: -12, size: 20, color: '#ff9fb0', delay: 0.12 },
  { id: 'c10', kind: 'spark', x: 68, y: -168, rot: 12, size: 22, color: '#ffd966', delay: 0.04 },
]

function clearAnims() {
  ctx?.revert()
  ctx = null
}

async function runAnimations() {
  clearAnims()
  await nextTick()
  const el = root.value
  if (!el || reducedMotion()) {
    return
  }

  const scale = Math.min(1.75, Math.max(0.8, (el.clientWidth || 280) / 260))

  ctx = gsap.context(() => {
    if (showWelcomePlayground.value) {
      el.querySelectorAll<HTMLElement>('.sp__bubble-idle').forEach((node, i) => {
        gsap.fromTo(
          node,
          { y: 16 * scale, x: 0, opacity: 0, scale: 0.72 },
          {
            y: (-48 - (i % 3) * 14) * scale,
            x: (i % 2 === 0 ? -10 : 12) * scale,
            opacity: 0.92,
            scale: 1.05,
            duration: 2.3 + (i % 3) * 0.45,
            delay: i * 0.36,
            repeat: -1,
            ease: 'sine.inOut',
            yoyo: false,
            onRepeat() {
              gsap.set(node, { y: 16 * scale, opacity: 0, scale: 0.72 })
            },
          },
        )
        gsap.to(node, {
          opacity: 0,
          duration: 0.55,
          delay: i * 0.36 + 1.7 + (i % 3) * 0.35,
          repeat: -1,
          repeatDelay: 1.75 + (i % 3) * 0.1,
        })
      })
      el.querySelectorAll<HTMLElement>('.sp__welcome-star').forEach((node, i) => {
        gsap.fromTo(
          node,
          { scale: 0.75, opacity: 0.55, rotation: -10 },
          {
            scale: 1.15,
            opacity: 1,
            rotation: 12,
            duration: 1.1 + i * 0.2,
            repeat: -1,
            yoyo: true,
            ease: 'sine.inOut',
          },
        )
      })
    }

    if (showWelcomeBakery.value) {
      el.querySelectorAll<HTMLElement>('.sp__steam').forEach((node, i) => {
        gsap.fromTo(
          node,
          { y: 18 * scale, opacity: 0, scaleY: 0.7 },
          {
            y: -46 * scale,
            opacity: 0.78,
            scaleY: 1.12,
            duration: 2.1,
            delay: i * 0.55,
            repeat: -1,
            ease: 'power1.out',
          },
        )
        gsap.to(node, {
          opacity: 0,
          duration: 0.7,
          delay: i * 0.55 + 1.35,
          repeat: -1,
          repeatDelay: 1.4,
        })
      })
      el.querySelectorAll<HTMLElement>('.sp__welcome-star').forEach((node, i) => {
        gsap.fromTo(
          node,
          { scale: 0.7, opacity: 0.45 },
          {
            scale: 1.15,
            opacity: 1,
            duration: 1.25 + i * 0.22,
            repeat: -1,
            yoyo: true,
            ease: 'sine.inOut',
          },
        )
      })
    }

    if (showCorrect.value) {
      const items = el.querySelectorAll<HTMLElement>('.sp__burst')
      items.forEach((node, i) => {
        const spec = CORRECT_ITEMS[i]
        if (!spec) {
          return
        }
        gsap.fromTo(
          node,
          { x: 0, y: -24 * scale, scale: 0.2, opacity: 0, rotation: 0 },
          {
            x: spec.x * scale,
            y: spec.y * scale,
            scale: 1.05,
            opacity: 1,
            rotation: spec.rot,
            duration: 0.62,
            delay: spec.delay,
            ease: 'back.out(1.7)',
          },
        )
        gsap.to(node, {
          y: (spec.y - 28) * scale,
          opacity: 0,
          scale: 0.85,
          duration: 0.68,
          delay: spec.delay + 0.68,
          ease: 'power1.in',
        })
      })
      const ring = el.querySelector<HTMLElement>('.sp__celebrate-ring')
      if (ring) {
        gsap.fromTo(
          ring,
          { scale: 0.72, opacity: 0.75 },
          { scale: 1.28, opacity: 0, duration: 0.95, ease: 'power2.out' },
        )
      }
    }

    if (showRetryThink.value) {
      const dot1 = el.querySelector<SVGGraphicsElement>('.sp__think-dot1')
      const dot2 = el.querySelector<SVGGraphicsElement>('.sp__think-dot2')
      const cloud = el.querySelector<SVGGraphicsElement>('.sp__think-cloud')
      const loop = el.querySelector<SVGGraphicsElement>('.sp__think-loop')
      const q = el.querySelector<SVGGraphicsElement>('.sp__think-q')
      const spark = el.querySelector<SVGGraphicsElement>('.sp__think-spark')

      if (dot1) {
        gsap.fromTo(
          dot1,
          { scale: 0, opacity: 0, transformOrigin: 'center' },
          { scale: 1, opacity: 1, duration: 0.24, ease: 'back.out(2.2)' },
        )
      }
      if (dot2) {
        gsap.fromTo(
          dot2,
          { scale: 0, opacity: 0, transformOrigin: 'center' },
          { scale: 1, opacity: 1, duration: 0.24, delay: 0.1, ease: 'back.out(2.2)' },
        )
      }
      if (cloud) {
        gsap.fromTo(
          cloud,
          { scale: 0.35, opacity: 0, y: 12, transformOrigin: '25% 80%' },
          { scale: 1, opacity: 1, y: 0, duration: 0.42, delay: 0.18, ease: 'back.out(1.75)' },
        )
        gsap.to(cloud, {
          y: -6,
          duration: 1.45,
          delay: 0.62,
          repeat: -1,
          yoyo: true,
          ease: 'sine.inOut',
        })
      }
      if (loop) {
        gsap.fromTo(
          loop,
          { rotation: -210, opacity: 0, svgOrigin: '100 50' },
          { rotation: 0, opacity: 1, duration: 0.62, delay: 0.28, ease: 'power2.out' },
        )
        gsap.to(loop, {
          rotation: 12,
          duration: 1.35,
          delay: 0.95,
          repeat: -1,
          yoyo: true,
          ease: 'sine.inOut',
        })
      }
      if (q) {
        gsap.fromTo(
          q,
          { scale: 0.6, rotation: -16, svgOrigin: '100 50' },
          { scale: 1, rotation: -6, duration: 0.38, delay: 0.34, ease: 'back.out(1.8)' },
        )
        gsap.to(q, {
          rotation: 8,
          duration: 1.45,
          delay: 0.75,
          repeat: -1,
          yoyo: true,
          ease: 'sine.inOut',
        })
      }
      if (spark) {
        gsap.fromTo(
          spark,
          { scale: 0.7, opacity: 0.5, transformOrigin: 'center' },
          {
            scale: 1.15,
            opacity: 1,
            duration: 1.05,
            delay: 0.35,
            repeat: -1,
            yoyo: true,
            ease: 'sine.inOut',
          },
        )
      }
    }

    if (showUnknownBulb.value) {
      const bulb = el.querySelector<HTMLElement>('.sp__bulb')
      if (bulb) {
        gsap.fromTo(
          bulb,
          { scale: 0.3, y: 18 * scale, opacity: 0, rotation: -12 },
          {
            scale: 1,
            y: 0,
            opacity: 1,
            rotation: 4,
            duration: 0.48,
            ease: 'back.out(1.9)',
          },
        )
        gsap.to(bulb, {
          y: -5 * scale,
          rotation: -3,
          duration: 1.1,
          delay: 0.5,
          repeat: -1,
          yoyo: true,
          ease: 'sine.inOut',
        })
      }
    }
  }, el)
}

watch(
  () => [props.place, props.motionState, props.motionNonce],
  () => {
    void runAnimations()
  },
)

onMounted(() => {
  void runAnimations()
})

onBeforeUnmount(clearAnims)
</script>

<template>
  <div ref="root" class="sp" aria-hidden="true">
    <!-- 놀이터 웰컴: 둥실 떠오르는 비눗방울 + 반짝이 별 -->
    <template v-if="showWelcomePlayground">
      <span
        v-for="(b, idx) in PLAYGROUND_BUBBLES"
        :key="idx"
        class="sp__bubble-idle"
        :style="{ left: b.left, top: b.top, '--size': b.size }"
      />
      <span class="sp__welcome-star" style="left: 10%; top: 18%; --size: 22">
        <svg viewBox="0 0 24 24" fill="#ffd04d" stroke="#fff" stroke-width="1.4">
          <path d="M12 2.5l2.7 5.8 6.3.7-4.7 4.4 1.3 6.2L12 16.5l-5.6 3.1 1.3-6.2L3 9l6.3-.7L12 2.5z" />
        </svg>
      </span>
      <span class="sp__welcome-star" style="right: 10%; top: 16%; --size: 18">
        <svg viewBox="0 0 24 24" fill="#ffe066" stroke="#fff" stroke-width="1.4">
          <path d="M12 2.5l2.7 5.8 6.3.7-4.7 4.4 1.3 6.2L12 16.5l-5.6 3.1 1.3-6.2L3 9l6.3-.7L12 2.5z" />
        </svg>
      </span>
    </template>

    <!-- 빵집 웰컴: 따끈한 빵에서 피어오르는 모락모락 김 + 반짝이 -->
    <template v-if="showWelcomeBakery">
      <svg
        v-for="idx in 3"
        :key="idx"
        class="sp__steam"
        :style="{ left: `${36 + idx * 10}%` }"
        viewBox="0 0 20 48"
        fill="none"
      >
        <path
          d="M10 44c-5-8 5-14 0-22s5-12 0-18"
          stroke="rgba(255,250,235,0.92)"
          stroke-width="3.2"
          stroke-linecap="round"
        />
      </svg>
      <span class="sp__welcome-star" style="left: 12%; top: 24%; --size: 20">
        <svg viewBox="0 0 24 24" fill="#ffe066" stroke="#fff" stroke-width="1.4">
          <path d="M12 2.5l2.4 6.6L21 11.5l-6.6 2.4L12 20.5l-2.4-6.6L3 11.5l6.6-2.4L12 2.5z" />
        </svg>
      </span>
      <span class="sp__welcome-star" style="right: 12%; top: 20%; --size: 16">
        <svg viewBox="0 0 24 24" fill="#ffd04d" stroke="#fff" stroke-width="1.4">
          <path d="M12 2.5l2.4 6.6L21 11.5l-6.6 2.4L12 20.5l-2.4-6.6L3 11.5l6.6-2.4L12 2.5z" />
        </svg>
      </span>
    </template>

    <!-- 정답 / 완료: 별·클로버·비눗방울·하트 SVG 파티클 -->
    <template v-if="showCorrect">
      <span
        class="sp__celebrate-ring"
        :class="{ 'sp__celebrate-ring--bakery': isBakery }"
      />
      <span
        v-for="item in CORRECT_ITEMS"
        :key="`${item.id}-${motionNonce}`"
        class="sp__burst"
        :style="{ '--size': item.size }"
      >
        <svg
          v-if="item.kind === 'star'"
          viewBox="0 0 24 24"
          :fill="item.color"
          stroke="#fff"
          stroke-width="1.3"
          stroke-linejoin="round"
        >
          <path d="M12 2.5l2.7 5.8 6.3.7-4.7 4.4 1.3 6.2L12 16.5l-5.6 3.1 1.3-6.2L3 9l6.3-.7L12 2.5z" />
        </svg>
        <svg
          v-else-if="item.kind === 'clover' && !isBakery"
          viewBox="0 0 24 24"
          :fill="item.color"
          stroke="#fff"
          stroke-width="1.2"
        >
          <circle cx="8.5" cy="8.5" r="4.2" />
          <circle cx="15.5" cy="8.5" r="4.2" />
          <circle cx="8.5" cy="15.5" r="4.2" />
          <circle cx="15.5" cy="15.5" r="4.2" />
          <circle cx="12" cy="12" r="2.2" fill="#e8ffea" stroke="none" />
        </svg>
        <svg
          v-else-if="item.kind === 'clover' && isBakery"
          viewBox="0 0 24 24"
          fill="#ffcf6e"
          stroke="#fff"
          stroke-width="1.2"
        >
          <path d="M12 2.5l2.4 6.6L21 11.5l-6.6 2.4L12 20.5l-2.4-6.6L3 11.5l6.6-2.4L12 2.5z" />
        </svg>
        <svg
          v-else-if="item.kind === 'heart' && showFinalHearts"
          viewBox="0 0 24 24"
          :fill="item.color"
          stroke="#fff"
          stroke-width="1.3"
        >
          <path d="M12 20.4s-7.5-4.7-9.2-9C1.5 8 3.6 4.8 7 4.8c1.9 0 3.5 1 5 2.7 1.5-1.7 3.1-2.7 5-2.7 3.4 0 5.5 3.2 4.2 6.6-1.7 4.3-9.2 9-9.2 9z" />
        </svg>
        <svg
          v-else-if="item.kind === 'spark'"
          viewBox="0 0 24 24"
          :fill="item.color"
          stroke="#fff"
          stroke-width="1.2"
        >
          <path d="M12 2l2.3 7.2L22 12l-7.7 2.8L12 22l-2.3-7.2L2 12l7.7-2.8L12 2z" />
        </svg>
        <span v-else-if="!isBakery" class="sp__bubble-pop" />
        <svg
          v-else
          viewBox="0 0 24 24"
          fill="#ff9eb2"
          stroke="#fff"
          stroke-width="1.2"
        >
          <path d="M12 20.4s-7.5-4.7-9.2-9C1.5 8 3.6 4.8 7 4.8c1.9 0 3.5 1 5 2.7 1.5-1.7 3.1-2.7 5-2.7 3.4 0 5.5 3.2 4.2 6.6-1.7 4.3-9.2 9-9.2 9z" />
        </svg>
      </span>
    </template>

    <!-- 오답(RETRY): "음? 다시 한번 생각해 보자!" 생각 구름 + 되짚기 화살표 -->
    <div
      v-if="showRetryThink"
      :key="`think-${motionNonce}`"
      class="sp__think"
      :class="{ 'sp__think--bakery': isBakery }"
    >
      <svg viewBox="0 0 164 128" width="100%" height="100%" fill="none">
        <circle
          class="sp__think-dot1"
          cx="18"
          cy="110"
          r="6.5"
          fill="#fffef6"
          :stroke="isBakery ? '#f0aa4b' : '#f2bd3f'"
          stroke-width="3"
        />
        <circle
          class="sp__think-dot2"
          cx="37"
          cy="91"
          r="10.5"
          fill="#fffef6"
          :stroke="isBakery ? '#f0aa4b' : '#f2bd3f'"
          stroke-width="3.2"
        />
        <g class="sp__think-cloud">
          <path
            d="M64 84 C47 84 39 71 42 57 C36 45 43 29 58 26 C65 13 84 9 98 16 C111 9 131 13 137 28 C153 31 160 48 153 62 C152 76 139 85 125 84 C117 91 102 92 92 86 C82 91 71 90 64 84 Z"
            fill="#fffef6"
            :stroke="isBakery ? '#f0aa4b' : '#f2bd3f'"
            stroke-width="3.2"
            stroke-linejoin="round"
          />
          <g class="sp__think-core">
            <circle cx="100" cy="50" r="29" fill="#fff5cf" />
            <g class="sp__think-loop">
              <path
                d="M116.3 33.7 A23 23 0 1 1 83.7 33.7"
                stroke="#e69510"
                stroke-width="4.6"
                stroke-linecap="round"
              />
              <path
                d="M74.5 34.5 L84.5 32.5 L83.5 42.5"
                stroke="#e69510"
                stroke-width="4.6"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
            </g>
            <g class="sp__think-q">
              <path
                d="M93.5 42.5 C93.5 37.5 106.5 37.5 106.5 43.2 C106.5 47.4 100 48.2 100 53.2"
                stroke="#6b4308"
                stroke-width="4.8"
                stroke-linecap="round"
              />
              <circle cx="100" cy="61" r="3" fill="#6b4308" />
            </g>
          </g>
        </g>
        <g class="sp__think-spark">
          <path
            d="M148 10 L150 15.5 L155.5 17.5 L150 19.5 L148 25 L146 19.5 L140.5 17.5 L146 15.5 Z"
            fill="#ffd04d"
            stroke="#fff"
            stroke-width="1"
            stroke-linejoin="round"
          />
          <path
            d="M137 4 L138.2 7.2 L141.4 8.4 L138.2 9.6 L137 12.8 L135.8 9.6 L132.6 8.4 L135.8 7.2 Z"
            fill="#ffe27a"
          />
        </g>
      </svg>
    </div>

    <!-- 잘 모르겠음(UNKNOWN): 안심 힌트 전구 배지 -->
    <span v-if="showUnknownBulb" class="sp__bulb">
      <svg viewBox="0 0 24 24" fill="#fff5c0" stroke="#c88400" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M9 18h6M10 21h4" />
        <path d="M12 3a6.5 6.5 0 0 0-3.8 11.8c.6.5 1 1.2 1 2V17h5.6v-.2c0-.8.4-1.5 1-2A6.5 6.5 0 0 0 12 3z" />
      </svg>
    </span>
  </div>
</template>

<style scoped lang="scss">
@use '@/assets/styles/variables' as *;

.sp {
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: 4;
}

.sp__bubble-idle {
  position: absolute;
  width: calc(var(--rig-w, 280px) * var(--size, 18) / 260);
  height: calc(var(--rig-w, 280px) * var(--size, 18) / 260);
  border-radius: 50%;
  background: radial-gradient(
    circle at 32% 28%,
    rgb(255 255 255 / 92%) 0%,
    rgb(186 238 255 / 45%) 42%,
    rgb(218 198 255 / 28%) 78%,
    rgb(255 255 255 / 65%) 100%
  );
  border: 1.5px solid rgb(255 255 255 / 80%);
  box-shadow: 0 2px 10px rgb(120 205 255 / 28%);
}

.sp__bubble-pop {
  display: block;
  width: 100%;
  height: 100%;
  border-radius: 50%;
  background: radial-gradient(
    circle at 30% 28%,
    rgb(255 255 255 / 95%) 0%,
    rgb(160 232 255 / 55%) 46%,
    rgb(255 215 245 / 35%) 82%,
    rgb(255 255 255 / 72%) 100%
  );
  border: 1.5px solid rgb(255 255 255 / 88%);
}

.sp__steam {
  position: absolute;
  bottom: 24%;
  width: calc(var(--rig-w, 280px) * 0.085);
  height: calc(var(--rig-w, 280px) * 0.2);
  filter: drop-shadow(0 0 6px rgb(255 248 220 / 55%));
}

.sp__welcome-star {
  position: absolute;
  width: calc(var(--rig-w, 280px) * var(--size, 20) / 260);
  height: calc(var(--rig-w, 280px) * var(--size, 20) / 260);
  filter: drop-shadow(0 2px 8px rgb(255 210 70 / 45%));

  svg {
    display: block;
    width: 100%;
    height: 100%;
  }
}

.sp__burst {
  position: absolute;
  left: 50%;
  top: 44%;
  width: calc(var(--rig-w, 280px) * var(--size, 22) / 260);
  height: calc(var(--rig-w, 280px) * var(--size, 22) / 260);
  transform: translate(-50%, -50%);
  filter: drop-shadow(0 3px 8px rgb(0 0 0 / 14%));

  svg {
    display: block;
    width: 100%;
    height: 100%;
  }
}

.sp__celebrate-ring {
  position: absolute;
  left: 50%;
  top: 42%;
  width: calc(var(--rig-w, 280px) * 0.96);
  height: calc(var(--rig-w, 280px) * 0.96);
  margin-left: calc(var(--rig-w, 280px) * -0.48);
  margin-top: calc(var(--rig-w, 280px) * -0.48);
  border-radius: 50%;
  border: 3px solid rgb(126 218 156 / 75%);
  background: radial-gradient(circle, rgb(255 245 186 / 32%) 0%, transparent 70%);

  &--bakery {
    border-color: rgb(255 212 108 / 82%);
    background: radial-gradient(circle, rgb(255 232 168 / 38%) 0%, transparent 70%);
  }
}

.sp__think {
  position: absolute;
  top: 0%;
  right: -20%;
  width: calc(var(--rig-w, 280px) * 0.48);
  aspect-ratio: 164 / 128;
  filter: drop-shadow(0 8px 18px rgb(86 58 12 / 18%));

  svg {
    display: block;
    width: 100%;
    height: 100%;
    overflow: visible;
  }

  @media (max-width: #{$bp-tablet - 1px}) {
    top: -4%;
    right: -13%;
    width: calc(var(--rig-w, 280px) * 0.42);
  }
}

.sp__bulb {
  position: absolute;
  top: 10%;
  right: -10%;
  width: calc(var(--rig-w, 280px) * 0.2);
  height: calc(var(--rig-w, 280px) * 0.2);
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: #fff9db;
  border: 2.5px solid #ffd04d;
  box-shadow:
    0 0 22px rgb(255 208 77 / 72%),
    0 6px 14px rgb(0 0 0 / 12%);

  svg {
    width: 56%;
    height: 56%;
  }
}
</style>
