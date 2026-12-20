# mediapipe-client (복사본)

영상편지 화면(SCR-SES-003)에서 쓰는 브라우저 측 표정·눈맞춤·음성 감지 모듈.
npm 에 배포되지 않아 원본을 그대로 복사해 둔다. **이 폴더의 `.js` 파일은 고치지 않는다.**

- 원본: `OneStep-team/onestep-ai` 저장소 `mediapipe-client/src/`
- 커밋: `af6c000` (프론트 전달사항 2, 12/20 기준)
- 바꾸는 방법: 원본 저장소에서 새 커밋의 `src/*.js` 를 다시 복사하고 위 커밋 번호를 고친다.
  원본과 비교하기 쉽게 Prettier 대상에서 뺐다 (`.prettierignore`). 화면에서 쓰는 코드는 한 단계 위 `src/mediapipe/` 에 둔다.
- 타입: `*.d.ts` 는 이 프로젝트에서 쓰는 부분만 적은 것이다. 원본이 바뀌면 함께 맞춘다.
- 필요한 패키지: `@mediapipe/tasks-vision` (package.json 에 이미 있음)
