export const ONLINE_THRESHOLD_MS = 5 * 60 * 1000

/**
 * Online determination: (Date.now() - last_updated) < 5 minutes
 */
export function isServerOnline(server, nowMs = Date.now()) {
  if (!server) return false
  const lastUpdated = Number(server.last_updated || server.timestamp || 0)
  if (!Number.isFinite(lastUpdated) || lastUpdated <= 0) return false
  return nowMs - lastUpdated < ONLINE_THRESHOLD_MS
}

/**
 * Tri-state ping/loss semantics:
 * - false (or missing/undefined normalized to false) => { state: 'disabled', value: null } (do NOT display)
 * - null => { state: 'timeout', value: null } (display Timeout/超时, keep in legend, gap in line)
 * - 0 or finite number => { state: 'ok', value: number } (0ms / 0% is valid data and MUST be shown)
 */
export function parseProbeTriState(rawVal, keyExists = true) {
  if (!keyExists || rawVal === undefined || rawVal === false || rawVal === 'false') {
    return { state: 'disabled', value: null }
  }
  if (rawVal === null) {
    return { state: 'timeout', value: null }
  }
  const num = Number(rawVal)
  if (!Number.isFinite(num)) {
    return { state: 'disabled', value: null }
  }
  return { state: 'ok', value: num }
}

/**
 * Validates whether optional disk IO object contains meaningful non-zero metrics.
 * Backend omits disk when all 6 fields are 0 or unavailable.
 */
export function hasValidDiskIo(disk) {
  if (!disk || typeof disk !== 'object' || Array.isArray(disk)) return false
  const keys = ['read_bps', 'write_bps', 'read_iops', 'write_iops', 'await_ms', 'util']
  let anyPositive = false
  for (const k of keys) {
    const v = Number(disk[k])
    if (Number.isFinite(v) && v > 0) {
      anyPositive = true
      break
    }
  }
  return anyPositive
}

/**
 * Parses gpu_info from either array (WebSocket) or JSON string (REST / History).
 */
export function parseGpuList(gpuInfo) {
  if (!gpuInfo) return []
  let arr = gpuInfo
  if (typeof gpuInfo === 'string') {
    const trimmed = gpuInfo.trim()
    if (!trimmed || trimmed === '[]' || trimmed === 'null') return []
    try {
      arr = JSON.parse(trimmed)
    } catch {
      return []
    }
  }
  if (!Array.isArray(arr)) return []
  return arr
    .filter((item) => item && typeof item === 'object')
    .map((item, idx) => ({
      id: String(item.id ?? idx),
      name: String(item.name || `GPU ${idx}`),
      info: item.info == null || item.info === '' || Number.isNaN(Number(item.info)) ? null : Number(item.info)
    }))
}

/**
 * Incremental merge for WebSocket batchUpdate samples:
 * Reads sample.data || sample.payload || sample.metrics.
 * Preserves report-level fields (disk, disk_total, gpu_info, ping_*, loss_*, processes, etc.)
 * when high-frequency samples omit them.
 */
export function mergeIncrementalSample(prevServer, sample) {
  const base = prevServer ? { ...prevServer } : {}
  if (!sample || typeof sample !== 'object') return base

  const metrics = sample.data || sample.payload || sample.metrics
  if (metrics && typeof metrics === 'object') {
    for (const [key, val] of Object.entries(metrics)) {
      if (val === undefined) continue
      if (key === 'disk') {
        if (val && typeof val === 'object' && !Array.isArray(val)) {
          base.disk = { ...(base.disk || {}), ...val }
        }
        continue
      }
      if (key === 'ping' || key === 'loss') {
        if (Array.isArray(val)) {
          base[key] = val
        }
        continue
      }
      base[key] = val
    }
  }

  const sampleTs = Number(sample.ts || metrics?.last_updated || metrics?.timestamp || 0)
  if (Number.isFinite(sampleTs) && sampleTs > 0) {
    const prevTs = Number(base.last_updated || 0)
    if (sampleTs >= prevTs) {
      base.last_updated = sampleTs
      base.timestamp = sampleTs
    }
  }

  return base
}

/**
 * Format bytes (B) to human readable string
 */
