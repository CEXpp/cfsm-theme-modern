<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import TelemetryChart from '../components/TelemetryChart.vue'
import { useI18n } from '../composables/useI18n.js'
import { useServerCardData } from '../composables/useServerCardData.js'
import { useSiteConfig } from '../composables/useSiteConfig.js'
import { useTelemetryStore } from '../composables/useTelemetryStore.js'
import { useTheme } from '../composables/useTheme.js'
import { ALLOWED_HISTORY_HOURS } from '../utils/api.js'
import { redirectToAdminLogin } from '../utils/http.js'
import {
  calcUsagePercent,
  formatSpeed,
  getProbeDefinitions,
  hasValidDiskIo,
  parseGpuList,
  parseProbeTriState
} from '../utils/format.js'

const route = useRoute()
const { t, lang } = useI18n()
const { siteConfig, isAuthenticated } = useSiteConfig()
const {
  sysConfig,
  detailServer,
  detailHistory,
  detailHours,
  detailLoading,
  historyLoading,
  detailError,
  activateServerDetail,
  changeDetailHours,
  deactivateServerDetail
} = useTelemetryStore()
const { themeState } = useTheme()

const flagFailed = ref(false)
const osFailed = ref(false)

const RANGE_OPTIONS = [
  { hours: 0.167, label: '10m' },
  { hours: 0.5, label: '30m' },
  { hours: 1, label: '1h' },
  { hours: 6, label: '6h' },
  { hours: 12, label: '12h' },
  { hours: 24, label: '24h' },
  { hours: 48, label: '48h' },
  { hours: 96, label: '96h' },
  { hours: 168, label: '7d' }
].filter((o) => ALLOWED_HISTORY_HOURS.includes(o.hours))

const vm = useServerCardData(() => detailServer.value, {
  siteConfig,
  sysConfig,
  themeState,
  lang
})

const sortedHistory = computed(() => {
  const arr = Array.isArray(detailHistory.value) ? detailHistory.value : []
  return [...arr].sort((a, b) => Number(a.timestamp || 0) - Number(b.timestamp || 0))
})

const historyTimestamps = computed(() => sortedHistory.value.map((r) => Number(r.timestamp || 0)))

// 1. CPU Chart Series
const cpuSeries = computed(() => [
  {
    key: 'cpu',
    label: t('cpu'),
    color: 'var(--accent)',
    states: sortedHistory.value.map((r) => {
      const v = Number(r.cpu)
      return Number.isFinite(v) ? { state: 'ok', value: v } : { state: 'disabled', value: null }
    })
  }
])

// 2. Memory & Swap Chart Series
const memorySeries = computed(() => {
  const ramTotal = Number(detailServer.value?.ram_total || 0)
  const swapTotal = Number(detailServer.value?.swap_total || 0)
  const out = [
    {
      key: 'ram',
      label: t('ram'),
      color: 'var(--status-ok)',
      states: sortedHistory.value.map((r) => {
        const tot = Number(r.ram_total || ramTotal || 0)
        if (tot <= 0 || r.ram_used == null) return { state: 'disabled', value: null }
        return { state: 'ok', value: calcUsagePercent(r.ram_used, tot) }
      })
    }
  ]
  if (swapTotal > 0) {
    out.push({
      key: 'swap',
      label: t('swap'),
      color: 'var(--status-warn)',
      states: sortedHistory.value.map((r) => {
        const tot = Number(r.swap_total || swapTotal || 0)
        if (tot <= 0 || r.swap_used == null) return { state: 'disabled', value: null }
        return { state: 'ok', value: calcUsagePercent(r.swap_used, tot) }
      })
    })
  }
  return out
})

