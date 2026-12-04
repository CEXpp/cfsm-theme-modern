<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from '../composables/useI18n.js'
import { buildServerViewModel } from '../composables/useServerCardData.js'
import { useSiteConfig } from '../composables/useSiteConfig.js'
import { useTelemetryStore } from '../composables/useTelemetryStore.js'
import { useTheme } from '../composables/useTheme.js'
import { closeDialogAnimated, wireDialogLightDismiss } from '../utils/dialog.js'
import { formatSpeed } from '../utils/format.js'
import LatencySparkline from './LatencySparkline.vue'

const props = defineProps({
  serverId: { type: String, default: '' }
})

const emit = defineEmits(['close'])

const router = useRouter()
const { t, lang } = useI18n()
const { siteConfig } = useSiteConfig()
const { servers, sysConfig } = useTelemetryStore()
const { themeState } = useTheme()

const dialogRef = ref(null)
let cleanupWire = null

// Reuses Dashboard's live reactive servers[] stream (subscribe=all) — zero extra WS or REST!
const liveServer = computed(() => {
  if (!props.serverId) return null
  return servers.value.find((s) => s.id === props.serverId) || null
})

const vm = computed(() =>
  buildServerViewModel(liveServer.value, {
    siteConfig,
    sysConfig,
    themeState,
    lang: lang.value
  })
)

onMounted(() => {
  if (dialogRef.value) {
    cleanupWire = wireDialogLightDismiss(dialogRef.value, requestClose)
    dialogRef.value.addEventListener('close', () => {
      dialogRef.value.returnValue = ''
      emit('close')
    })
    if (props.serverId && !dialogRef.value.open) {
      dialogRef.value.showModal()
    }
  }
})

onBeforeUnmount(() => {
  cleanupWire?.()
})

watch(
  () => props.serverId,
  async (id) => {
    const el = dialogRef.value
    if (!el) return
    if (id && !el.open) {
      el.showModal()
    } else if (!id && el.open) {
      await closeDialogAnimated(el)
    }
  }
)

async function requestClose() {
  if (dialogRef.value?.open) {
    await closeDialogAnimated(dialogRef.value)
  } else {
    emit('close')
  }
}

async function goFullDetail() {
  const id = props.serverId
  await requestClose()
  if (id) {
    router.push(`/server/${encodeURIComponent(id)}`)
  }
}
</script>

