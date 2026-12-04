<script setup>
import { computed } from 'vue'
import { useSiteConfig } from '../composables/useSiteConfig.js'
import { useTelemetryStore } from '../composables/useTelemetryStore.js'
import { formatBytes } from '../utils/format.js'

const { siteConfig } = useSiteConfig()
const { stats } = useTelemetryStore()

const versionTitle = computed(() =>
  siteConfig.version ? `CF-Server-Monitor ${siteConfig.version}` : 'CF-Server-Monitor'
)
</script>

<template>
  <footer class="site-footer">
    <div class="site-footer__inner">
      <div style="display: flex; align-items: center; gap: 0.6rem; flex-wrap: wrap;">
        <span>
          Powered by
          <a
            href="https://github.com/huilang-me/CF-Server-Monitor/"
            target="_blank"
            rel="noopener noreferrer"
            class="powered-link"
            :title="versionTitle"
          >CF Server Monitor</a>
        </span>
        <span aria-hidden="true">·</span>
        <span>PRISM Modern Edition</span>
      </div>

      <div class="mono" style="font-size: 0.74rem; display: flex; align-items: center; gap: 0.75rem;">
        <span>RX {{ formatBytes(stats.globalNetRx) }}</span>
        <span>TX {{ formatBytes(stats.globalNetTx) }}</span>
      </div>
    </div>
  </footer>
</template>