// 3. Throughput Chart Series
const netSeries = computed(() => [
  {
    key: 'rx',
    label: 'RX ↓',
    color: 'var(--status-ok)',
    states: sortedHistory.value.map((r) =>
      r.net_in_speed != null && Number.isFinite(Number(r.net_in_speed))
        ? { state: 'ok', value: Number(r.net_in_speed) }
        : { state: 'disabled', value: null }
    )
  },
  {
    key: 'tx',
    label: 'TX ↑',
    color: 'var(--accent)',
    states: sortedHistory.value.map((r) =>
      r.net_out_speed != null && Number.isFinite(Number(r.net_out_speed))
        ? { state: 'ok', value: Number(r.net_out_speed) }
        : { state: 'disabled', value: null }
    )
  }
])

// 4 & 5. Carrier & Custom Node Ping / Loss Series (reusing /api/history/all with strict tri-state!)
const probeDefs = computed(() => getProbeDefinitions(siteConfig))

const pingHistorySeries = computed(() =>
  probeDefs.value.map((def) => ({
    key: def.key,
    label: def.label,
    color: `var(${def.colorVar})`,
    states: sortedHistory.value.map((r) => parseProbeTriState(r[def.pingField], def.pingField in r))
  }))
)

const lossHistorySeries = computed(() =>
  probeDefs.value.map((def) => ({
    key: def.key,
    label: def.label,
    color: `var(${def.colorVar})`,
    states: sortedHistory.value.map((r) => parseProbeTriState(r[def.lossField], def.lossField in r))
  }))
)

// 6. Conditional Disk IO Series (Rendered ONLY when disk IO data exists)
const showDiskIoSection = computed(() => {
  if (vm.value?.validDiskIo) return true
  return sortedHistory.value.some((r) => hasValidDiskIo(r.disk))
})

const diskIoSeries = computed(() => {
  if (!showDiskIoSection.value) return []
  return [
    {
      key: 'read_bps',
      label: t('readSpeed'),
      color: 'var(--status-ok)',
      states: sortedHistory.value.map((r) =>
        r.disk && Number.isFinite(Number(r.disk.read_bps))
          ? { state: 'ok', value: Number(r.disk.read_bps) }
          : { state: 'disabled', value: null }
      )
    },
    {
      key: 'write_bps',
      label: t('writeSpeed'),
      color: 'var(--status-warn)',
      states: sortedHistory.value.map((r) =>
        r.disk && Number.isFinite(Number(r.disk.write_bps))
          ? { state: 'ok', value: Number(r.disk.write_bps) }
          : { state: 'disabled', value: null }
      )
    }
  ]
})

// 7. Conditional GPU Series (Parsed via JSON.parse on history rows)
const gpuSeries = computed(() => {
  const gpuMap = new Map()
  sortedHistory.value.forEach((row, idx) => {
    const list = parseGpuList(row.gpu_info)
    for (const g of list) {
      if (!gpuMap.has(g.id)) {
        gpuMap.set(g.id, {
          key: `gpu-${g.id}`,
          label: g.name,
          color: g.id === '0' ? 'var(--accent)' : 'var(--probe-bd)',
          states: Array.from({ length: sortedHistory.value.length }, () => ({ state: 'disabled', value: null }))
        })
      }
      if (g.info != null) {
        gpuMap.get(g.id).states[idx] = { state: 'ok', value: g.info }
      }
    }
  })
  return [...gpuMap.values()]
})

async function loadNode(id) {
  if (!id) return
  flagFailed.value = false
  osFailed.value = false
  try {
    await activateServerDetail(id, siteConfig.frontend_ws_timeout_minutes)
  } catch {
    // Error handled in detailError
  }
}

async function handleSelectHours(h) {
  if (h > 24 && !isAuthenticated.value) {
    redirectToAdminLogin(detailServer.value?._baseUrl || '')
    return
  }
  try {
    await changeDetailHours(h)
  } catch {
    // Handled by httpRequest / store
  }
}

watch(
  () => route.params.id,
  (newId) => {
    if (newId) loadNode(String(newId))
  }
)

onMounted(() => {
  if (route.params.id) {
    loadNode(String(route.params.id))
  }
})

onBeforeUnmount(() => {
  deactivateServerDetail()
})
</script>

