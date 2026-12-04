import { computed, reactive, ref } from 'vue'
import { fetchSiteConfig } from '../utils/api.js'
import { getApiBases } from '../utils/config.js'
import {
  clearTurnstileCredentials,
  getJwtToken,
  getTurnstileVerified,
  redirectToAdminLogin,
  setGlobalTurnstileEnabled,
  TURNSTILE_INVALID_EVENT
} from '../utils/http.js'
import { setSiteDefaultLanguage } from './useI18n.js'
import { hydrateThemeFromConfig } from './useTheme.js'

const siteConfig = reactive({
  loaded: false,
  version: '',
  last_workers_version: null,
  last_agent_version: null,
  is_public: true,
  authorization: false,
  turnstile_enabled: false,
  turnstile_login_enabled: false,
  turnstile_site_key: '',
  custom_ct_name: '电信',
  custom_cu_name: '联通',
  custom_cm_name: '移动',
  custom_bd_name: 'BGP',
  node_1_name: 'Node 1',
  node_2_name: 'Node 2',
  node_3_name: 'Node 3',
  node_4_name: 'Node 4',
  site_title: '',
  preferred_theme: 'auto',
  default_language: 'auto',
  theme_options: {},
  verified: false,
  turnstile_verified: null,
  frontend_ws_timeout_minutes: 0,
  long_history_points: 120,
  latency_window: { points: 20, hours: 2 }
})

const configError = ref('')
const turnstileRequired = ref(false)
const turnstileVerifying = ref(false)

let initConfigPromise = null
let invalidListenerBound = false

function bindTurnstileInvalidListener() {
  if (invalidListenerBound || typeof window === 'undefined') return
  invalidListenerBound = true
  window.addEventListener(TURNSTILE_INVALID_EVENT, () => {
    if (siteConfig.turnstile_enabled === true) {
      siteConfig.verified = false
      turnstileRequired.value = true
    }
  })
}

function applyConfigPayload(data = {}) {
  if (!data || typeof data !== 'object') return

  siteConfig.loaded = true
  siteConfig.version = String(data.version || '')
  siteConfig.last_workers_version = data.last_workers_version || null
  siteConfig.last_agent_version = data.last_agent_version || null
  siteConfig.is_public = data.is_public !== false && data.is_public !== 'false'
  siteConfig.authorization = Boolean(data.authorization)
  siteConfig.turnstile_enabled = data.turnstile_enabled === true
  siteConfig.turnstile_login_enabled = data.turnstile_login_enabled === true
  siteConfig.turnstile_site_key = String(data.turnstile_site_key || '')

  if (data.custom_ct_name) siteConfig.custom_ct_name = String(data.custom_ct_name)
  if (data.custom_cu_name) siteConfig.custom_cu_name = String(data.custom_cu_name)
  if (data.custom_cm_name) siteConfig.custom_cm_name = String(data.custom_cm_name)
  if (data.custom_bd_name) siteConfig.custom_bd_name = String(data.custom_bd_name)
  if (data.node_1_name) siteConfig.node_1_name = String(data.node_1_name)
  if (data.node_2_name) siteConfig.node_2_name = String(data.node_2_name)
  if (data.node_3_name) siteConfig.node_3_name = String(data.node_3_name)
  if (data.node_4_name) siteConfig.node_4_name = String(data.node_4_name)

  siteConfig.site_title = String(data.site_title || '')
  siteConfig.preferred_theme = String(data.preferred_theme || 'auto')
  siteConfig.default_language = String(data.default_language || 'auto')
  siteConfig.theme_options =
    data.theme_options && typeof data.theme_options === 'object' && !Array.isArray(data.theme_options)
      ? data.theme_options
      : {}

  siteConfig.verified = Boolean(data.verified)
  siteConfig.turnstile_verified = data.turnstile_verified || null
  siteConfig.frontend_ws_timeout_minutes = Math.max(0, Number(data.frontend_ws_timeout_minutes || 0) || 0)
  siteConfig.long_history_points = Number(data.long_history_points || 120) || 120
  if (data.latency_window && typeof data.latency_window === 'object') {
    siteConfig.latency_window = {
      points: Number(data.latency_window.points || 20) || 20,
      hours: Number(data.latency_window.hours || 2) || 2
    }
  }

  // Drive Turnstile behavior strictly from /api/config
  setGlobalTurnstileEnabled(siteConfig.turnstile_enabled)

  if (typeof document !== 'undefined' && siteConfig.site_title) {
    document.title = siteConfig.site_title
  }

  setSiteDefaultLanguage(siteConfig.default_language)
  hydrateThemeFromConfig(siteConfig)
}