export function formatBytes(bytes, decimals = 1) {
  const num = Number(bytes)
  if (!Number.isFinite(num) || num <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB', 'TB', 'PB']
  const idx = Math.min(units.length - 1, Math.floor(Math.log(num) / Math.log(1024)))
  const val = num / Math.pow(1024, idx)
  return `${idx === 0 ? Math.round(val) : val.toFixed(decimals)} ${units[idx]}`
}

/**
 * Format speed (B/s) to human readable string
 */
export function formatSpeed(bps) {
  const num = Number(bps)
  if (!Number.isFinite(num) || num <= 0) return '0 B/s'
  return `${formatBytes(num, num >= 1024 * 1024 ? 1 : 0)}/s`
}

/**
 * Format RAM / Swap / Disk capacity (input unit is MB)
 */
export function formatMegabytes(mb, decimals = 1) {
  const num = Number(mb)
  if (!Number.isFinite(num) || num <= 0) return '0 MB'
  if (num < 1024) return `${Math.round(num)} MB`
  const gb = num / 1024
  if (gb < 1024) return `${gb.toFixed(decimals)} GB`
  const tb = gb / 1024
  return `${tb.toFixed(2)} TB`
}

export function clampPercent(val) {
  const num = Number(val)
  if (!Number.isFinite(num) || num < 0) return 0
  if (num > 100) return 100
  return num
}

export function calcUsagePercent(used, total) {
  const u = Number(used)
  const t = Number(total)
  if (!Number.isFinite(u) || !Number.isFinite(t) || t <= 0) return 0
  return clampPercent((u / t) * 100)
}

/**
 * Parse traffic_limit strings such as "1TB", "500GB", "1024", etc. into Bytes.
 */
export function parseTrafficLimitBytes(limitRaw) {
  if (limitRaw == null) return 0
  const str = String(limitRaw).trim().toUpperCase()
  if (!str || str === '0') return 0
  const match = str.match(/^(\d+(?:\.\d+)?)\s*(B|KB|K|MB|M|GB|G|TB|T|PB|P)?$/)
  if (!match) return 0
  const num = Number(match[1])
  if (!Number.isFinite(num) || num <= 0) return 0
  const unit = match[2] || 'GB'
  const multipliers = {
    B: 1,
    K: 1024,
    KB: 1024,
    M: 1024 ** 2,
    MB: 1024 ** 2,
    G: 1024 ** 3,
    GB: 1024 ** 3,
    T: 1024 ** 4,
    TB: 1024 ** 4,
    P: 1024 ** 5,
    PB: 1024 ** 5
  }
  return num * (multipliers[unit] || 1024 ** 3)
}

export function calcTrafficUsage(server) {
  if (!server) return { usedBytes: 0, limitBytes: 0, percent: 0, hasLimit: false }
  const rx = Number(server.net_rx_monthly ?? server.net_rx ?? 0) || 0
  const tx = Number(server.net_tx_monthly ?? server.net_tx ?? 0) || 0
  const mode = String(server.traffic_calc_type || 'total').toLowerCase()

  let usedBytes = rx + tx
  if (mode === 'max') usedBytes = Math.max(rx, tx)
  else if (mode === 'min') usedBytes = Math.min(rx, tx)
  else if (mode === 'up' || mode === 'out' || mode === 'tx') usedBytes = tx
  else if (mode === 'down' || mode === 'in' || mode === 'rx') usedBytes = rx

  const limitBytes = parseTrafficLimitBytes(server.traffic_limit)
  const hasLimit = limitBytes > 0
  const percent = hasLimit ? clampPercent((usedBytes / limitBytes) * 100) : 0
  return { usedBytes, limitBytes, percent, hasLimit, mode }
}

/**
 * Format boot_time (ms or seconds timestamp) into concise uptime string
 */
export function formatUptime(bootTimeRaw, lang = 'zh', nowMs = Date.now()) {
  const raw = Number(bootTimeRaw)
  if (!Number.isFinite(raw) || raw <= 0) return '—'
  const bootMs = raw < 1e11 ? raw * 1000 : raw
  const diffSec = Math.max(0, Math.floor((nowMs - bootMs) / 1000))
  const days = Math.floor(diffSec / 86400)
  const hours = Math.floor((diffSec % 86400) / 3600)
  const mins = Math.floor((diffSec % 3600) / 60)

  if (lang === 'en') {
    if (days > 0) return `${days}d ${hours}h`
    if (hours > 0) return `${hours}h ${mins}m`
    return `${mins}m`
  }
  if (days > 0) return `${days}天 ${hours}时`
  if (hours > 0) return `${hours}时 ${mins}分`
  return `${mins}分`
}

/**
 * Format price according to CFSM rules:
 * - "0" or "-1" => Free / 免费
 * - empty / blank => '' (unset, do not display)
 */
export function formatPriceLabel(server, lang = 'zh') {
  if (!server) return ''
  const raw = String(server.price ?? '').trim()
  if (!raw) return ''
  if (raw === '0' || raw === '-1' || Number(raw) === 0 || Number(raw) === -1) {
    return lang === 'en' ? 'Free' : '免费'
  }
  const currency = String(server.currency || '¥').trim()
  const cycleRaw = String(server.billing_cycle || '').trim().toLowerCase()
  const cycleMapZh = {
    month: '/月',
    monthly: '/月',
    quarter: '/季',
    quarterly: '/季',
    half: '/半年',
    semiannually: '/半年',
    year: '/年',
    yearly: '/年',
    annually: '/年',
    biennially: '/2年',
    triennially: '/3年',
    once: '一次性'
  }
  const cycleMapEn = {
    month: '/mo',
    monthly: '/mo',
    quarter: '/qtr',
    quarterly: '/qtr',
    half: '/6mo',
    semiannually: '/6mo',
    year: '/yr',
    yearly: '/yr',
    annually: '/yr',
    biennially: '/2yr',
    triennially: '/3yr',
    once: ' one-time'
  }
  const suffix = (lang === 'en' ? cycleMapEn[cycleRaw] : cycleMapZh[cycleRaw]) || (cycleRaw ? `/${cycleRaw}` : '')
  return `${currency}${raw}${suffix}`
}

export function formatExpiryLabel(server, lang = 'zh', nowMs = Date.now()) {
  if (!server) return null
  const autoRenew = server.auto_renewal === '1'
  const raw = String(server.expire_date || '').trim()
  if (!raw) {
    if (autoRenew) {
      return { text: lang === 'en' ? 'Auto-renew' : '自动续费', urgent: false, expired: false }
    }
    return null
  }
  const parsed = Date.parse(raw)
  if (!Number.isFinite(parsed)) {
    return { text: raw, urgent: false, expired: false }
  }
  const daysLeft = Math.ceil((parsed - nowMs) / 86400000)
  if (daysLeft < 0) {
    return {
      text: lang === 'en' ? `Expired ${Math.abs(daysLeft)}d ago` : `已过期 ${Math.abs(daysLeft)} 天`,
      urgent: true,
      expired: true
    }
  }
  if (daysLeft <= 7) {
    return {
      text: lang === 'en' ? `${daysLeft}d left` : `剩余 ${daysLeft} 天`,
      urgent: true,
      expired: false
    }
  }
  return {
    text: lang === 'en' ? `${daysLeft}d` : `${daysLeft} 天`,
    urgent: false,
    expired: false
  }
}

export function getProbeDefinitions(siteConfig = {}) {
  return [
    {
      key: 'ct',
      pingField: 'ping_ct',
      lossField: 'loss_ct',
      windowKey: 'ct',
      label: siteConfig?.custom_ct_name || 'CT',
      colorVar: '--probe-ct'
    },
    {
      key: 'cu',
      pingField: 'ping_cu',
      lossField: 'loss_cu',
      windowKey: 'cu',
      label: siteConfig?.custom_cu_name || 'CU',
      colorVar: '--probe-cu'
    },
    {
      key: 'cm',
      pingField: 'ping_cm',
      lossField: 'loss_cm',
      windowKey: 'cm',
      label: siteConfig?.custom_cm_name || 'CM',
      colorVar: '--probe-cm'
    },
    {
      key: 'bd',
      pingField: 'ping_bd',
      lossField: 'loss_bd',
      windowKey: 'bd',
      label: siteConfig?.custom_bd_name || 'BGP',
      colorVar: '--probe-bd'
    },
    {
      key: 'node_1',
      pingField: 'ping_node_1',
      lossField: 'loss_node_1',
      windowKey: null,
      label: siteConfig?.node_1_name || 'Node 1',
      colorVar: '--probe-n1'
    },
    {
      key: 'node_2',
      pingField: 'ping_node_2',
      lossField: 'loss_node_2',
      windowKey: null,
      label: siteConfig?.node_2_name || 'Node 2',
      colorVar: '--probe-n2'
    },
    {
      key: 'node_3',
      pingField: 'ping_node_3',
      lossField: 'loss_node_3',
      windowKey: null,
      label: siteConfig?.node_3_name || 'Node 3',
      colorVar: '--probe-n3'
    },
    {
      key: 'node_4',
      pingField: 'ping_node_4',
      lossField: 'loss_node_4',
      windowKey: null,
      label: siteConfig?.node_4_name || 'Node 4',
      colorVar: '--probe-n4'
    }
  ]
}
