<script setup>
import { onMounted, ref } from 'vue'
import AppFooter from './components/AppFooter.vue'
import AppHeader from './components/AppHeader.vue'
import ThemeStudioDialog from './components/ThemeStudioDialog.vue'
import TurnstileGate from './components/TurnstileGate.vue'
import WsTimeoutDialog from './components/WsTimeoutDialog.vue'
import { useI18n } from './composables/useI18n.js'
import { useSiteConfig } from './composables/useSiteConfig.js'

const { t } = useI18n()
const { siteConfig, configError, turnstileRequired, ensureSiteConfigLoaded } = useSiteConfig()

const studioOpen = ref(false)
const booting = ref(true)

async function bootstrap() {
  booting.value = true
  try {
    await ensureSiteConfigLoaded()
  } catch {
    // Error is exposed via configError
  } finally {
    booting.value = false
  }
}

onMounted(() => {
  bootstrap()
})
</script>

<template>
  <div class="app-shell">
    <AppHeader @open-studio="studioOpen = true" />

    <main class="app-main">
      <!-- Explicit error exposure (never silent redirect) -->
      <section
        v-if="configError"
        class="glass-panel"
        style="max-inline-size: 520px; margin: 3rem auto; padding: 1.75rem; text-align: center;"
        role="alert"
      >
        <h1 style="font-size: 1.1rem; font-weight: 650; color: var(--status-danger); margin-block-end: 0.5rem;">
          {{ t('loadErrorTitle') }}
        </h1>
        <p class="mono" style="font-size: 0.82rem; color: var(--text-secondary); margin-block-end: 1.2rem;">
          {{ configError }}
        </p>
        <button type="button" class="btn btn--primary" @click="bootstrap">
          {{ t('retry') }}
        </button>
      </section>

      <!-- Initial lightweight skeleton -->
      <div
        v-else-if="booting && !siteConfig.loaded"
        class="glass-panel"
        style="padding: 2.2rem; text-align: center; color: var(--text-muted); font-size: 0.88rem;"
        role="status"
      >
        {{ t('wsConnecting') }}
      </div>

      <!-- Turnstile human verification gate (only when turnstile_enabled === true && unverified) -->
      <TurnstileGate v-else-if="siteConfig.turnstile_enabled === true && turnstileRequired" />

      <!-- Main Route View -->
      <RouterView v-else />
    </main>

    <AppFooter />

    <ThemeStudioDialog :open="studioOpen" @close="studioOpen = false" />
    <WsTimeoutDialog />
  </div>
</template>
