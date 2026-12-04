<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import QuickPeekDialog from '../components/QuickPeekDialog.vue'
import ServerBentoCard from '../components/ServerBentoCard.vue'
import ServerDataTable from '../components/ServerDataTable.vue'
import ServerStripRow from '../components/ServerStripRow.vue'
import { useI18n } from '../composables/useI18n.js'
import { useSiteConfig } from '../composables/useSiteConfig.js'
import { useTelemetryStore } from '../composables/useTelemetryStore.js'
import { useTheme } from '../composables/useTheme.js'
import { calcUsagePercent, formatBytes, formatSpeed, isServerOnline } from '../utils/format.js'

const { t } = useI18n()
const { siteConfig } = useSiteConfig()
const {
  servers,
  stats,
  regionStats,
  dashboardLoading,
  dashboardError,
  activateDashboard,
  deactivateDashboard
} = useTelemetryStore()
const { themeState, updateThemeOption } = useTheme()

const searchQuery = ref('')
const selectedGroup = ref('all')
const selectedRegion = ref('all')
const selectedStatus = ref('all') // 'all' | 'online' | 'offline'
const sortBy = ref('default') // 'default' | 'cpu' | 'ram' | 'net' | 'name'
const peekServerId = ref('')
const searchInputRef = ref(null)

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })

const groupOptions = computed(() => {
  const set = new Set()
  for (const s of servers.value) {
    if (s.server_group) set.add(String(s.server_group).trim())
  }
  return [...set].filter(Boolean).sort((a, b) => collator.compare(a, b))
})

const regionOptions = computed(() => {
  const fromStats = Object.keys(regionStats.value || {})
  const set = new Set(fromStats.map((r) => String(r).toUpperCase()).filter(Boolean))
  for (const s of servers.value) {
    if (s.region) set.add(String(s.region).toUpperCase())
  }
  return [...set].sort()
})

const filteredServers = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  const now = Date.now()

  const filtered = servers.value.filter((srv) => {
    if (selectedGroup.value !== 'all' && String(srv.server_group || '') !== selectedGroup.value) {
      return false
    }
    if (selectedRegion.value !== 'all' && String(srv.region || '').toUpperCase() !== selectedRegion.value) {
      return false
    }
    if (selectedStatus.value !== 'all') {
      const online = isServerOnline(srv, now)
      if (selectedStatus.value === 'online' && !online) return false
      if (selectedStatus.value === 'offline' && online) return false
    }
    if (q) {
      const hay = `${srv.name || ''} ${srv.server_group || ''} ${srv.region || ''} ${srv.os || ''} ${srv.tags || ''} ${srv.cpu_info || ''}`.toLowerCase()
      if (!hay.includes(q)) return false
    }
    return true
  })

  if (sortBy.value === 'default') return filtered

  return [...filtered].sort((a, b) => {
    switch (sortBy.value) {
      case 'cpu':
        return (Number(b.cpu) || 0) - (Number(a.cpu) || 0)
      case 'ram':
        return calcUsagePercent(b.ram_used, b.ram_total) - calcUsagePercent(a.ram_used, a.ram_total)
      case 'net':
        return ((Number(b.net_in_speed) || 0) + (Number(b.net_out_speed) || 0)) -
               ((Number(a.net_in_speed) || 0) + (Number(a.net_out_speed) || 0))
      case 'name':
        return collator.compare(String(a.name || ''), String(b.name || ''))
      default:
        return 0
    }
  })
})

function handleGlobalKeydown(ev) {
  if (ev.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName || '')) {
    ev.preventDefault()
    searchInputRef.value?.focus()
  }
}

async function loadInitialDashboard(forceReload = false) {
  try {
    await activateDashboard(siteConfig.frontend_ws_timeout_minutes, { forceReload })
  } catch {
    // Error displayed via dashboardError
  }
}

onMounted(() => {
  window.addEventListener('keydown', handleGlobalKeydown)
  loadInitialDashboard(false)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleGlobalKeydown)
  deactivateDashboard()
})
</script>

