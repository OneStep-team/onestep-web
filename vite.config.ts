import { readFileSync } from 'node:fs'
import { fileURLToPath, URL } from 'node:url'

import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import vueDevTools from 'vite-plugin-vue-devtools'

// 설치된 MediaPipe 와 같은 버전의 WASM 을 받기 위해 버전을 화면 코드에 넘긴다
// (mediapipe-client 기본값은 0.10.18 이라 설치 버전과 다르면 동작하지 않을 수 있다)
const mediapipeVersion: string = JSON.parse(
  readFileSync(
    new URL('./node_modules/@mediapipe/tasks-vision/package.json', import.meta.url),
    'utf8',
  ),
).version

// https://vite.dev/config/
export default defineConfig({
  define: {
    __MEDIAPIPE_VERSION__: JSON.stringify(mediapipeVersion),
  },
  plugins: [vue(), vueDevTools()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
})
