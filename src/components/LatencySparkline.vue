<script setup>
import { computed, ref } from 'vue'
import { useI18n } from '../composables/useI18n.js'
import { parseProbeTriState } from '../utils/format.js'

const props = defineProps({
  pingWindow: { type: Array, default: () => [] },
  lossWindow: { type: Array, default: () => [] },
  siteConfig: { type: Object, required: true }
})

const { t } = useI18n()
const mode = ref('ping') // 'ping' | 'loss'

const CARRIERS = computed(() => [
  { key: 'ct', label: props.siteConfig?.custom_ct_name || 'CT', color: 'var(--probe-ct)' },
  { key: 'cu', label: props.siteConfig?.custom_cu_name || 'CU', color: 'var(--probe-cu)' },
  { key: 'cm', label: props.siteConfig?.custom_cm_name || 'CM', color: 'var(--probe-cm)' },
  { key: 'bd', label: props.siteConfig?.custom_bd_name || 'BGP', color: 'var(--probe-bd)' }
])

const activePoints = computed(() => {
  const arr = mode.value === 'loss' ? props.lossWindow : props.pingWindow
  return Array.isArray(arr) ? [...arr].sort((a, b) => Number(a.ts || 0) - Number(b.ts || 0)) : []
})

const seriesList = computed(() => {
  const pts = activePoints.value
  if (pts.length === 0) return []

  const minTs = Number(pts[0]?.ts || 0)
  const maxTs = Number(pts[pts.length - 1]?.ts || minTs)
  const tsSpan = Math.max(1, maxTs - minTs)

  // Compute global max value across enabled numeric samples
  let maxVal = mode.value === 'loss' ? 10 : 50
  for (const pt of pts) {
    for (const c of CARRIERS.value) {
      const tri = parseProbeTriState(pt?.[c.key], c.key in (pt || {}))
      if (tri.state === 'ok' && tri.value > maxVal) {
        maxVal = tri.value
      }
    }
  }
  if (mode.value === 'loss') maxVal = Math.min(100, Math.max(5, maxVal * 1.1))
  else maxVal = Math.max(20, maxVal * 1.12)

  const W = 240
  const H = 44
  const padY = 5

  const out = []
  for (const c of CARRIERS.value) {
    let hasAnySampleOrTimeout = false
    let latestState = { state: 'disabled', value: null }
    const segments = []
    let currentSeg = []

    pts.forEach((pt, idx) => {
      const tri = parseProbeTriState(pt?.[c.key], c.key in (pt || {}))
      if (tri.state === 'disabled') {
        if (currentSeg.length > 0) {
          segments.push(currentSeg)
          currentSeg = []
        }
        return
      }

      hasAnySampleOrTimeout = true
      latestState = tri

      if (tri.state === 'timeout') {
        // Explicit gap on null timeout — never draw null as 0, and keep carrier in legend!
        if (currentSeg.length > 0) {
          segments.push(currentSeg)
          currentSeg = []
        }
        return
      }

      const x = pts.length === 1 ? W / 2 : ((Number(pt.ts || minTs) - minTs) / tsSpan) * W
      const y = H - padY - (tri.value / maxVal) * (H - padY * 2)
      currentSeg.push(`${x.toFixed(1)},${y.toFixed(1)}`)
      if (idx === pts.length - 1 && currentSeg.length > 0) {
        segments.push(currentSeg)
        currentSeg = []
      }
    })
    if (currentSeg.length > 0) segments.push(currentSeg)

    if (hasAnySampleOrTimeout) {
      out.push({
        ...c,
        latestState,
        polylines: segments.filter((s) => s.length >= 2).map((s) => s.join(' ')),
        dots: segments.filter((s) => s.length === 1).map((s) => {
          const [cx, cy] = s[0].split(',')
          return { cx, cy }
        })
      })
    }
  }
  return out
})
</script>

<template>
  <div v-if="seriesList.length > 0" class="sparkline-block" style="display: flex; flex-direction: column; gap: 0.35rem;">
    <div style="display: flex; align-items: center; justify-content: space-between; gap: 0.4rem;">
      <span style="font-size: 0.69rem; color: var(--text-muted); font-weight: 550;">
        {{ t('latencyWindow') }}
      </span>
      <div style="display: inline-flex; gap: 0.2rem;">
        <button
          v-if="pingWindow.length > 0"
          type="button"
          class="meta-pill"
          :style="mode === 'ping' ? 'border-color: var(--accent); color: var(--accent);' : ''"
          @click.stop="mode = 'ping'"
        >RTT</button>
        <button
          v-if="lossWindow.length > 0"
          type="button"
          class="meta-pill"
          :style="mode === 'loss' ? 'border-color: var(--accent); color: var(--accent);' : ''"
          @click.stop="mode = 'loss'"
        >Loss</button>
      </div>
    </div>

    <svg
      viewBox="0 0 240 44"
      width="240"
      height="44"
      style="inline-size: 100%; block-size: 42px; background: var(--bg-elevated); border-radius: 6px; border: 1px solid var(--border-subtle);"
      aria-hidden="true"
    >
      <line x1="0" y1="22" x2="240" y2="22" stroke="var(--border-subtle)" stroke-dasharray="3 3" stroke-width="0.8" />
      <g v-for="s in seriesList" :key="s.key">
        <polyline
          v-for="(pts, idx) in s.polylines"
          :key="idx"
          :points="pts"
          fill="none"
          :stroke="s.color"
          stroke-width="1.65"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
        <circle
          v-for="(d, idx) in s.dots"
          :key="`d-${idx}`"
          :cx="d.cx"
          :cy="d.cy"
          r="2"
          :fill="s.color"
        />
      </g>
    </svg>

    <div style="display: flex; flex-wrap: wrap; gap: 0.42rem; font-size: 0.68rem;" class="tabular">
      <span
        v-for="s in seriesList"
        :key="s.key"
        style="display: inline-flex; align-items: center; gap: 0.24rem;"
        :style="s.latestState.state === 'timeout' ? 'color: var(--status-danger);' : 'color: var(--text-secondary);'"
      >
        <span :style="{ backgroundColor: s.color }" style="inline-size: 6px; block-size: 6px; border-radius: 50%;"></span>
        <span>{{ s.label }}</span>
        <strong class="mono">
          <template v-if="s.latestState.state === 'timeout'">{{ t('timeout') }}</template>
          <template v-else-if="mode === 'loss'">{{ s.latestState.value.toFixed(1) }}%</template>
          <template v-else>{{ Math.round(s.latestState.value) }}ms</template>
        </strong>
      </span>
    </div>
  </div>
</template>