<template>
  <div>
    <!-- Accessible Page Heading for View Transitions Focus Routing -->
    <div style="display: flex; align-items: baseline; justify-content: space-between; gap: 0.75rem; flex-wrap: wrap; margin-block-end: 1rem;">
      <div>
        <h1 tabindex="-1" data-view-heading style="font-size: clamp(1.2rem, 2vw, 1.5rem); font-weight: 700; letter-spacing: -0.025em;">
          {{ siteConfig.site_title || t('fleetTitle') }}
        </h1>
        <p style="font-size: 0.8rem; color: var(--text-muted); margin-block-start: 0.12rem;">
          {{ t('fleetSubtitle') }}
        </p>
      </div>
    </div>

    <!-- Top Summary Bento (Directly displays /api/servers stats) -->
    <section class="summary-bento" aria-label="Fleet Overview">
      <div class="stat-tile glass-panel">
        <div class="stat-tile__label">
          <span>{{ t('totalNodes') }}</span>
          <span aria-hidden="true">◈</span>
        </div>
        <div class="stat-tile__value">{{ stats.total }}</div>
        <div class="stat-tile__sub">
          {{ regionOptions.length }} Regions
        </div>
      </div>

      <div class="stat-tile glass-panel">
        <div class="stat-tile__label">
          <span>{{ t('onlineNodes') }}</span>
          <span style="color: var(--status-ok);" aria-hidden="true">●</span>
        </div>
        <div class="stat-tile__value" style="color: var(--status-ok);">{{ stats.online }}</div>
        <div class="stat-tile__sub">
          {{ stats.total > 0 ? ((stats.online / stats.total) * 100).toFixed(0) : 0 }}% Active
        </div>
      </div>

      <div class="stat-tile glass-panel">
        <div class="stat-tile__label">
          <span>{{ t('offlineNodes') }}</span>
          <span :style="stats.offline > 0 ? 'color: var(--status-danger);' : ''" aria-hidden="true">▲</span>
        </div>
        <div class="stat-tile__value" :style="stats.offline > 0 ? 'color: var(--status-danger);' : ''">
          {{ stats.offline }}
        </div>
        <div class="stat-tile__sub">&lt; 5m Heartbeat</div>
      </div>

      <div class="stat-tile glass-panel">
        <div class="stat-tile__label">
          <span>{{ t('liveDownlink') }} / {{ t('liveUplink') }}</span>
          <span style="color: var(--accent);" aria-hidden="true">⇅</span>
        </div>
        <div class="stat-tile__value mono" style="font-size: 1.12rem;">
          ↓ {{ formatSpeed(stats.globalSpeedIn) }}
        </div>
        <div class="stat-tile__sub mono">
          ↑ {{ formatSpeed(stats.globalSpeedOut) }}
        </div>
      </div>

      <div class="stat-tile glass-panel">
        <div class="stat-tile__label">
          <span>{{ t('totalTraffic') }}</span>
          <span aria-hidden="true">∑</span>
        </div>
        <div class="stat-tile__value mono" style="font-size: 1.12rem;">
          {{ formatBytes((Number(stats.globalNetRx) || 0) + (Number(stats.globalNetTx) || 0)) }}
        </div>
        <div class="stat-tile__sub mono">
          ↓{{ formatBytes(stats.globalNetRx) }} · ↑{{ formatBytes(stats.globalNetTx) }}
        </div>
      </div>
    </section>

    <!-- Semantic <search> Filter & View Mode Toolbar -->
    <search class="toolbar-bar glass-panel">
      <div class="search-box">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="var(--text-muted)" stroke-width="2" aria-hidden="true">
          <circle cx="11" cy="11" r="8" />
          <path d="m21 21-4.3-4.3" />
        </svg>
        <input
          ref="searchInputRef"
          v-model="searchQuery"
          type="search"
          class="search-box__input"
          :placeholder="t('searchPlaceholder')"
          :aria-label="t('searchPlaceholder')"
        >
        <button
          v-if="searchQuery"
          type="button"
          class="btn btn--ghost"
          style="min-block-size: 1.5rem; padding-inline: 0.35rem; font-size: 0.72rem;"
          :aria-label="t('clearSearch')"
          @click="searchQuery = ''"
        >✕</button>
      </div>

      <div class="toolbar-controls">
        <select v-if="groupOptions.length > 0" v-model="selectedGroup" class="filter-select" :aria-label="t('allGroups')">
          <option value="all">{{ t('allGroups') }}</option>
          <option v-for="g in groupOptions" :key="g" :value="g">{{ g }}</option>
        </select>

        <select v-if="regionOptions.length > 0" v-model="selectedRegion" class="filter-select" :aria-label="t('allRegions')">
          <option value="all">{{ t('allRegions') }}</option>
          <option v-for="r in regionOptions" :key="r" :value="r">{{ r }}</option>
        </select>

        <select v-model="selectedStatus" class="filter-select" :aria-label="t('statusAll')">
          <option value="all">{{ t('statusAll') }}</option>
          <option value="online">{{ t('statusOnline') }}</option>
          <option value="offline">{{ t('statusOffline') }}</option>
        </select>

        <select
          v-if="themeState.layout !== 'table'"
          v-model="sortBy"
          class="filter-select"
          :aria-label="t('sortDefault')"
        >
          <option value="default">{{ t('sortDefault') }}</option>
          <option value="cpu">{{ t('sortCpu') }}</option>
          <option value="ram">{{ t('sortRam') }}</option>
          <option value="net">{{ t('sortNet') }}</option>
          <option value="name">{{ t('sortName') }}</option>
        </select>

        <div class="segmented-group" role="group" :aria-label="t('layoutMode')">
          <button
            type="button"
            class="segmented-btn"
            :aria-pressed="themeState.layout === 'bento'"
            @click="updateThemeOption('layout', 'bento')"
          >{{ t('viewBento') }}</button>
          <button
            type="button"
            class="segmented-btn"
            :aria-pressed="themeState.layout === 'strip'"
            @click="updateThemeOption('layout', 'strip')"
          >{{ t('viewStrip') }}</button>
          <button
            type="button"
            class="segmented-btn"
            :aria-pressed="themeState.layout === 'table'"
            @click="updateThemeOption('layout', 'table')"
          >{{ t('viewTable') }}</button>
        </div>
      </div>
    </search>

    <!-- Error Exposure -->
    <section
      v-if="dashboardError"
      class="glass-panel"
      style="padding: 2rem; text-align: center;"
      role="alert"
    >
      <h2 style="font-size: 1rem; font-weight: 650; color: var(--status-danger); margin-block-end: 0.45rem;">
        {{ t('loadErrorTitle') }}
      </h2>
      <p class="mono" style="font-size: 0.8rem; color: var(--text-secondary); margin-block-end: 1rem;">
        {{ dashboardError }}
      </p>
      <button type="button" class="btn btn--primary" @click="loadInitialDashboard(true)">
        {{ t('retry') }}
      </button>
    </section>

    <!-- Loading State -->
    <div
      v-else-if="dashboardLoading && servers.length === 0"
      class="glass-panel"
      style="padding: 2.5rem; text-align: center; color: var(--text-muted);"
      role="status"
    >
      {{ t('wsConnecting') }}
    </div>

    <!-- Empty State -->
    <section
      v-else-if="filteredServers.length === 0"
      class="glass-panel"
      style="padding: 2.8rem 1.5rem; text-align: center;"
    >
      <h2 style="font-size: 1rem; font-weight: 650; margin-block-end: 0.35rem;">{{ t('noServersTitle') }}</h2>
      <p style="font-size: 0.82rem; color: var(--text-muted);">{{ t('noServersDesc') }}</p>
    </section>

    <!-- View 1: Bento Grid (Container-Query Cards + Below-the-fold content-visibility: auto) -->
    <section v-else-if="themeState.layout === 'bento'" class="fleet-grid" aria-label="Server Bento Grid">
      <ServerBentoCard
        v-for="(srv, idx) in filteredServers"
        :key="srv.id"
        :server="srv"
        :deferred="idx >= 12"
        @peek="(s) => (peekServerId = s.id)"
      />
    </section>

    <!-- View 2: Compact Horizon Strips -->
    <section v-else-if="themeState.layout === 'strip'" class="strip-stack" aria-label="Server Strip List">
      <ServerStripRow
        v-for="srv in filteredServers"
        :key="srv.id"
        :server="srv"
        @peek="(s) => (peekServerId = s.id)"
      />
    </section>

    <!-- View 3: Accessible Sortable Data Matrix -->
    <ServerDataTable
      v-else
      :servers="filteredServers"
      @peek="(s) => (peekServerId = s.id)"
    />

    <!-- Native <dialog closedby="any"> Quick Peek Sheet (Reuses subscribe=all!) -->
    <QuickPeekDialog :server-id="peekServerId" @close="peekServerId = ''" />
  </div>
</template>