/**
 * Guaranteed single execution across entire SPA lifecycle.
 * Route navigation or component remounts reuse the resolved memory promise.
 */
export function ensureSiteConfigLoaded() {
  if (initConfigPromise) return initConfigPromise

  bindTurnstileInvalidListener()

  initConfigPromise = (async () => {
    configError.value = ''
    const primaryBase = getApiBases()[0] || ''
    const cachedVerified = getTurnstileVerified(primaryBase)

    let res
    try {
      // If we already have a cached X-Turnstile-Verified token, include it on the single /api/config request
      // so Turnstile-protected sites immediately validate without re-prompting on refresh.
      res = await fetchSiteConfig({
        baseUrl: primaryBase,
        includeTurnstile: Boolean(cachedVerified),
        autoRedirect401: false,
        emit403Event: false
      })
    } catch (err) {
      // If cached X-Turnstile-Verified expired (403), clear it and fetch /api/config cleanly without headers
      if (err?.status === 403 && cachedVerified) {
        clearTurnstileCredentials(primaryBase)
        res = await fetchSiteConfig({
          baseUrl: primaryBase,
          includeTurnstile: false,
          autoRedirect401: false,
          emit403Event: false
        })
      } else {
        configError.value = err?.message || 'Failed to load /api/config'
        initConfigPromise = null
        throw err
      }
    }

    applyConfigPayload(res.data)

    // Private site check: if not public and neither cookie-authorized nor holding a JWT, redirect to /admin#/admin
    if (!siteConfig.is_public && !siteConfig.authorization && !getJwtToken()) {
      redirectToAdminLogin(primaryBase)
      return siteConfig
    }

    // Turnstile check: only require challenge when turnstile_enabled === true and not yet verified
    if (siteConfig.turnstile_enabled === true) {
      const hasValidReuse = siteConfig.verified || Boolean(getTurnstileVerified(primaryBase))
      turnstileRequired.value = !hasValidReuse
    } else {
      turnstileRequired.value = false
    }

    return siteConfig
  })()

  return initConfigPromise
}

/**
 * Exchanges one-time Cloudflare Turnstile widget token via /api/config
 * to receive & cache the 1-hour encrypted X-Turnstile-Verified credential.
 */
export async function submitTurnstileToken(token) {
  if (!token) return false
  turnstileVerifying.value = true
  try {
    const bases = getApiBases()
    for (const base of bases) {
      const res = await fetchSiteConfig({
        baseUrl: base,
        includeTurnstile: true,
        turnstileToken: token,
        autoRedirect401: !siteConfig.is_public,
        emit403Event: false
      })
      if (base === bases[0]) {
        applyConfigPayload(res.data)
      }
    }
    turnstileRequired.value = false
    return true
  } finally {
    turnstileVerifying.value = false
  }
}

export function useSiteConfig() {
  const isAuthenticated = computed(() => Boolean(siteConfig.authorization || getJwtToken()))

  const hasWorkerUpdate = computed(() => {
    if (!isAuthenticated.value) return false
    const cur = String(siteConfig.version || '').trim()
    const latest = String(siteConfig.last_workers_version || '').trim()
    return Boolean(cur && latest && cur !== latest)
  })

  return {
    siteConfig,
    configError,
    turnstileRequired,
    turnstileVerifying,
    isAuthenticated,
    hasWorkerUpdate,
    ensureSiteConfigLoaded,
    submitTurnstileToken
  }
}
