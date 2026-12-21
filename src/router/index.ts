import { createRouter, createWebHistory } from 'vue-router'

import { ROUTE_NAMES } from '@/constants/routes'
import { useAuthStore } from '@/stores/auth'
import { useProfileStore } from '@/stores/profile'

declare module 'vue-router' {
  interface RouteMeta {
    /** 로그인(MEMBER 토큰) 필요 */
    requiresAuth?: boolean
    /** 로그인 상태면 접근하지 않는 화면 (로그인·회원가입) */
    guestOnly?: boolean
    /** 보호자 PIN 확인(GUARDIAN 토큰) 필요 (F1331) */
    requiresGuardian?: boolean
    /** 아이 프로필 선택 필요 (F1321) */
    requiresChild?: boolean
    /** 3D 마을 무대를 공유하는 화면(마을 ↔ 짧은 대화) */
    villageStage?: boolean
    /** 보호자 화면에서 이 화면이 속한 메뉴 (메뉴 강조) */
    guardianSection?: string
    /** 보호자 화면 모바일 아래 탭을 보일지 (메뉴 첫 화면만) */
    guardianTab?: boolean
  }
}

/*
 * 화면 경로는 요구사항 정의서의 화면 목록을 따른다.
 * 소셜 추가 정보(/signup/extra)는 소셜 로그인 보류(F1340)라 등록하지 않는다.
 * 시안을 따라 `/` 는 시작 화면이고, 요구사항 문서에서 `/` 였던 마을은 `/village` 로 옮겼다.
 */
