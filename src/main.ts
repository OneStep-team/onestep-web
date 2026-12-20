import { createApp } from 'vue'
import { createPinia } from 'pinia'

import '@/assets/styles/main.scss'

import App from './App.vue'
import router from './router'
import { setUnauthorizedHandler } from './api/http'
import { ROUTE_NAMES } from './constants/routes'
import { useAuthStore } from './stores/auth'

const app = createApp(App)

app.use(createPinia())
app.use(router)

// 토큰 없음·만료·위조(401 UNAUTHORIZED)면 인증 정보를 지우고 로그인 화면으로 보낸다
setUnauthorizedHandler(() => {
  useAuthStore().logout()
  void router.replace({ name: ROUTE_NAMES.LOGIN })
})

app.mount('#app')
