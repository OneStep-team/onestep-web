<!--
  시작 화면 (시안 1번 모바일, 7번 PC). 요구사항 문서에는 없고 시안에만 있는 화면이다.
  배경(가로·세로 두 장)과 아이(투명 PNG)를 따로 두고, 아이 크기와 위치를 화면 비율에 맞춰 코드로 정한다.
  - 마을에 들어가기: 로그인 전이면 로그인, 로그인 후면 프로필 선택
  - 보호자 버튼은 두지 않는다. 마을에 들어가면 프로필 선택에서 아이와 보호자를 고른다
  - 로그인: 로그인 후에는 같은 자리에 로그아웃을 둔다 (서버 API 없이 토큰만 지운다)
-->
<script setup lang="ts">
import { ArrowRight } from 'lucide-vue-next'
import { useRouter } from 'vue-router'

import clover from '@/assets/images/brand/clover.png'
import logo from '@/assets/images/brand/logo.webp'
import boy from '@/assets/images/start/boy.webp'
import { ROUTE_NAMES } from '@/constants/routes'
import { useAuthStore } from '@/stores/auth'

const router = useRouter()
const auth = useAuthStore()

function enterVillage() {
  return router.push({ name: auth.isLoggedIn ? ROUTE_NAMES.PROFILES : ROUTE_NAMES.LOGIN })
}
</script>

<template>
  <div class="start">
    <div class="start__boy">
      <img :src="boy" alt="" width="781" height="1321" />
    </div>

    <header class="start__bar">
      <img class="start__mark" :src="clover" alt="" width="44" height="42" />
      <nav class="start__nav" aria-label="계정">
        <button v-if="auth.isLoggedIn" type="button" class="start__pill" @click="auth.logout()">
          로그아웃
        </button>
        <RouterLink v-else class="start__pill" :to="{ name: ROUTE_NAMES.LOGIN }">로그인</RouterLink>
      </nav>
    </header>

    <main class="start__hero">
      <h1 class="start__logo">
        <img :src="logo" alt="Onestep 한걸음" width="590" height="196" />
      </h1>
      <p class="start__tagline">친구의 마음을 만나는 작은 마을</p>
      <button type="button" class="start__enter" @click="enterVillage">
        <span class="start__enter-label">마을에 들어가기</span>
        <span class="start__enter-arrow" aria-hidden="true">
          <ArrowRight :size="28" :stroke-width="2.4" />
        </span>
      </button>
    </main>
  </div>
</template>

<style scoped lang="scss">
@use '@/assets/styles/variables' as *;
@use '@/assets/styles/mixins' as *;

// 가로로 넓은 화면(PC, 태블릿 가로)은 시안 7번 배치: 왼쪽에 로고·버튼, 오른쪽에 아이
@mixin wide {
  @media (min-aspect-ratio: 1/1) and (min-width: 768px) {
    @content;
  }
}

.start {
  position: relative;
  isolation: isolate;
  min-height: 100dvh;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: #8ec8f6 url('@/assets/images/start/bg-mobile.jpg') center bottom / cover no-repeat;

  @include wide {
    background-image: url('@/assets/images/start/bg-wide.jpg');
    background-position: center;
  }
}

// 아이: 세로 화면은 가운데 풀밭, 넓은 화면은 오른쪽 풀밭 위에 세운다
.start__boy {
  position: absolute;
  z-index: -1;
  left: 52%;
  bottom: 17dvh;
  height: min(40dvh, 92vw);
  transform: translateX(-50%);
  pointer-events: none;

  img {
    position: relative;
    height: 100%;
    width: auto;
    animation: boy-step 1.3s ease-in-out infinite;
  }

  // 발밑 그림자. 아이가 떠 보이지 않게 풀밭에 붙인다
  &::before {
    content: '';
    position: absolute;
    left: 18%;
    right: 12%;
    bottom: -2%;
    height: 7%;
    border-radius: 50%;
    background: radial-gradient(closest-side, rgb(40 70 20 / 38%), transparent);
  }

  @include wide {
    left: auto;
    right: 11vw;
    bottom: 9dvh;
    height: min(62dvh, 40vw);
    transform: none;
  }
}

