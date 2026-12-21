<!--
  모바일 세로 화면에서 가로 회전을 안내하는 전체 화면 가이드.
  RouterView 는 언마운트하지 않으므로 기기를 돌리면 진행 중이던 상태가 그대로 이어진다.
-->
<template>
  <div class="landscape-gate" role="status" aria-live="polite">
    <div class="landscape-gate__card">
      <div class="landscape-gate__icon" aria-hidden="true">
        <svg viewBox="0 0 88 88" fill="none" xmlns="http://www.w3.org/2000/svg">
          <rect
            x="24"
            y="10"
            width="40"
            height="68"
            rx="8"
            stroke="currentColor"
            stroke-width="3.5"
            fill="#f7fcf7"
          />
          <rect x="30" y="19" width="28" height="44" rx="3" fill="#d9f2dc" />
          <circle cx="44" cy="70" r="2.6" fill="currentColor" />
          <path
            d="M72 44c0-15.46-12.54-28-28-28"
            stroke="#2f7a52"
            stroke-width="3"
            stroke-linecap="round"
            stroke-dasharray="4 5"
          />
          <path
            d="M67 39l5 6 5-6"
            stroke="#2f7a52"
            stroke-width="3"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
        </svg>
      </div>
      <h2 class="landscape-gate__title">화면을 가로로 돌려주세요</h2>
      <p class="landscape-gate__desc">
        한걸음 마을과 영상편지는 가로 화면에서 더 편하게 이용할 수 있어요.
      </p>
    </div>
  </div>
</template>

<style scoped lang="scss">
@use '@/assets/styles/variables' as *;
@use '@/assets/styles/mixins' as *;

.landscape-gate {
  display: none;
  position: fixed;
  inset: 0;
  z-index: 9999;
  padding: 24px;
  background: linear-gradient(160deg, #dff4e2 0%, #eef9ec 55%, #d6efd9 100%);
  color: $color-text;

  @media (max-width: 767px) and (orientation: portrait) {
    display: grid;
    place-items: center;
  }

  @media print {
    display: none !important;
  }
}

.landscape-gate__card {
  @include glass-card;
  display: flex;
  flex-direction: column;
  align-items: center;
  width: min(320px, 100%);
  padding: 32px 24px;
  text-align: center;
}

.landscape-gate__icon {
  width: 88px;
  height: 88px;
  color: $color-accent-strong;
  animation: phone-turn 2.6s ease-in-out infinite;

  svg {
    width: 100%;
    height: 100%;
  }

  @include reduced-motion {
    animation: none;
  }
}

.landscape-gate__title {
  margin-top: 20px;
  font-size: 21px;
  font-weight: 800;
  letter-spacing: -0.02em;
  color: $color-text;
}

.landscape-gate__desc {
  margin-top: 10px;
  font-size: 14.5px;
  font-weight: 500;
  line-height: 1.55;
  color: $color-text-sub;
  word-break: keep-all;
}

@keyframes phone-turn {
  0%,
  20% {
    transform: rotate(0deg);
  }

  48%,
  72% {
    transform: rotate(-90deg);
  }

  95%,
  100% {
    transform: rotate(0deg);
  }
}
</style>
