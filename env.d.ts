/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_APP_NAME: string
  readonly VITE_API_BASE_URL: string
  /** 'true' 면 배포 빌드에서도 체험 모드(서버 없이 예시 데이터)를 열어 둔다. 개발 서버에서는 항상 열린다 */
  readonly VITE_USE_MOCK: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

/** 설치된 @mediapipe/tasks-vision 버전 (vite.config.ts 의 define) */
declare const __MEDIAPIPE_VERSION__: string
