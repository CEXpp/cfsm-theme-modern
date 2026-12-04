<script setup>
import { computed, ref } from 'vue'
import { useI18n } from '../composables/useI18n.js'
import { buildServerViewModel } from '../composables/useServerCardData.js'
import { useSiteConfig } from '../composables/useSiteConfig.js'
import { useTelemetryStore } from '../composables/useTelemetryStore.js'
import { useTheme } from '../composables/useTheme.js'

const props = defineProps({
  servers: { type: Array, required: true }
})

const emit = defineEmits(['peek'])

const { t, lang } = useI18n()
const { siteConfig } = useSiteConfig()
const { sysConfig } = useTelemetryStore()
const { themeState } = useTheme()

const sortCol = ref('default') // 'default' | 'name' | 'status' | 'cpu' | 'ram' | 'disk' | 'net'
const sortDir = ref('ascending') // 'ascending' | 'descending'
const statusAnnouncement = ref('')

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })

const rows = computed(() => {
  const mapped = props.servers.map((srv) =>
    buildServerViewModel(srv, {
      siteConfig,
      sysConfig,
      themeState,
      lang: lang.value
    })
  ).filter(Boolean)

  if (sortCol.value === 'default') return mapped

  const factor = sortDir.value === 'ascending' ? 1 : -1
  return [...mapped].sort((a, b) => {
    switch (sortCol.value) {
      case 'name':
        return factor * collator.compare(a.name, b.name)
      case 'status':
        return factor * (Number(a.online) - Number(b.online))
      case 'cpu':
        return factor * (a.cpuPct - b.cpuPct)
      case 'ram':
        return factor * (a.ramPct - b.ramPct)
      case 'disk':
        return factor * (a.diskPct - b.diskPct)
      case 'net':
        return factor * ((a.speedIn + a.speedOut) - (b.speedIn + b.speedOut))
      default:
        return 0
    }
  })
})

function toggleSort(col, colLabel) {
  if (sortCol.value === col) {
    sortDir.value = sortDir.value === 'ascending' ? 'descending' : 'ascending'
  } else {
    sortCol.value = col
    sortDir.value = 'descending'
    if (col === 'name') sortDir.value = 'ascending'
  }
  statusAnnouncement.value = t('sortedStatus', {
    col: colLabel,
    dir: sortDir.value === 'ascending' ? t('ascending') : t('descending'),
    count: rows.value.length
  })
}

function ariaSortFor(col) {
  return sortCol.value === col ? sortDir.value : undefined
}
</script>