.start__bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 26px 18px 0;

  @include wide {
    padding: 28px 40px 0 48px;
  }
}

// 모바일 시안에는 왼쪽 위 클로버가 없다
.start__mark {
  visibility: hidden;
  width: 44px;
  height: auto;

  @include wide {
    visibility: visible;
  }
}

.start__nav {
  display: flex;
  gap: 12px;
}

.start__pill {
  min-width: 66px;
  height: 36px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0 16px;
  border-radius: 18px;
  background: rgb(255 255 255 / 55%);
  border: 1px solid rgb(255 255 255 / 85%);
  backdrop-filter: blur(10px);
  font-size: 15px;
  font-weight: 700;
  color: $color-text;
  text-decoration: none;
  transition: background-color 0.15s;
  @include focus-ring;

  &:hover {
    background: rgb(255 255 255 / 75%);
  }

  // PC 시안: 로그인은 글자만
  @include wide {
    height: 42px;
    padding: 0 22px;
    border-radius: 21px;
    font-size: 17px;
    background: none;
    border-color: transparent;
    backdrop-filter: none;

    &:hover {
      background: rgb(255 255 255 / 30%);
    }
  }
}

.start__hero {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 0 22px max(28px, env(safe-area-inset-bottom));

  @include wide {
    align-items: flex-start;
    padding: 0 0 0 10vw;
  }
}

.start__logo {
  width: min(328px, 86vw);
  margin-top: clamp(16px, 5.5vh, 46px);

  img {
    width: 100%;
    height: auto;
  }

  @include tablet {
    width: 460px;
  }

  @include wide {
    width: min(590px, 44vw);
    margin-top: 9dvh;
  }
}

.start__tagline {
  margin-top: 22px;
  font-size: 19px;
  font-weight: 700;
  color: $color-text;
  text-shadow: 0 1px 12px rgb(255 255 255 / 65%);

  @include tablet {
    font-size: 24px;
  }

  @include wide {
    align-self: stretch;
    max-width: min(590px, 44vw);
    margin-top: 34px;
    font-size: clamp(22px, 2.1vw, 30px);
    text-align: center;
  }
}

.start__enter {
  position: relative;
  width: 100%;
  max-width: 346px;
  height: 88px;
  margin-top: auto;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  border-radius: 44px;
  background: $button-gradient;
  border: 1px solid $button-border;
  box-shadow:
    inset 0 0 0 2px rgb(255 255 255 / 85%),
    0 6px 0 $button-shadow,
    0 12px 30px rgb(64 138 50 / 25%);
  font-size: 26px;
  font-weight: 800;
  color: $color-text;
  transition:
    transform 0.12s,
    filter 0.15s;
  @include focus-ring;

  &::after {
    content: '';
    position: absolute;
    top: 5px;
    left: 18px;
    right: 18px;
    height: 30px;
    border-radius: 20px;
    background: rgb(255 255 255 / 35%);
    pointer-events: none;
  }

  &:hover {
    filter: brightness(1.03) saturate(1.05);
  }

  &:active {
    transform: translateY(3px);
  }

  @include wide {
    max-width: 430px;
    height: 92px;
    margin: 40px 0 0 min(80px, 5vw);
    padding: 0 16px 0 40px;
    justify-content: space-between;
    font-size: 30px;
  }
}

.start__enter-label,
.start__enter-arrow {
  position: relative;
  z-index: 1;
}

// PC 시안: 오른쪽 흰 유리 동그라미 안에 화살표
.start__enter-arrow {
  display: grid;
  place-items: center;

  @include wide {
    width: 64px;
    height: 64px;
    border-radius: 50%;
    background: rgb(255 255 255 / 75%);
    box-shadow: inset 0 0 0 1px #fff;
  }
}

// 걷는 듯 살짝 오르내린다. 동작 줄이기 설정이면 reset.scss 가 멈춘다
@keyframes boy-step {
  0%,
  100% {
    translate: 0 0;
  }

  50% {
    translate: 0 -6px;
  }
}
</style>
