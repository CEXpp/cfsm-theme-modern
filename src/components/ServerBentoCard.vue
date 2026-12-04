<script setup>
import { ref } from 'vue'
import { useI18n } from '../composables/useI18n.js'
import { useServerCardData } from '../composables/useServerCardData.js'
import { useSiteConfig } from '../composables/useSiteConfig.js'
import { useTelemetryStore } from '../composables/useTelemetryStore.js'
import { useTheme } from '../composables/useTheme.js'
import LatencySparkline from './LatencySparkline.vue'

const props = defineProps({
  server: { type: Object, required: true },
  deferred: { type: Boolean, default: false }
})

const emit = defineEmits(['peek'])

const { t, lang } = useI18n()
const { siteConfig } = useSiteConfig()
const { sysConfig } = useTelemetryStore()
const { themeState } = useTheme()

const flagFailed = ref(false)
const osIconFailed = ref(false)

const vm = useServerCardData(() => props.server, {
  siteConfig,
  sysConfig,
  themeState,
  lang
})

function meterLevel(pct) {
  if (pct >= 88) return 'high'
  if (pct >= 70) return 'warn'
  return 'normal'
}
</script>

<template>
  <div v-if="vm" class="bento-cell" :class="{ 'bento-cell--deferred': deferred }">
    <article class="srv-card glass-panel" :class="{ 'srv-card--offline': !vm.online }">
      <!-- Card Header -->
      <header class="srv-card__header">
        <div class="srv-identity">
          <img
            v-if="vm.flagUrl && !flagFailed"
            :src="vm.flagUrl"
            :alt="vm.region"
            width="23"
            height="17"
            loading="lazy"
            class="srv-flag"
            @error="flagFailed = true"
          >
          <img
            v-if="vm.osIconUrl && !osIconFailed"
            :src="vm.osIconUrl"
            alt=""
            width="20"
            height="20"
            loading="lazy"
            class="srv-os-icon"
            @error="osIconFailed = true"
          >
          <div class="srv-title-wrap">
            <h3 class="srv-title">
              <RouterLink :to="`/server/${encodeURIComponent(vm.id)}`" class="card-link">
                {{ vm.name }}
              </RouterLink>
            </h3>
            <div class="srv-meta-line">
              <span v-if="vm.group">{{ vm.group }}</span>
              <span v-if="vm.group && vm.osName" aria-hidden="true">·</span>
              <span>{{ vm.osName }}</span>
              <span v-if="vm.cpuCores > 0" aria-hidden="true">·</span>
              <span v-if="vm.cpuCores > 0">{{ vm.cpuCores }}C</span>
            </div>
          </div>
        </div>

        <div style="display: flex; align-items: center; gap: 0.35rem; flex-shrink: 0;">
          <button
            type="button"
            class="btn btn--ghost"
            style="min-block-size: 1.7rem; padding-inline: 0.48rem; font-size: 0.72rem;"
            :aria-label="`${t('quickPeek')} ${vm.name}`"
            @click.stop="emit('peek', vm.raw)"
          >
            {{ t('quickPeek') }}
          </button>

          <span
            class="status-badge"
            :class="vm.online ? 'status-badge--online' : 'status-badge--offline'"
          >
            <svg v-if="vm.online" width="8" height="8" viewBox="0 0 8 8" aria-hidden="true">
              <circle cx="4" cy="4" r="3.5" fill="currentColor" />
            </svg>
            <svg v-else width="9" height="9" viewBox="0 0 10 10" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
              <path d="M2 2l6 6M8 2L2 8" />
            </svg>
            <span>{{ vm.online ? t('online') : t('offline') }}</span>
          </span>
        </div>
      </header>

      <!-- Resource Gauges (Container-Query Responsive) -->
      <div class="gauge-grid">
        <div class="gauge-item">
          <div class="gauge-item__top">
            <span class="gauge-item__name">{{ t('cpu') }}</span>
            <span class="gauge-item__pct">{{ vm.cpuPct.toFixed(1) }}%</span>
          </div>
          <div class="meter-track" role="progressbar" :aria-label="t('cpu')" :aria-valuenow="Math.round(vm.cpuPct)" aria-valuemin="0" aria-valuemax="100">
            <div class="meter-fill" :data-level="meterLevel(vm.cpuPct)" :style="{ inlineSize: `${vm.cpuPct}%` }"></div>
          </div>
          <div class="gauge-item__sub">Load {{ vm.loadAvg.split(' ')[0] || '—' }}</div>
        </div>

        <div class="gauge-item">
          <div class="gauge-item__top">
            <span class="gauge-item__name">{{ t('ram') }}</span>
            <span class="gauge-item__pct">{{ vm.ramPct.toFixed(1) }}%</span>
          </div>
          <div class="meter-track" role="progressbar" :aria-label="t('ram')" :aria-valuenow="Math.round(vm.ramPct)" aria-valuemin="0" aria-valuemax="100">
            <div class="meter-fill" :data-level="meterLevel(vm.ramPct)" :style="{ inlineSize: `${vm.ramPct}%` }"></div>
          </div>
          <div class="gauge-item__sub">{{ vm.ramUsedLabel }} / {{ vm.ramTotalLabel }}</div>
        </div>

        <div class="gauge-item">
          <div class="gauge-item__top">
            <span class="gauge-item__name">{{ t('disk') }}</span>
            <span class="gauge-item__pct">{{ vm.diskPct.toFixed(0) }}%</span>
          </div>
          <div class="meter-track" role="progressbar" :aria-label="t('disk')" :aria-valuenow="Math.round(vm.diskPct)" aria-valuemin="0" aria-valuemax="100">
            <div class="meter-fill" :data-level="meterLevel(vm.diskPct)" :style="{ inlineSize: `${vm.diskPct}%` }"></div>
          </div>
          <div class="gauge-item__sub">{{ vm.diskUsedLabel }} / {{ vm.diskTotalLabel }}</div>
        </div>
      </div>

      <!-- Live Network Throughput -->
      <div class="net-strip">
        <span class="net-dir net-dir--down">
          <span aria-hidden="true">↓</span>
          <span>{{ vm.speedInLabel }}</span>
        </span>
        <span class="net-dir net-dir--up">
          <span aria-hidden="true">↑</span>
          <span>{{ vm.speedOutLabel }}</span>
        </span>
      </div>

      <!-- Optional Monthly Traffic Quota Progress -->
      <div v-if="vm.showTraffic" style="display: flex; flex-direction: column; gap: 0.26rem; font-size: 0.71rem;">
        <div style="display: flex; justify-content: space-between; color: var(--text-secondary);" class="tabular">
          <span>{{ t('monthlyTraffic') }}: {{ vm.trafficUsedLabel }}<template v-if="vm.traffic.hasLimit"> / {{ vm.trafficLimitLabel }}</template></span>
          <span v-if="vm.traffic.hasLimit" class="mono">{{ vm.traffic.percent.toFixed(1) }}%</span>
          <span v-else class="mono">↓{{ vm.rxMonthlyLabel }} ↑{{ vm.txMonthlyLabel }}</span>
        </div>
        <div v-if="vm.traffic.hasLimit" class="meter-track">
          <div class="meter-fill" :data-level="meterLevel(vm.traffic.percent)" :style="{ inlineSize: `${vm.traffic.percent}%` }"></div>
        </div>
      </div>

      <!-- Tri-state Carrier Probes (false hidden, null Timeout shown, 0 shown) -->
      <div v-if="vm.activeProbes.length > 0 && !vm.canShowSparkline" class="probe-row">
        <span
          v-for="p in vm.activeProbes.slice(0, 4)"
          :key="p.key"
          class="probe-chip"
          :class="{ 'probe-chip--timeout': p.ping.state === 'timeout' }"
        >
          <span class="probe-chip__dot" :style="{ backgroundColor: `var(${p.colorVar})` }" aria-hidden="true"></span>
          <span>{{ p.label }}</span>
          <strong class="mono">
            <template v-if="p.ping.state === 'timeout'">{{ t('timeout') }}</template>
            <template v-else-if="p.ping.state === 'ok'">{{ Math.round(p.ping.value) }}ms</template>
            <template v-else-if="p.loss.state === 'ok'">{{ p.loss.value.toFixed(0) }}%</template>
            <template v-else>{{ t('timeout') }}</template>
          </strong>
        </span>
      </div>

      <!-- Strictly servers[].ping / servers[].loss Window Sparkline -->
      <LatencySparkline
        v-if="vm.canShowSparkline"
        :ping-window="vm.pingWindow"
        :loss-window="vm.lossWindow"
        :site-config="siteConfig"
      />

      <!-- Card Footer -->
      <footer class="srv-card__footer">
        <div class="pill-cluster">
          <span v-if="vm.priceText" class="meta-pill">{{ vm.priceText }}</span>
          <span
            v-if="vm.expiryInfo"
            class="meta-pill"
            :class="{ 'meta-pill--urgent': vm.expiryInfo.urgent }"
          >
            {{ vm.expiryInfo.text }}
          </span>
          <span v-for="tag in vm.tagsList.slice(0, 2)" :key="tag" class="meta-pill">#{{ tag }}</span>
          <span v-if="vm.gpus.length > 0" class="meta-pill">GPU ×{{ vm.gpus.length }}</span>
        </div>

        <span class="mono" style="white-space: nowrap;">{{ vm.uptimeLabel }}</span>
      </footer>
    </article>
  </div>
</template>