<template>
  <dialog
    ref="dialogRef"
    class="modern-dialog modern-dialog--sheet"
    closedby="any"
    aria-labelledby="peek-sheet-title"
  >
    <div v-if="vm" class="dialog-shell">
      <div class="dialog-header">
        <div style="display: flex; align-items: center; gap: 0.6rem; min-inline-size: 0;">
          <img v-if="vm.flagUrl" :src="vm.flagUrl" :alt="vm.region" width="24" height="17" class="srv-flag">
          <div style="min-inline-size: 0;">
            <h1 id="peek-sheet-title" style="font-size: 1.05rem; font-weight: 650; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
              {{ vm.name }}
            </h1>
            <p style="font-size: 0.76rem; color: var(--text-muted);">
              {{ vm.osName }} <template v-if="vm.arch">· {{ vm.arch }}</template> · {{ vm.uptimeLabel }}
            </p>
          </div>
        </div>

        <button type="button" class="btn btn--ghost" :aria-label="t('close')" @click="requestClose">
          ✕
        </button>
      </div>

      <div class="dialog-body">
        <!-- Live gauges -->
        <div style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.65rem;">
          <div class="gauge-item">
            <div class="gauge-item__top">
              <span class="gauge-item__name">{{ t('cpu') }}</span>
              <span class="gauge-item__pct">{{ vm.cpuPct.toFixed(1) }}%</span>
            </div>
            <div class="meter-track">
              <div class="meter-fill" :style="{ inlineSize: `${vm.cpuPct}%` }"></div>
            </div>
            <div class="gauge-item__sub">{{ vm.cpuInfo || `${vm.cpuCores} Cores` }}</div>
          </div>

          <div class="gauge-item">
            <div class="gauge-item__top">
              <span class="gauge-item__name">{{ t('ram') }}</span>
              <span class="gauge-item__pct">{{ vm.ramPct.toFixed(1) }}%</span>
            </div>
            <div class="meter-track">
              <div class="meter-fill" :style="{ inlineSize: `${vm.ramPct}%` }"></div>
            </div>
            <div class="gauge-item__sub">{{ vm.ramUsedLabel }} / {{ vm.ramTotalLabel }}</div>
          </div>

          <div v-if="vm.hasSwap" class="gauge-item">
            <div class="gauge-item__top">
              <span class="gauge-item__name">{{ t('swap') }}</span>
              <span class="gauge-item__pct">{{ vm.swapPct.toFixed(1) }}%</span>
            </div>
            <div class="meter-track">
              <div class="meter-fill" :style="{ inlineSize: `${vm.swapPct}%` }"></div>
            </div>
            <div class="gauge-item__sub">{{ vm.swapUsedLabel }} / {{ vm.swapTotalLabel }}</div>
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
        </div>

        <!-- Throughput & Connections -->
        <div class="net-strip">
          <span class="net-dir net-dir--down">↓ {{ vm.speedInLabel }}</span>
          <span class="net-dir net-dir--up">↑ {{ vm.speedOutLabel }}</span>
          <span style="color: var(--text-muted);">TCP {{ vm.tcpConn }} / UDP {{ vm.udpConn }}</span>
        </div>

        <!-- Conditional Disk IO -->
        <div v-if="vm.validDiskIo && vm.diskIo" class="gauge-item">
          <div class="gauge-item__top">
            <span class="gauge-item__name">{{ t('diskIo') }}</span>
            <span class="gauge-item__pct">Util {{ Number(vm.diskIo.util || 0).toFixed(1) }}%</span>
          </div>
          <div class="mono" style="font-size: 0.74rem; color: var(--text-secondary); display: flex; justify-content: space-between;">
            <span>R {{ formatSpeed(vm.diskIo.read_bps) }} ({{ vm.diskIo.read_iops || 0 }} IOPS)</span>
            <span>W {{ formatSpeed(vm.diskIo.write_bps) }} ({{ vm.diskIo.write_iops || 0 }} IOPS)</span>
          </div>
        </div>

        <!-- Conditional GPUs -->
        <div v-if="vm.gpus.length > 0" style="display: flex; flex-direction: column; gap: 0.4rem;">
          <span style="font-size: 0.76rem; font-weight: 600; color: var(--text-secondary);">{{ t('gpu') }}</span>
          <div v-for="g in vm.gpus" :key="g.id" class="gauge-item">
            <div class="gauge-item__top">
              <span class="gauge-item__name">{{ g.name }}</span>
              <span class="gauge-item__pct">{{ g.info != null ? `${g.info.toFixed(1)}%` : '—' }}</span>
            </div>
            <div v-if="g.info != null" class="meter-track">
              <div class="meter-fill" :style="{ inlineSize: `${Math.min(100, Math.max(0, g.info))}%` }"></div>
            </div>
          </div>
        </div>

        <!-- Carrier Probes -->
        <div v-if="vm.activeProbes.length > 0" style="display: flex; flex-direction: column; gap: 0.45rem;">
          <span style="font-size: 0.76rem; font-weight: 600; color: var(--text-secondary);">{{ t('carrierLatency') }}</span>
          <div class="probe-row">
            <span
              v-for="p in vm.activeProbes"
              :key="p.key"
              class="probe-chip"
              :class="{ 'probe-chip--timeout': p.ping.state === 'timeout' }"
            >
              <span class="probe-chip__dot" :style="{ backgroundColor: `var(${p.colorVar})` }"></span>
              <span>{{ p.label }}</span>
              <strong class="mono">
                <template v-if="p.ping.state === 'timeout'">{{ t('timeout') }}</template>
                <template v-else-if="p.ping.state === 'ok'">{{ Math.round(p.ping.value) }}ms</template>
              </strong>
              <span v-if="p.loss.state === 'ok'" class="mono" style="color: var(--text-muted);">
                ({{ p.loss.value.toFixed(1) }}%)
              </span>
              <span v-else-if="p.loss.state === 'timeout'" class="mono" style="color: var(--status-danger);">
                ({{ t('timeout') }})
              </span>
            </span>
          </div>
        </div>

        <LatencySparkline
          v-if="vm.canShowSparkline"
          :ping-window="vm.pingWindow"
          :loss-window="vm.lossWindow"
          :site-config="siteConfig"
        />
      </div>

      <div class="dialog-footer">
        <button type="button" class="btn" @click="requestClose">{{ t('close') }}</button>
        <button type="button" class="btn btn--primary" autofocus @click="goFullDetail">
          {{ t('openDetail') }} →
        </button>
      </div>
    </div>
  </dialog>
</template>
