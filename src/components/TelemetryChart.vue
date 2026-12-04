<script setup>
import { computed, ref } from 'vue'
import { useI18n } from '../composables/useI18n.js'

const props = defineProps({
  title: { type: String, required: true },
  subtitle: { type: String, default: '' },
  timestamps: { type: Array, required: true }, // number[]
  series: { type: Array, required: true }, // Array<{ key, label, color, states: Array<{ state: 'ok'|'timeout'|'disabled', value: number|null }> }>
  unit: { type: String, default: '%' },
  formatValue: { type: Function, default: null },
  fixedMax: { type: Number, default: 0 }
})

const { t } = useI18n()
const hoverIdx = ref(-1)

const W = 680
const H = 190
const PAD = { top: 14, right: 14, bottom: 26, left: 48 }
const plotW = W - PAD.left - PAD.right
const plotH = H - PAD.top - PAD.bottom

function fmtVal(val) {
  if (props.formatValue) return props.formatValue(val)
  if (val == null || !Number.isFinite(val)) return '—'
  return `${val.toFixed(val >= 100 ? 0 : 1)}${props.unit}`
}

function fmtTime(ts) {
  const d = new Date(Number(ts || 0))
  if (Number.isNaN(d.getTime())) return ''
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  const ss = String(d.getSeconds()).padStart(2, '0')
  return `${hh}:${mm}:${ss}`
}

const visibleSeries = computed(() =>
  props.series.filter((s) => s.states?.some((st) => st.state === 'ok' || st.state === 'timeout'))
)

const yMax = computed(() => {
  if (props.fixedMax > 0) return props.fixedMax
  let max = 10
  for (const s of visibleSeries.value) {
    for (const st of s.states || []) {
      if (st.state === 'ok' && Number.isFinite(st.value) && st.value > max) {
        max = st.value
      }
    }
  }
  return max * 1.15
})

const xCoords = computed(() => {
  const tsArr = props.timestamps
  const n = tsArr.length
  if (n === 0) return []
  if (n === 1) return [PAD.left + plotW / 2]
  const minT = Number(tsArr[0])
  const maxT = Number(tsArr[n - 1])
  const span = Math.max(1, maxT - minT)
  return tsArr.map((ts, i) => {
    const ratio = span > 0 ? (Number(ts) - minT) / span : i / (n - 1)
    return PAD.left + ratio * plotW
  })
})

const renderedPaths = computed(() => {
  const xs = xCoords.value
  const max = Math.max(1e-6, yMax.value)
  const baseY = PAD.top + plotH

  return visibleSeries.value.map((s) => {
    const segments = []
    let cur = []

    s.states.forEach((st, idx) => {
      if (st.state !== 'ok' || xs[idx] === undefined) {
        if (cur.length > 0) {
          segments.push(cur)
          cur = []
        }
        return
      }
      const x = xs[idx]
      const clamped = Math.max(0, Math.min(max, st.value))
      const y = baseY - (clamped / max) * plotH
      cur.push({ x, y })
    })
    if (cur.length > 0) segments.push(cur)

    const linePaths = segments
      .filter((seg) => seg.length >= 2)
      .map((seg) => seg.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' '))

    const areaPaths =
      visibleSeries.value.length <= 2
        ? segments
            .filter((seg) => seg.length >= 2)
            .map((seg) => {
              const first = seg[0]
              const last = seg[seg.length - 1]
              const line = seg.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')
              return `${line} L${last.x.toFixed(1)},${baseY.toFixed(1)} L${first.x.toFixed(1)},${baseY.toFixed(1)} Z`
            })
        : []

    const singleDots = segments.filter((seg) => seg.length === 1).map((seg) => seg[0])

    // Latest non-disabled point for legend readout
    let latest = { state: 'disabled', value: null }
    for (let i = s.states.length - 1; i >= 0; i--) {
      if (s.states[i].state !== 'disabled') {
        latest = s.states[i]
        break
      }
    }

    return {
      ...s,
      linePaths,
      areaPaths,
      singleDots,
      latest
    }
  })
})

const yTicks = computed(() => {
  const max = yMax.value
  return [0, 0.5, 1].map((r) => ({
    y: PAD.top + plotH * (1 - r),
    label: fmtVal(max * r)
  }))
})

const activeHoverIndex = computed(() => {
  if (hoverIdx.value >= 0 && hoverIdx.value < props.timestamps.length) return hoverIdx.value
  return -1
})

function onPointerMove(ev) {
  const xs = xCoords.value
  if (xs.length === 0) return
  const svg = ev.currentTarget
  const rect = svg.getBoundingClientRect()
  if (rect.width <= 0) return
  const relX = ((ev.clientX - rect.left) / rect.width) * W

  let best = 0
  let bestDist = Infinity
  for (let i = 0; i < xs.length; i++) {
    const d = Math.abs(xs[i] - relX)
    if (d < bestDist) {
      bestDist = d
      best = i
    }
  }
  hoverIdx.value = best
}
</script>