const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  // 뒤로 가기는 보던 위치로, 새 화면은 맨 위에서 시작한다
  scrollBehavior: (_to, _from, savedPosition) => savedPosition ?? { top: 0 },
  routes: [
    {
      path: '/',
      name: ROUTE_NAMES.START,
      component: () => import('@/views/StartView.vue'),
    },
    {
      path: '/login',
      name: ROUTE_NAMES.LOGIN,
      component: () => import('@/views/auth/LoginView.vue'),
      meta: { guestOnly: true },
    },
    {
      path: '/signup',
      name: ROUTE_NAMES.SIGNUP,
      component: () => import('@/views/auth/SignupView.vue'),
      meta: { guestOnly: true },
    },
    {
      path: '/profiles',
      name: ROUTE_NAMES.PROFILES,
      component: () => import('@/views/auth/ProfileSelectView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/',
      component: () => import('@/views/child/VillageStageLayout.vue'),
      meta: { requiresAuth: true, requiresChild: true, villageStage: true },
      children: [
        {
          path: 'village',
          name: ROUTE_NAMES.VILLAGE,
          component: () => import('@/views/child/VillageView.vue'),
        },
        {
          // :id 는 학습 세션 번호 (POST /api/game/sessions 의 sessionId)
          path: 'session/:id(\\d+)/chat',
          name: ROUTE_NAMES.SESSION_CHAT,
          component: () => import('@/views/session/ChatView.vue'),
        },
      ],
    },
    {
      path: '/session/:id(\\d+)/call',
      name: ROUTE_NAMES.SESSION_CALL,
      component: () => import('@/views/session/CallView.vue'),
      meta: { requiresAuth: true, requiresChild: true },
    },
    {
      path: '/guardian',
      component: () => import('@/components/guardian/GuardianLayout.vue'),
      meta: { requiresAuth: true, requiresGuardian: true },
      children: [
        { path: '', redirect: { name: ROUTE_NAMES.GUARDIAN_REPORTS } },
        {
          path: 'reports',
          name: ROUTE_NAMES.GUARDIAN_REPORTS,
          component: () => import('@/views/guardian/ReportDashboardView.vue'),
          meta: { guardianSection: ROUTE_NAMES.GUARDIAN_REPORTS, guardianTab: true },
        },
        {
          path: 'reports/expert',
          name: ROUTE_NAMES.GUARDIAN_REPORT_EXPERT,
          component: () => import('@/views/guardian/ReportExpertView.vue'),
          meta: { guardianSection: ROUTE_NAMES.GUARDIAN_REPORTS },
        },
        {
          path: 'reports/:id(\\d+)',
          name: ROUTE_NAMES.GUARDIAN_REPORT_DETAIL,
          component: () => import('@/views/guardian/ReportDetailView.vue'),
          meta: { guardianSection: ROUTE_NAMES.GUARDIAN_REPORTS },
        },
        {
          path: 'scenarios',
          name: ROUTE_NAMES.GUARDIAN_TOPICS,
          component: () => import('@/views/guardian/TopicListView.vue'),
          meta: { guardianSection: ROUTE_NAMES.GUARDIAN_TOPICS, guardianTab: true },
        },
        {
          path: 'scenarios/new',
          name: ROUTE_NAMES.GUARDIAN_TOPIC_NEW,
          component: () => import('@/views/guardian/TopicFormView.vue'),
          meta: { guardianSection: ROUTE_NAMES.GUARDIAN_TOPICS },
        },
        {
          path: 'scenarios/:id(\\d+)',
          name: ROUTE_NAMES.GUARDIAN_TOPIC_DETAIL,
          component: () => import('@/views/guardian/TopicDetailView.vue'),
          meta: { guardianSection: ROUTE_NAMES.GUARDIAN_TOPICS },
        },
        {
          path: 'scenarios/:id(\\d+)/edit',
          name: ROUTE_NAMES.GUARDIAN_TOPIC_EDIT,
          component: () => import('@/views/guardian/TopicFormView.vue'),
          meta: { guardianSection: ROUTE_NAMES.GUARDIAN_TOPICS },
        },
        {
          path: 'alerts',
          name: ROUTE_NAMES.GUARDIAN_ALERTS,
          component: () => import('@/views/guardian/AlertListView.vue'),
          meta: { guardianSection: ROUTE_NAMES.GUARDIAN_ALERTS, guardianTab: true },
        },
        {
          path: 'mypage',
          name: ROUTE_NAMES.GUARDIAN_MYPAGE,
          component: () => import('@/views/guardian/MyPageView.vue'),
          meta: { guardianSection: ROUTE_NAMES.GUARDIAN_MYPAGE, guardianTab: true },
        },
      ],
    },
    {
      path: '/404',
      name: ROUTE_NAMES.NOT_FOUND,
      component: () => import('@/views/NotFoundView.vue'),
    },
    { path: '/:pathMatch(.*)*', redirect: { name: ROUTE_NAMES.NOT_FOUND } },
  ],
})

router.beforeEach((to, from) => {
  const auth = useAuthStore()
  const profile = useProfileStore()

  // 보호자 화면을 벗어나면 GUARDIAN 토큰을 폐기해, 다시 들어올 때 PIN 을 요구한다 (F1331-4)
  if (from.meta.requiresGuardian && !to.meta.requiresGuardian) {
    auth.leaveGuardian()
  }

  if (to.meta.guestOnly && auth.isLoggedIn) {
    return { name: ROUTE_NAMES.PROFILES }
  }

  // 로그인하지 않고 학습·보호자 화면에 들어오면 로그인 화면으로 (F1309-5)
  if (to.meta.requiresAuth && !auth.isLoggedIn) {
    return { name: ROUTE_NAMES.LOGIN, query: { redirect: to.fullPath } }
  }

  // 보호자 화면 주소로 바로 들어와도 PIN 을 요구한다. PIN 확인 후 돌아갈 경로를 넘긴다
  if (to.meta.requiresGuardian && !auth.isGuardian) {
    return { name: ROUTE_NAMES.PROFILES, query: { guardianRedirect: to.fullPath } }
  }

  if (to.meta.requiresChild && profile.selectedChildId === null) {
    return { name: ROUTE_NAMES.PROFILES }
  }

  return true
})

export default router
