import { computed } from 'vue'
import {
  calcTrafficUsage,
  calcUsagePercent,
  clampPercent,
  formatBytes,
  formatExpiryLabel,
  formatMegabytes,
  formatPriceLabel,
  formatSpeed,
  formatUptime,
  getProbeDefinitions,
  hasValidDiskIo,
  isServerOnline,
  parseGpuList,
  parseProbeTriState
} from '../utils/format.js'
import { resolveFlagUrl, resolveOsIconUrl } from '../utils/osIcon.js'

export function buildServerViewModel(server, { siteConfig, sysConfig, themeState, lang = 'zh' } = {}) {
  if (!server) return null
  const online = isServerOnline(server)
  const cpuPct = clampPercent(server.cpu)
  const ramPct = calcUsagePercent(server.ram_used, server.ram_total)
  const swapPct = calcUsagePercent(server.swap_used, server.swap_total)
  const diskPct = calcUsagePercent(server.disk_used, server.disk_total)

  const traffic = calcTrafficUsage(server)
  const rxMonthly = Number(server.net_rx_monthly ?? server.net_rx ?? 0) || 0
  const txMonthly = Number(server.net_tx_monthly ?? server.net_tx ?? 0) || 0

  const probeDefs = getProbeDefinitions(siteConfig)
  const activeProbes = []
  for (const def of probeDefs) {
    const pingState = parseProbeTriState(server[def.pingField], def.pingField in server)
    const lossState = parseProbeTriState(server[def.lossField], def.lossField in server)
    // Hide strictly when both ping and loss are false/unconfigured
    if (pingState.state === 'disabled' && lossState.state === 'disabled') continue
    activeProbes.push({
      ...def,
      ping: pingState,
      loss: lossState
    })
  }

  const pingWindow = Array.isArray(server.ping) ? server.ping : []
  const lossWindow = Array.isArray(server.loss) ? server.loss : []
  const canShowSparkline =
    Boolean(themeState?.show_sparkline !== false) &&
    sysConfig?.show_three_net_details === true &&
    (pingWindow.length > 0 || lossWindow.length > 0)

  const priceText =
    themeState?.show_billing !== false && sysConfig?.show_price !== false
      ? formatPriceLabel(server, lang)
      : ''

  const expiryInfo =
    themeState?.show_billing !== false && sysConfig?.show_expire !== false
      ? formatExpiryLabel(server, lang)
      : null

  const showTraffic = themeState?.show_traffic !== false && sysConfig?.show_tf !== false

  const tagsList = String(server.tags || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)

  const gpus = parseGpuList(server.gpu_info)
  const validDiskIo = hasValidDiskIo(server.disk)

  return {
    raw: server,
    id: server.id,
    name: server.name || server.id,
    group: server.server_group || '',
    region: String(server.region || '').toUpperCase(),
    flagUrl: resolveFlagUrl(server.region, server._baseUrl),
    osIconUrl: resolveOsIconUrl(server.os, server._baseUrl),
    osName: server.os || 'Linux',
    arch: server.arch || '',
    kernel: server.kernel_version || '',
    cpuCores: Number(server.cpu_cores || 0) || 0,
    cpuInfo: server.cpu_info || '',
    online,
    cpuPct,
    ramPct,
    ramUsedLabel: formatMegabytes(server.ram_used),
    ramTotalLabel: formatMegabytes(server.ram_total),
    swapPct,
    hasSwap: Number(server.swap_total || 0) > 0,
    swapUsedLabel: formatMegabytes(server.swap_used),
    swapTotalLabel: formatMegabytes(server.swap_total),
    diskPct,
    diskUsedLabel: formatMegabytes(server.disk_used),
    diskTotalLabel: formatMegabytes(server.disk_total),
    speedIn: Number(server.net_in_speed || 0) || 0,
    speedOut: Number(server.net_out_speed || 0) || 0,
    speedInLabel: formatSpeed(server.net_in_speed),
    speedOutLabel: formatSpeed(server.net_out_speed),
    rxTotalLabel: formatBytes(server.net_rx),
    txTotalLabel: formatBytes(server.net_tx),
    rxMonthlyLabel: formatBytes(rxMonthly),
    txMonthlyLabel: formatBytes(txMonthly),
    traffic,
    trafficUsedLabel: formatBytes(traffic.usedBytes),
    trafficLimitLabel: traffic.hasLimit ? formatBytes(traffic.limitBytes) : '',
    showTraffic,
    uptimeLabel: formatUptime(server.boot_time, lang),
    loadAvg: server.load_avg || '—',
    processes: Number(server.processes || 0) || 0,
    tcpConn: Number(server.tcp_conn || 0) || 0,
    udpConn: Number(server.udp_conn || 0) || 0,
    ipv4: server.ip_v4 === '1',
    ipv6: server.ip_v6 === '1',
    isHidden: server.is_hidden === '1',
    autoRenewal: server.auto_renewal === '1',
    priceText,
    expiryInfo,
    tagsList,
    activeProbes,
    pingWindow,
    lossWindow,
    canShowSparkline,
    gpus,
    validDiskIo,
    diskIo: validDiskIo ? server.disk : null
  }
}

export function useServerCardData(serverGetter, deps) {
  return computed(() =>
    buildServerViewModel(typeof serverGetter === 'function' ? serverGetter() : serverGetter.value, {
      siteConfig: deps.siteConfig,
      sysConfig: deps.sysConfig,
      themeState: deps.themeState,
      lang: deps.lang?.value || 'zh'
    })
  )
}
