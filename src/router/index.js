import { createRouter, createWebHashHistory } from 'vue-router'
import Dashboard from '../views/Dashboard.vue'
import ServerDetail from '../views/ServerDetail.vue'

const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    {
      path: '/',
      name: 'dashboard',
      component: Dashboard
    },
    {
      path: '/server/:id',
      name: 'server-detail',
      component: ServerDetail,
      props: true
    },
    {
      path: '/:pathMatch(.*)*',
      redirect: '/'
    }
  ],
  scrollBehavior(to, from, savedPosition) {
    if (savedPosition) return savedPosition
    return { top: 0 }
  }
})

// Modern Web Guidance: Same-Document View Transitions + Accessibility Focus Routing
let isInitialNav = true
let pendingResolve = null

router.beforeResolve((to, from, next) => {
  if (isInitialNav || typeof document === 'undefined' || !document.startViewTransition || to.fullPath === from.fullPath) {
    isInitialNav = false
    next()
    return
  }

  // Wrap Vue Router DOM update in document.startViewTransition
  const transition = document.startViewTransition(
    () =>
      new Promise((resolve) => {
        pendingResolve = resolve
        next()
      })
  )

  transition.finished.finally(() => {
    // Route focus to primary view heading after transition to preserve keyboard/screen-reader flow
    const heading = document.querySelector('[data-view-heading]')
    if (heading && typeof heading.focus === 'function') {
      heading.focus({ preventScroll: true })
    }
  })
})

router.afterEach(() => {
  if (pendingResolve) {
    const r = pendingResolve
    pendingResolve = null
    // Resolve on next microtask after Vue commits route state
    Promise.resolve().then(r)
  } else if (typeof document !== 'undefined') {
    requestAnimationFrame(() => {
      const heading = document.querySelector('[data-view-heading]')
      if (heading && typeof heading.focus === 'function' && document.activeElement !== document.body) {
        heading.focus({ preventScroll: true })
      }
    })
  }
})

export default router
