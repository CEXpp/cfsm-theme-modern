<script setup>
import { computed } from 'vue'
import { useI18n } from '../composables/useI18n.js'
import { useSiteConfig } from '../composables/useSiteConfig.js'
import { useTelemetryStore } from '../composables/useTelemetryStore.js'
import { getAdminEntryUrl } from '../utils/config.js'

const emit = defineEmits(['open-studio'])

const { t } = useI18n()
const { siteConfig, isAuthenticated, hasWorkerUpdate } = useSiteConfig()
const { wsStatus, resumeUserPausedWs, wsPausedByUser } = useTelemetryStore()

const adminHref = computed(() => getAdminEntryUrl())

const streamLabel = computed(() => {
  switch (wsStatus.value) {
    case 'live':
      return t('wsLive')
    case 'connecting':
      return t('wsConnecting')
    case 'reconnecting':
      return t('wsOffline')
    case 'hidden':
      return t('wsHidden')
    case 'paused':
      return t('wsPaused')
    default:
      return t('wsConnecting')
  }
})

function handleStreamClick() {
  if (wsStatus.value === 'paused' && wsPausedByUser()) {
    resumeUserPausedWs()
  }
}
</script>

<template>
  <header class="site-header">
    <div class="site-header__inner">
      <div style="display: flex; align-items: center; gap: 0.75rem; min-inline-size: 0;">
        <RouterLink to="/" class="brand-link">
          <span class="brand-mark" aria-hidden="true">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M12 3L3 20h18L12 3z" />
              <circle cx="12" cy="14.5" r="2" fill="currentColor" stroke="none" />
            </svg>
          </span>
          <span style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
            {{ siteConfig.site_title || 'CF Server Monitor' }}
          </span>
        </RouterLink>

        <span
          v-if="hasWorkerUpdate"
          class="meta-pill"
          style="color: var(--accent); border-color: var(--accent-border);"
        >
          {{ t('versionUpdateAvailable', { latest: siteConfig.last_workers_version, current: siteConfig.version }) }}
        </span>
      </div>

      <nav class="header-actions" aria-label="Primary actions">
        <button
          v-if="wsStatus === 'paused' && wsPausedByUser()"
          type="button"
          class="stream-pill"
          :data-state="wsStatus"
          @click="handleStreamClick"
        >
          <span class="stream-pill__dot" aria-hidden="true"></span>
          <span>{{ streamLabel }} · {{ t('wsContinue') }}</span>
        </button>
        <div v-else class="stream-pill" :data-state="wsStatus" role="status" aria-live="polite">
          <span class="stream-pill__dot" aria-hidden="true"></span>
          <span>{{ streamLabel }}</span>
        </div>

        <button type="button" class="btn" @click="emit('open-studio')">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <circle cx="12" cy="12" r="3" />
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.08a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.08a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
          </svg>
          <span>{{ t('themeStudio') }}</span>
        </button>

        <a :href="adminHref" class="btn">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <rect x="3" y="11" width="18" height="11" rx="2" />
            <path d="M7 11V7a5 5 0 0 1 10 0v4" />
          </svg>
          <span>{{ isAuthenticated ? t('adminPanel') : t('signIn') }}</span>
        </a>
      </nav>
    </div>
  </header>
</template>
