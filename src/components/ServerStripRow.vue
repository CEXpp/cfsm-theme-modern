<script setup>
import { ref } from 'vue'
import { useI18n } from '../composables/useI18n.js'
import { useServerCardData } from '../composables/useServerCardData.js'
import { useSiteConfig } from '../composables/useSiteConfig.js'
import { useTelemetryStore } from '../composables/useTelemetryStore.js'
import { useTheme } from '../composables/useTheme.js'

const props = defineProps({
  server: { type: Object, required: true }
})

const emit = defineEmits(['peek'])

const { t, lang } = useI18n()
const { siteConfig } = useSiteConfig()
const { sysConfig } = useTelemetryStore()
const { themeState } = useTheme()

const flagFailed = ref(false)
const osFailed = ref(false)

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
  <article v-if="vm" class="strip-row glass-panel" :class="{ 'srv-card--offline': !vm.online }">
    <!-- Identity -->
    <div style="display: flex; align-items: center; gap: 0.6rem; min-inline-size: 0;">
      <span
        class="status-badge"
        :class="vm.online ? 'status-badge--online' : 'status-badge--offline'"
      >
        <span aria-hidden="true">{{ vm.online ? '●' : '✕' }}</span>
        <span>{{ vm.online ? t('online') : t('offline') }}</span>
      </span>

      <img
        v-if="vm.flagUrl && !flagFailed"
        :src="vm.flagUrl"
        :alt="vm.region"
        width="20"
        height="15"
        loading="lazy"
        class="srv-flag"
        @error="flagFailed = true"
      >
      <img
        v-if="vm.osIconUrl && !osFailed"
        :src="vm.osIconUrl"
        alt=""
        width="18"
        height="18"
        loading="lazy"
        class="srv-os-icon"
        @error="osFailed = true"
      >

      <div style="min-inline-size: 0;">
        <h3 class="srv-title" style="font-size: 0.88rem;">
          <RouterLink :to="`/server/${encodeURIComponent(vm.id)}`" class="card-link">
            {{ vm.name }}
          </RouterLink>
        </h3>
        <div class="srv-meta-line">
          <span v-if="vm.group">{{ vm.group }}</span>
          <span v-if="vm.group" aria-hidden="true">·</span>
          <span>{{ vm.uptimeLabel }}</span>
          <span v-if="vm.priceText" aria-hidden="true">·</span>
          <span v-if="vm.priceText">{{ vm.priceText }}</span>
        </div>
      </div>
    </div>

    <!-- CPU -->
    <div style="display: flex; flex-direction: column; gap: 0.22rem;">
      <div style="display: flex; justify-content: space-between; font-size: 0.72rem;" class="tabular">
        <span style="color: var(--text-muted);">CPU</span>
        <span class="mono">{{ vm.cpuPct.toFixed(1) }}%</span>
      </div>
      <div class="meter-track">
        <div class="meter-fill" :data-level="meterLevel(vm.cpuPct)" :style="{ inlineSize: `${vm.cpuPct}%` }"></div>
      </div>
    </div>

    <!-- RAM -->
    <div style="display: flex; flex-direction: column; gap: 0.22rem;">
      <div style="display: flex; justify-content: space-between; font-size: 0.72rem;" class="tabular">
        <span style="color: var(--text-muted);">RAM</span>
        <span class="mono">{{ vm.ramPct.toFixed(1) }}%</span>
      </div>
      <div class="meter-track">
        <div class="meter-fill" :data-level="meterLevel(vm.ramPct)" :style="{ inlineSize: `${vm.ramPct}%` }"></div>
      </div>
    </div>

    <!-- Disk -->
    <div style="display: flex; flex-direction: column; gap: 0.22rem;">
      <div style="display: flex; justify-content: space-between; font-size: 0.72rem;" class="tabular">
        <span style="color: var(--text-muted);">SSD</span>
        <span class="mono">{{ vm.diskPct.toFixed(0) }}%</span>
      </div>
      <div class="meter-track">
        <div class="meter-fill" :data-level="meterLevel(vm.diskPct)" :style="{ inlineSize: `${vm.diskPct}%` }"></div>
      </div>
    </div>

    <!-- Throughput -->
    <div class="mono" style="font-size: 0.75rem; display: flex; flex-direction: column; gap: 0.12rem;">
      <span style="color: var(--status-ok);">↓ {{ vm.speedInLabel }}</span>
      <span style="color: var(--accent);">↑ {{ vm.speedOutLabel }}</span>
    </div>

    <!-- Quick Peek Action -->
    <div style="display: flex; align-items: center; gap: 0.4rem; justify-content: flex-end;">
      <button
        type="button"
        class="btn"
        style="min-block-size: 1.85rem; padding-inline: 0.58rem; font-size: 0.74rem;"
        @click.stop="emit('peek', vm.raw)"
      >
        {{ t('quickPeek') }}
      </button>
    </div>
  </article>
</template>