<template>
  <div>
    <p class="sr-only" role="status" aria-live="polite">{{ statusAnnouncement }}</p>

    <div
      tabindex="0"
      role="region"
      aria-labelledby="fleet-matrix-caption"
      class="matrix-region glass-panel"
    >
      <table class="matrix-table">
        <caption id="fleet-matrix-caption">{{ t('tableCaption') }}</caption>
        <thead>
          <tr>
            <th scope="col" :aria-sort="ariaSortFor('name')">
              <button type="button" class="th-sort-btn" aria-description="Sortable" @click="toggleSort('name', t('sortName'))">
                <span>{{ t('sortName') }}</span>
                <span aria-hidden="true">{{ sortCol === 'name' ? (sortDir === 'ascending' ? '↑' : '↓') : '↕' }}</span>
              </button>
            </th>
            <th scope="col" :aria-sort="ariaSortFor('status')">
              <button type="button" class="th-sort-btn" aria-description="Sortable" @click="toggleSort('status', t('online'))">
                <span>{{ t('statusAll') }}</span>
                <span aria-hidden="true">{{ sortCol === 'status' ? (sortDir === 'ascending' ? '↑' : '↓') : '↕' }}</span>
              </button>
            </th>
            <th scope="col" :aria-sort="ariaSortFor('cpu')">
              <button type="button" class="th-sort-btn" aria-description="Sortable" @click="toggleSort('cpu', t('cpu'))">
                <span>{{ t('cpu') }}</span>
                <span aria-hidden="true">{{ sortCol === 'cpu' ? (sortDir === 'ascending' ? '↑' : '↓') : '↕' }}</span>
              </button>
            </th>
            <th scope="col" :aria-sort="ariaSortFor('ram')">
              <button type="button" class="th-sort-btn" aria-description="Sortable" @click="toggleSort('ram', t('ram'))">
                <span>{{ t('ram') }}</span>
                <span aria-hidden="true">{{ sortCol === 'ram' ? (sortDir === 'ascending' ? '↑' : '↓') : '↕' }}</span>
              </button>
            </th>
            <th scope="col" :aria-sort="ariaSortFor('disk')">
              <button type="button" class="th-sort-btn" aria-description="Sortable" @click="toggleSort('disk', t('disk'))">
                <span>{{ t('disk') }}</span>
                <span aria-hidden="true">{{ sortCol === 'disk' ? (sortDir === 'ascending' ? '↑' : '↓') : '↕' }}</span>
              </button>
            </th>
            <th scope="col" :aria-sort="ariaSortFor('net')">
              <button type="button" class="th-sort-btn" aria-description="Sortable" @click="toggleSort('net', t('network'))">
                <span>{{ t('network') }}</span>
                <span aria-hidden="true">{{ sortCol === 'net' ? (sortDir === 'ascending' ? '↑' : '↓') : '↕' }}</span>
              </button>
            </th>
            <th scope="col">{{ t('carrierLatency') }}</th>
            <th scope="col">{{ t('uptime') }}</th>
            <th scope="col"><span class="sr-only">Actions</span></th>
          </tr>
        </thead>

        <tbody>
          <tr v-for="vm in rows" :key="vm.id">
            <th scope="row">
              <div style="display: flex; align-items: center; gap: 0.55rem;">
                <img v-if="vm.flagUrl" :src="vm.flagUrl" :alt="vm.region" width="20" height="14" loading="lazy" class="srv-flag">
                <RouterLink
                  :to="`/server/${encodeURIComponent(vm.id)}`"
                  style="font-weight: 650; color: var(--text-primary); text-decoration: underline; text-decoration-color: var(--border-strong); text-underline-offset: 3px;"
                >
                  {{ vm.name }}
                </RouterLink>
                <span v-if="vm.group" class="meta-pill">{{ vm.group }}</span>
              </div>
            </th>

            <td :data-label="t('statusAll')">
              <span class="status-badge" :class="vm.online ? 'status-badge--online' : 'status-badge--offline'">
                <span aria-hidden="true">{{ vm.online ? '●' : '✕' }}</span>
                <span>{{ vm.online ? t('online') : t('offline') }}</span>
              </span>
            </td>

            <td :data-label="t('cpu')" class="mono">{{ vm.cpuPct.toFixed(1) }}%</td>

            <td :data-label="t('ram')" class="mono">
              {{ vm.ramPct.toFixed(1) }}% <span style="color: var(--text-muted); font-size: 0.72rem;">({{ vm.ramUsedLabel }})</span>
            </td>

            <td :data-label="t('disk')" class="mono">
              {{ vm.diskPct.toFixed(0) }}% <span style="color: var(--text-muted); font-size: 0.72rem;">({{ vm.diskUsedLabel }})</span>
            </td>

            <td :data-label="t('network')" class="mono">
              <span style="color: var(--status-ok);">↓{{ vm.speedInLabel }}</span>
              <span style="margin-inline-start: 0.45rem; color: var(--accent);">↑{{ vm.speedOutLabel }}</span>
            </td>

            <td :data-label="t('carrierLatency')">
              <div v-if="vm.activeProbes.length > 0" style="display: flex; gap: 0.3rem; flex-wrap: wrap;">
                <span
                  v-for="p in vm.activeProbes.slice(0, 3)"
                  :key="p.key"
                  class="probe-chip"
                  :class="{ 'probe-chip--timeout': p.ping.state === 'timeout' }"
                >
                  <span>{{ p.label }}</span>
                  <strong class="mono">
                    <template v-if="p.ping.state === 'timeout'">{{ t('timeout') }}</template>
                    <template v-else-if="p.ping.state === 'ok'">{{ Math.round(p.ping.value) }}ms</template>
                    <template v-else>—</template>
                  </strong>
                </span>
              </div>
              <span v-else style="color: var(--text-muted);">—</span>
            </td>

            <td :data-label="t('uptime')" class="mono">{{ vm.uptimeLabel }}</td>

            <td>
              <button
                type="button"
                class="btn"
                style="min-block-size: 1.75rem; padding-inline: 0.55rem; font-size: 0.73rem;"
                @click="emit('peek', vm.raw)"
              >
                {{ t('quickPeek') }}
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