<template>
  <section v-if="visibleSeries.length > 0" class="glass-panel" style="padding: 1rem 1.15rem; display: flex; flex-direction: column; gap: 0.7rem;">
    <header style="display: flex; align-items: flex-start; justify-content: space-between; gap: 0.75rem; flex-wrap: wrap;">
      <div>
        <h3 style="font-size: 0.92rem; font-weight: 650;">{{ title }}</h3>
        <p v-if="subtitle" style="font-size: 0.74rem; color: var(--text-muted);">{{ subtitle }}</p>
      </div>

      <!-- Legend (strictly retains null timeout series with explicit Timeout indicator) -->
      <div style="display: flex; flex-wrap: wrap; gap: 0.65rem; font-size: 0.75rem;" class="tabular">
        <span
          v-for="s in renderedPaths"
          :key="s.key"
          style="display: inline-flex; align-items: center; gap: 0.32rem;"
        >
          <span :style="{ backgroundColor: s.color }" style="inline-size: 8px; block-size: 8px; border-radius: 50%;"></span>
          <span style="color: var(--text-secondary);">{{ s.label }}</span>
          <strong class="mono" :style=" (activeHoverIndex >= 0 ? s.states[activeHoverIndex]?.state : s.latest.state) === 'timeout' ? 'color: var(--status-danger);' : '' ">
            <template v-if="activeHoverIndex >= 0">
              <template v-if="s.states[activeHoverIndex]?.state === 'timeout'">{{ t('timeout') }}</template>
              <template v-else-if="s.states[activeHoverIndex]?.state === 'ok'">{{ fmtVal(s.states[activeHoverIndex].value) }}</template>
              <template v-else>—</template>
            </template>
            <template v-else>
              <template v-if="s.latest.state === 'timeout'">{{ t('timeout') }}</template>
              <template v-else-if="s.latest.state === 'ok'">{{ fmtVal(s.latest.value) }}</template>
              <template v-else>—</template>
            </template>
          </strong>
        </span>
      </div>
    </header>

    <div style="position: relative;">
      <svg
        :viewBox="`0 0 ${W} ${H}`"
        style="inline-size: 100%; block-size: auto; touch-action: pan-y; cursor: crosshair;"
        role="img"
        :aria-label="title"
        @pointermove="onPointerMove"
        @pointerleave="hoverIdx = -1"
      >
        <!-- Grid lines & Y-axis labels -->
        <g v-for="(tk, i) in yTicks" :key="i">
          <line
            :x1="PAD.left"
            :y1="tk.y"
            :x2="W - PAD.right"
            :y2="tk.y"
            stroke="var(--border-subtle)"
            stroke-dasharray="3 3"
            stroke-width="1"
          />
          <text
            :x="PAD.left - 6"
            :y="tk.y + 3.5"
            text-anchor="end"
            fill="var(--text-muted)"
            font-size="10"
            font-family="var(--font-mono)"
          >
            {{ tk.label }}
          </text>
        </g>

        <!-- Time axis start/end -->
        <text
          v-if="timestamps.length > 0"
          :x="PAD.left"
          :y="H - 6"
          text-anchor="start"
          fill="var(--text-muted)"
          font-size="10"
          font-family="var(--font-mono)"
        >
          {{ fmtTime(timestamps[0]) }}
        </text>
        <text
          v-if="timestamps.length > 1"
          :x="W - PAD.right"
          :y="H - 6"
          text-anchor="end"
          fill="var(--text-muted)"
          font-size="10"
          font-family="var(--font-mono)"
        >
          {{ fmtTime(timestamps[timestamps.length - 1]) }}
        </text>

        <!-- Series Areas & Lines -->
        <g v-for="s in renderedPaths" :key="s.key">
          <path
            v-for="(ap, idx) in s.areaPaths"
            :key="`a-${idx}`"
            :d="ap"
            :fill="s.color"
            fill-opacity="0.12"
          />
          <path
            v-for="(lp, idx) in s.linePaths"
            :key="`l-${idx}`"
            :d="lp"
            fill="none"
            :stroke="s.color"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
          <circle
            v-for="(pt, idx) in s.singleDots"
            :key="`c-${idx}`"
            :cx="pt.x"
            :cy="pt.y"
            r="2.6"
            :fill="s.color"
          />
        </g>

        <!-- Crosshair Line -->
        <g v-if="activeHoverIndex >= 0 && xCoords[activeHoverIndex] !== undefined">
          <line
            :x1="xCoords[activeHoverIndex]"
            :y1="PAD.top"
            :x2="xCoords[activeHoverIndex]"
            :y2="PAD.top + plotH"
            stroke="var(--accent)"
            stroke-width="1.2"
            stroke-dasharray="3 2"
          />
          <text
            :x="Math.min(W - PAD.right - 32, Math.max(PAD.left + 32, xCoords[activeHoverIndex]))"
            :y="H - 6"
            text-anchor="middle"
            fill="var(--accent)"
            font-size="10.5"
            font-weight="600"
            font-family="var(--font-mono)"
          >
            {{ fmtTime(timestamps[activeHoverIndex]) }}
          </text>
        </g>
      </svg>
    </div>
  </section>
</template>