<template>
  <div style="display: flex; flex-direction: column; gap: 1.1rem;">
    <!-- Back Navigation -->
    <div>
      <RouterLink to="/" class="btn" style="display: inline-flex;">
        <span aria-hidden="true">←</span>
        <span>{{ t('backToFleet') }}</span>
      </RouterLink>
    </div>

    <!-- Error Exposure -->
    <section
      v-if="detailError"
      class="glass-panel"
      style="padding: 2.2rem; text-align: center;"
      role="alert"
    >
      <h1 tabindex="-1" data-view-heading style="font-size: 1.05rem; font-weight: 650; color: var(--status-danger); margin-block-end: 0.45rem;">
        {{ t('detailNotFound') }}
      </h1>
      <p class="mono" style="font-size: 0.82rem; color: var(--text-secondary); margin-block-end: 1rem;">
        {{ detailError }}
      </p>
      <button type="button" class="btn btn--primary" @click="loadNode(String(route.params.id))">
        {{ t('retry') }}
      </button>
    </section>

    <div
      v-else-if="detailLoading && !vm"
      class="glass-panel"
      style="padding: 2.5rem; text-align: center; color: var(--text-muted);"
      role="status"
    >
      {{ t('wsConnecting') }}
    </div>

    <template v-else-if="vm">
      <!-- Hero Node Identity Card -->
      <section class="glass-panel" style="padding: 1.25rem 1.35rem; display: flex; flex-direction: column; gap: 1rem;">
        <div style="display: flex; align-items: flex-start; justify-content: space-between; gap: 0.9rem; flex-wrap: wrap;">
          <div style="display: flex; align-items: center; gap: 0.8rem; min-inline-size: 0;">
            <img
              v-if="vm.flagUrl && !flagFailed"
              :src="vm.flagUrl"
              :alt="vm.region"
              width="32"
              height="23"
              class="srv-flag"
              style="inline-size: 2rem; block-size: 1.45rem;"
              @error="flagFailed = true"
            >
            <img
              v-if="vm.osIconUrl && !osFailed"
              :src="vm.osIconUrl"
              alt=""
              width="28"
              height="28"
              class="srv-os-icon"
              style="inline-size: 1.75rem; block-size: 1.75rem;"
              @error="osFailed = true"
            >
            <div>
              <h1 tabindex="-1" data-view-heading style="font-size: clamp(1.2rem, 2.2vw, 1.55rem); font-weight: 700; letter-spacing: -0.02em;">
                {{ vm.name }}
              </h1>
              <div style="display: flex; align-items: center; gap: 0.45rem; flex-wrap: wrap; font-size: 0.78rem; color: var(--text-muted); margin-block-start: 0.18rem;">
                <span v-if="vm.group" class="meta-pill">{{ vm.group }}</span>
                <span>{{ vm.osName }}</span>
                <span v-if="vm.arch">· {{ vm.arch }}</span>
                <span v-if="vm.kernel">· {{ vm.kernel }}</span>
                <span v-for="tag in vm.tagsList" :key="tag" class="meta-pill">#{{ tag }}</span>
              </div>
            </div>
          </div>

          <div style="display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap;">
            <span v-if="vm.priceText" class="meta-pill">{{ vm.priceText }}</span>
            <span
              v-if="vm.expiryInfo"
              class="meta-pill"
              :class="{ 'meta-pill--urgent': vm.expiryInfo.urgent }"
            >{{ vm.expiryInfo.text }}</span>
            <span class="status-badge" :class="vm.online ? 'status-badge--online' : 'status-badge--offline'">
              <span aria-hidden="true">{{ vm.online ? '●' : '✕' }}</span>
              <span>{{ vm.online ? t('online') : t('offline') }}</span>
            </span>
          </div>
        </div>

        <!-- Live Core Metrics Grid -->
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(195px, 1fr)); gap: 0.7rem;">
          <div class="gauge-item">
            <div class="gauge-item__top">
              <span class="gauge-item__name">{{ t('cpu') }}</span>
              <span class="gauge-item__pct">{{ vm.cpuPct.toFixed(1) }}%</span>
            </div>
            <div class="meter-track">
              <div class="meter-fill" :style="{ inlineSize: `${vm.cpuPct}%` }"></div>
            </div>
            <div class="gauge-item__sub">{{ vm.cpuInfo || `${vm.cpuCores} Cores` }} · Load {{ vm.loadAvg }}</div>
          </div>

          <div class="gauge-item">
            <div class="gauge-item__top">
              <span class="gauge-item__name">{{ t('ram') }}</span>
              <span class="gauge-item__pct">{{ vm.ramPct.toFixed(1) }}%</span>
            </div>
            <div class="meter-track">
              <div class="meter-fill" :style="{ inlineSize: `${vm.ramPct}%` }"></div>
            </div>
            <div class="gauge-item__sub">
              {{ vm.ramUsedLabel }} / {{ vm.ramTotalLabel }}
              <template v-if="vm.hasSwap"> · Swap {{ vm.swapUsedLabel }}/{{ vm.swapTotalLabel }}</template>
            </div>
          </div>

          <div class="gauge-item">
            <div class="gauge-item__top">
              <span class="gauge-item__name">{{ t('disk') }}</span>
              <span class="gauge-item__pct">{{ vm.diskPct.toFixed(1) }}%</span>
            </div>
            <div class="meter-track">
              <div class="meter-fill" :style="{ inlineSize: `${vm.diskPct}%` }"></div>
            </div>
            <div class="gauge-item__sub">{{ vm.diskUsedLabel }} / {{ vm.diskTotalLabel }}</div>
          </div>

          <div class="gauge-item">
            <div class="gauge-item__top">
              <span class="gauge-item__name">{{ t('network') }}</span>
              <span class="gauge-item__pct">TCP {{ vm.tcpConn }} / UDP {{ vm.udpConn }}</span>
            </div>
            <div class="mono" style="font-size: 0.8rem; display: flex; justify-content: space-between;">
              <span style="color: var(--status-ok);">↓ {{ vm.speedInLabel }}</span>
              <span style="color: var(--accent);">↑ {{ vm.speedOutLabel }}</span>
            </div>
            <div class="gauge-item__sub">
              {{ t('processes') }} {{ vm.processes }} · {{ t('uptime') }} {{ vm.uptimeLabel }}
            </div>
          </div>
        </div>

        <!-- Hardware, Connectivity & Traffic Specs -->
        <dl style="display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 0.65rem; padding-block-start: 0.65rem; border-block-start: 1px solid var(--border-subtle); font-size: 0.77rem;">
          <div>
            <dt style="color: var(--text-muted);">{{ t('ipStack') }}</dt>
            <dd class="mono" style="font-weight: 600; margin-block-start: 0.15rem;">
              IPv4 {{ vm.ipv4 ? '✓' : '—' }} · IPv6 {{ vm.ipv6 ? '✓' : '—' }}
            </dd>
          </div>

          <div>
            <dt style="color: var(--text-muted);">{{ t('monthlyTraffic') }}</dt>
            <dd class="mono" style="font-weight: 600; margin-block-start: 0.15rem;">
              {{ vm.trafficUsedLabel }}
              <template v-if="vm.traffic.hasLimit"> / {{ vm.trafficLimitLabel }} ({{ vm.traffic.percent.toFixed(1) }}%)</template>
            </dd>
          </div>

          <div>
            <dt style="color: var(--text-muted);">{{ t('totalCumulativeTraffic') }}</dt>
            <dd class="mono" style="font-weight: 600; margin-block-start: 0.15rem;">
              ↓ {{ vm.rxTotalLabel }} · ↑ {{ vm.txTotalLabel }}
            </dd>
          </div>

          <div v-if="Number(detailServer?.reset_day) > 0">
            <dt style="color: var(--text-muted);">{{ t('resetDayLabel') }}</dt>
            <dd class="mono" style="font-weight: 600; margin-block-start: 0.15rem;">
              {{ t('everyMonthDay', { day: detailServer.reset_day }) }}
            </dd>
          </div>
        </dl>

        <!-- Live Tri-State Probe Cards (false hidden, null Timeout shown, 0 shown) -->
        <div v-if="vm.activeProbes.length > 0" style="padding-block-start: 0.65rem; border-block-start: 1px solid var(--border-subtle);">
          <h2 style="font-size: 0.8rem; font-weight: 600; color: var(--text-secondary); margin-block-end: 0.5rem;">
            {{ t('carrierLatency') }}
          </h2>
          <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 0.5rem;">
            <div
              v-for="p in vm.activeProbes"
              :key="p.key"
              class="gauge-item"
              :style="p.ping.state === 'timeout' ? 'border-color: color-mix(in oklab, var(--status-danger) 45%, var(--border-subtle));' : ''"
            >
              <div style="display: flex; align-items: center; justify-content: space-between; font-size: 0.75rem;">
                <span style="display: inline-flex; align-items: center; gap: 0.32rem; font-weight: 600;">
                  <span :style="{ backgroundColor: `var(${p.colorVar})` }" style="inline-size: 7px; block-size: 7px; border-radius: 50%;"></span>
                  {{ p.label }}
                </span>
                <span class="mono" :style="p.loss.state === 'timeout' ? 'color: var(--status-danger);' : 'color: var(--text-muted);'">
                  <template v-if="p.loss.state === 'timeout'">{{ t('timeout') }}</template>
                  <template v-else-if="p.loss.state === 'ok'">{{ p.loss.value.toFixed(1) }}%</template>
                </span>
              </div>
              <div class="mono" style="font-size: 1rem; font-weight: 700;" :style="p.ping.state === 'timeout' ? 'color: var(--status-danger);' : ''">
                <template v-if="p.ping.state === 'timeout'">{{ t('timeout') }}</template>
                <template v-else-if="p.ping.state === 'ok'">{{ Math.round(p.ping.value) }} ms</template>
                <template v-else>—</template>
              </div>
            </div>
          </div>
        </div>

        <!-- Live Disk IO Snapshot (Strictly hidden when disk IO object is absent) -->
        <div v-if="vm.validDiskIo && vm.diskIo" style="padding-block-start: 0.65rem; border-block-start: 1px solid var(--border-subtle);">
          <h2 style="font-size: 0.8rem; font-weight: 600; color: var(--text-secondary); margin-block-end: 0.5rem;">
            {{ t('diskIo') }}
          </h2>
          <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 0.5rem;" class="mono">
            <div class="gauge-item">
              <span style="font-size: 0.71rem; color: var(--text-muted);">{{ t('readSpeed') }}</span>
              <strong style="font-size: 0.92rem; color: var(--status-ok);">{{ formatSpeed(vm.diskIo.read_bps) }}</strong>
            </div>
            <div class="gauge-item">
              <span style="font-size: 0.71rem; color: var(--text-muted);">{{ t('writeSpeed') }}</span>
              <strong style="font-size: 0.92rem; color: var(--status-warn);">{{ formatSpeed(vm.diskIo.write_bps) }}</strong>
            </div>
            <div class="gauge-item">
              <span style="font-size: 0.71rem; color: var(--text-muted);">{{ t('iopsLabel') }}</span>
              <strong style="font-size: 0.92rem;">R {{ vm.diskIo.read_iops || 0 }} / W {{ vm.diskIo.write_iops || 0 }}</strong>
            </div>
            <div class="gauge-item">
              <span style="font-size: 0.71rem; color: var(--text-muted);">{{ t('awaitUtil') }}</span>
              <strong style="font-size: 0.92rem;">{{ Number(vm.diskIo.await_ms || 0).toFixed(1) }}ms · {{ Number(vm.diskIo.util || 0).toFixed(1) }}%</strong>
            </div>
          </div>
        </div>

        <!-- Live GPU Cards (Only when gpu_info is non-empty) -->
        <div v-if="vm.gpus.length > 0" style="padding-block-start: 0.65rem; border-block-start: 1px solid var(--border-subtle);">
          <h2 style="font-size: 0.8rem; font-weight: 600; color: var(--text-secondary); margin-block-end: 0.5rem;">
            {{ t('gpu') }}
          </h2>
          <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 0.5rem;">
            <div v-for="g in vm.gpus" :key="g.id" class="gauge-item">
              <div class="gauge-item__top">
                <span class="gauge-item__name">#{{ g.id }} {{ g.name }}</span>
                <span class="gauge-item__pct">{{ g.info != null ? `${g.info.toFixed(1)}%` : '—' }}</span>
              </div>
              <div v-if="g.info != null" class="meter-track">
                <div class="meter-fill" :style="{ inlineSize: `${Math.min(100, Math.max(0, g.info))}%` }"></div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- History Time-Range Toolbar (Strictly 0.167..168, queried ONLY on user switch) -->
      <div class="glass-panel" style="padding: 0.75rem 1rem; display: flex; align-items: center; justify-content: space-between; gap: 0.75rem; flex-wrap: wrap;">
        <div style="display: flex; align-items: center; gap: 0.5rem;">
          <h2 style="font-size: 0.88rem; font-weight: 650;">{{ t('historyRange') }}</h2>
          <span v-if="historyLoading" style="font-size: 0.75rem; color: var(--accent);">{{ t('wsConnecting') }}</span>
        </div>

        <div class="segmented-group" style="overflow-x: auto; max-inline-size: 100%;" role="group" :aria-label="t('historyRange')">
          <button
            v-for="opt in RANGE_OPTIONS"
            :key="opt.hours"
            type="button"
            class="segmented-btn mono"
            :aria-pressed="detailHours === opt.hours"
            :title="opt.hours > 24 && !isAuthenticated ? t('loginRequiredRange') : ''"
            @click="handleSelectHours(opt.hours)"
          >
            <span>{{ opt.label }}</span>
            <span v-if="opt.hours > 24 && !isAuthenticated" aria-hidden="true" style="font-size: 0.68rem;">🔒</span>
          </button>
        </div>
      </div>

      <!-- Multi-Series Telemetry Charts (All reusing the single /api/history/all payload!) -->
      <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 520px), 1fr)); gap: 0.95rem;">
        <TelemetryChart
          :title="t('cpu')"
          :timestamps="historyTimestamps"
          :series="cpuSeries"
          unit="%"
          :fixed-max="100"
        />

        <TelemetryChart
          :title="`${t('ram')}${vm.hasSwap ? ' / ' + t('swap') : ''}`"
          :timestamps="historyTimestamps"
          :series="memorySeries"
          unit="%"
          :fixed-max="100"
        />

        <TelemetryChart
          :title="t('network')"
          :timestamps="historyTimestamps"
          :series="netSeries"
          :format-value="(v) => formatSpeed(v)"
        />

        <TelemetryChart
          :title="`${t('carrierLatency')} — ${t('pingTab')}`"
          :timestamps="historyTimestamps"
          :series="pingHistorySeries"
          unit=" ms"
          :format-value="(v) => `${Math.round(v)} ms`"
        />

        <TelemetryChart
          :title="`${t('carrierLatency')} — ${t('lossTab')}`"
          :timestamps="historyTimestamps"
          :series="lossHistorySeries"
          unit="%"
          :fixed-max="100"
        />

        <TelemetryChart
          v-if="showDiskIoSection"
          :title="t('diskIo')"
          :timestamps="historyTimestamps"
          :series="diskIoSeries"
          :format-value="(v) => formatSpeed(v)"
        />

        <TelemetryChart
          v-if="gpuSeries.length > 0"
          :title="t('gpu')"
          :timestamps="historyTimestamps"
          :series="gpuSeries"
          unit="%"
          :fixed-max="100"
        />
      </div>
    </template>
  </div>
</template>
