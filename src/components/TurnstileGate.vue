<script setup>
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from '../composables/useI18n.js'
import { useSiteConfig } from '../composables/useSiteConfig.js'

const emit = defineEmits(['verified'])

const { t } = useI18n()
const { siteConfig, turnstileRequired, turnstileVerifying, submitTurnstileToken } = useSiteConfig()

const containerRef = ref(null)
const errorMsg = ref('')
let widgetId = null
let scriptPromise = null

function loadTurnstileScript() {
  if (typeof window === 'undefined') return Promise.resolve()
  if (window.turnstile) return Promise.resolve(window.turnstile)
  if (scriptPromise) return scriptPromise

  scriptPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector('script[data-cfsm-turnstile]')
    if (existing) {
      existing.addEventListener('load', () => resolve(window.turnstile), { once: true })
      existing.addEventListener('error', () => reject(new Error('Failed to load Cloudflare Turnstile')), { once: true })
      return
    }
    const s = document.createElement('script')
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
    s.async = true
    s.defer = true
    s.dataset.cfsmTurnstile = '1'
    s.onload = () => resolve(window.turnstile)
    s.onerror = () => reject(new Error('Failed to load Cloudflare Turnstile script'))
    document.head.appendChild(s)
  })
  return scriptPromise
}

async function mountWidget() {
  if (siteConfig.turnstile_enabled !== true || !turnstileRequired.value || !siteConfig.turnstile_site_key) return
  errorMsg.value = ''
  try {
    await loadTurnstileScript()
    await nextTick()
    if (!containerRef.value || !window.turnstile) return
    if (widgetId !== null) {
      try {
        window.turnstile.remove(widgetId)
      } catch {}
      widgetId = null
    }
    widgetId = window.turnstile.render(containerRef.value, {
      sitekey: siteConfig.turnstile_site_key,
      callback: async (token) => {
        try {
          await submitTurnstileToken(token)
          emit('verified')
        } catch (err) {
          errorMsg.value = err?.message || 'Verification failed'
          try {
            if (widgetId !== null) window.turnstile.reset(widgetId)
          } catch {}
        }
      },
      'error-callback': () => {
        errorMsg.value = 'Turnstile challenge failed. Please retry.'
      }
    })
  } catch (err) {
    errorMsg.value = err?.message || 'Unable to load Turnstile challenge'
  }
}

watch(
  () => [siteConfig.turnstile_enabled, turnstileRequired.value, siteConfig.turnstile_site_key],
  ([enabled, req]) => {
    if (enabled === true && req) {
      mountWidget()
    }
  }
)

onMounted(() => {
  if (siteConfig.turnstile_enabled === true && turnstileRequired.value) {
    mountWidget()
  }
})

onBeforeUnmount(() => {
  if (widgetId !== null && typeof window !== 'undefined' && window.turnstile) {
    try {
      window.turnstile.remove(widgetId)
    } catch {}
    widgetId = null
  }
})
</script>

<template>
  <section
    v-if="siteConfig.turnstile_enabled === true && turnstileRequired"
    class="glass-panel"
    style="max-inline-size: 460px; margin: 3.5rem auto; padding: 1.75rem; text-align: center;"
    aria-labelledby="turnstile-gate-heading"
  >
    <h1 id="turnstile-gate-heading" style="font-size: 1.15rem; font-weight: 650; margin-block-end: 0.45rem;">
      {{ t('turnstileTitle') }}
    </h1>
    <p style="font-size: 0.84rem; color: var(--text-secondary); margin-block-end: 1.25rem;">
      {{ t('turnstileDesc') }}
    </p>

    <div ref="containerRef" style="display: flex; justify-content: center; min-block-size: 68px;"></div>

    <p v-if="turnstileVerifying" style="font-size: 0.8rem; color: var(--accent); margin-block-start: 0.75rem;">
      {{ t('wsConnecting') }}
    </p>
    <p v-if="errorMsg" style="font-size: 0.8rem; color: var(--status-danger); margin-block-start: 0.75rem;" role="alert">
      {{ errorMsg }}
    </p>
  </section>
</template>
