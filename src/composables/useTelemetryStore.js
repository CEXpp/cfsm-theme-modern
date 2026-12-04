import { reactive, ref, shallowRef } from 'vue'
import {
  DEFAULT_HISTORY_HOURS,
  fetchServerDetail,
  fetchServerHistory,
  fetchServerList,
  normalizeHistoryHours
} from '../utils/api.js'
import { buildWsUrl, getApiBases } from '../utils/config.js'
import { isServerOnline, mergeIncrementalSample } from '../utils/format.js'

const VALID_SERVER_ID_RE = /^[A-Za-z0-9._:-]{1,64}$/
const DASHBOARD_THROTTLE_MS = 1000
const MAX_RECONNECT_ATTEMPTS = 8
const MAX_BACKOFF_MS = 30000

// Singleton memory state
const servers = shallowRef([])
const stats = reactive({
  total: 0,
  online: 0,
  offline: 0,
  globalSpeedIn: 0,
  globalSpeedOut: 0,
  globalNetTx: 0,
  globalNetRx: 0
})
const regionStats = shallowRef({})
const sysConfig = reactive({
  show_price: true,
  show_expire: true,
  show_tf: true,
  show_three_net_details: false
})

const dashboardLoading = ref(false)
const dashboardError = ref('')
const wsStatus = ref('idle') // 'idle' | 'connecting' | 'live' | 'reconnecting' | 'paused' | 'hidden'
const wsTimeoutPromptOpen = ref(false)

// Detail page state
const detailServer = ref(null)
const detailHistory = shallowRef([])
const detailHours = ref(DEFAULT_HISTORY_HOURS)
const detailLoading = ref(false)
const historyLoading = ref(false)
const detailError = ref('')

// Non-reactive internal maps & timers (prevents high-frequency reactive churn)
let dashboardLoadedOnce = false
let serverMap = new Map() // id -> Server (with _baseUrl)
let baseServerIds = new Map() // baseUrl -> string[]
let pendingBuffer = new Map() // id -> merged Server waiting for 1s flush
let flushTimer = null

let activeMode = 'none' // 'none' | 'dashboard' | 'detail'
let activeDetailId = ''
let activeDetailBase = ''
let currentTimeoutMinutes = 0
let wsPausedByUser = false

let wsConnections = new Map() // key -> { ws, reconnectTimer, attempts, closedManually }
let wsSessionTimeoutTimer = null
let visibilityBound = false

function applyReplayUpdatesToServer(serverObj, latestReportUpdates) {
  if (!Array.isArray(latestReportUpdates) || latestReportUpdates.length === 0) return serverObj
  let merged = serverObj
  for (const group of latestReportUpdates) {
    if (group?.serverId && group.serverId !== serverObj.id) continue
    for (const sample of group?.samples || []) {
      merged = mergeIncrementalSample(merged, sample)
    }
  }
  return merged
}

function recomputeLiveStatsFromMemory(preserveBackendCounts = false) {
  const list = Array.from(serverMap.values())
  let speedIn = 0
  let speedOut = 0
  let netTx = 0
  let netRx = 0
  let onlineCount = 0
  const now = Date.now()

  for (const srv of list) {
    const online = isServerOnline(srv, now)
    if (online) {
      onlineCount++
      speedIn += Number(srv.net_in_speed || 0) || 0
      speedOut += Number(srv.net_out_speed || 0) || 0
    }
    netTx += Number(srv.net_tx || 0) || 0
    netRx += Number(srv.net_rx || 0) || 0
  }

  if (!preserveBackendCounts) {
    stats.total = list.length
    stats.online = onlineCount
    stats.offline = Math.max(0, list.length - onlineCount)
  }
  stats.globalSpeedIn = speedIn
  stats.globalSpeedOut = speedOut
  stats.globalNetTx = netTx
  stats.globalNetRx = netRx
}

function flushPendingDashboardBuffer() {
  flushTimer = null
  if (pendingBuffer.size === 0) return

  for (const [id, updated] of pendingBuffer.entries()) {
    serverMap.set(id, updated)
  }
  pendingBuffer.clear()

  // Single reactive commit at most once per 1000ms
  servers.value = Array.from(serverMap.values())
  recomputeLiveStatsFromMemory(false)
}

function scheduleDashboardFlush() {
  if (flushTimer !== null) return
  flushTimer = setTimeout(flushPendingDashboardBuffer, DASHBOARD_THROTTLE_MS)
}

function clearWsSessionTimeout() {
  if (wsSessionTimeoutTimer) {
    clearTimeout(wsSessionTimeoutTimer)
    wsSessionTimeoutTimer = null
  }
}

function startWsSessionTimeoutIfConfigured() {
  clearWsSessionTimeout()
  const mins = Number(currentTimeoutMinutes || 0)
  if (!Number.isFinite(mins) || mins <= 0) return
  const ms = mins * 60 * 1000
  wsSessionTimeoutTimer = setTimeout(() => {
    wsSessionTimeoutTimer = null
    closeAllWebSockets('timeout')
    wsStatus.value = 'paused'
    wsTimeoutPromptOpen.value = true
  }, ms)
}

function closeAllWebSockets(reason = 'manual') {
  clearWsSessionTimeout()
  if (flushTimer) {
    clearTimeout(flushTimer)
    flushTimer = null
  }
  // Flush any buffered metrics before closing so last snapshot stays fresh
  if (pendingBuffer.size > 0) {
    for (const [id, updated] of pendingBuffer.entries()) {
      serverMap.set(id, updated)
    }
    pendingBuffer.clear()
    servers.value = Array.from(serverMap.values())
  }

  for (const entry of wsConnections.values()) {
    entry.closedManually = true
    if (entry.reconnectTimer) {
      clearTimeout(entry.reconnectTimer)
      entry.reconnectTimer = null
    }
    try {
      entry.ws?.close()
    } catch {
      // Ignore WebSocket close errors
    }
  }
  wsConnections.clear()

  if (reason === 'hidden') wsStatus.value = 'hidden'
  else if (reason === 'timeout' || reason === 'paused') wsStatus.value = 'paused'
  else wsStatus.value = 'idle'
}

function openManagedWebSocket({ key, baseUrl, subscribeTarget, idsToSubscribe = [], onBatchUpdate }) {
  if (typeof WebSocket === 'undefined') return
  if (typeof document !== 'undefined' && document.hidden) {
    wsStatus.value = 'hidden'
    return
  }
  if (wsPausedByUser || wsTimeoutPromptOpen.value) {
    wsStatus.value = 'paused'
    return
  }

  const existing = wsConnections.get(key)
  if (existing) {
    existing.closedManually = true
    if (existing.reconnectTimer) clearTimeout(existing.reconnectTimer)
    try {
      existing.ws?.close()
    } catch {}
  }

  const state = {
    ws: null,
    reconnectTimer: null,
    attempts: 0,
    closedManually: false
  }
  wsConnections.set(key, state)

  const connect = () => {
    if (state.closedManually) return
    if (typeof document !== 'undefined' && document.hidden) {
      wsStatus.value = 'hidden'
      return
    }

    wsStatus.value = state.attempts > 0 ? 'reconnecting' : 'connecting'
    let ws
    try {
      const url = buildWsUrl(baseUrl, subscribeTarget)
      ws = new WebSocket(url)
    } catch {
      scheduleReconnect()
      return
    }
    state.ws = ws

    ws.onopen = () => {
      if (state.closedManually) {
        ws.close()
        return
      }
      state.attempts = 0
      wsStatus.value = 'live'

      if (subscribeTarget === 'all') {
        const validIds = idsToSubscribe.filter((id) => VALID_SERVER_ID_RE.test(String(id))).slice(0, 500)
        if (validIds.length > 0) {
          ws.send(JSON.stringify({ type: 'subscribe', scope: 'all', ids: validIds }))
        }
      }
    }

    ws.onmessage = (ev) => {
      let msg
      try {
        msg = JSON.parse(ev.data)
      } catch {
        return
      }
      if (!msg || typeof msg !== 'object') return
      if (msg.type === 'ping') {
        try {
          ws.send(JSON.stringify({ type: 'pong', ts: Date.now() }))
        } catch {}
        return
      }
      if (msg.type === 'batchUpdate' && Array.isArray(msg.updates)) {
        onBatchUpdate(msg.updates)
      }
    }

    ws.onerror = () => {
      // Handled in onclose with exponential backoff
    }

    ws.onclose = (ev) => {
      if (state.closedManually) return
      // Close code 1008 = policy / invalid subscribe or unauthorized
      if (ev?.code === 1008) {
        wsStatus.value = 'paused'
        return
      }
      scheduleReconnect()
    }
  }

  const scheduleReconnect = () => {
    if (state.closedManually) return
    if (state.attempts >= MAX_RECONNECT_ATTEMPTS) {
      wsStatus.value = 'paused'
      return
    }
    const delay = Math.min(MAX_BACKOFF_MS, 1000 * Math.pow(2, state.attempts))
    state.attempts += 1
    wsStatus.value = 'reconnecting'
    state.reconnectTimer = setTimeout(connect, delay)
  }

  connect()
}

async function fetchDashboardRestOnce() {
  const bases = getApiBases()
  dashboardLoading.value = !dashboardLoadedOnce
  dashboardError.value = ''

  const nextServerMap = new Map()
  const nextBaseIds = new Map()
  const aggRegionStats = {}
  let totalCnt = 0
  let onlineCnt = 0
  let offlineCnt = 0
  let speedIn = 0
  let speedOut = 0
  let netTx = 0
  let netRx = 0
  let mergedSysConfig = {
    show_price: true,
    show_expire: true,
    show_tf: true,
    show_three_net_details: false
  }

  const results = await Promise.allSettled(
    bases.map((baseUrl) => fetchServerList({ baseUrl, autoRedirect401: bases.length === 1 }))
  )

  let successCount = 0
  let firstError = null

  for (let i = 0; i < results.length; i++) {
    const r = results[i]
    const baseUrl = bases[i]
    if (r.status === 'rejected') {
      if (!firstError) firstError = r.reason
      continue
    }
    successCount++
    const data = r.value.data || {}
    const list = Array.isArray(data.servers) ? data.servers : []
    const replay = Array.isArray(data.latestReportUpdates) ? data.latestReportUpdates : []
    const idsForThisBase = []

    for (const rawSrv of list) {
      if (!rawSrv || !rawSrv.id) continue
      let hydrated = { ...rawSrv, _baseUrl: baseUrl }
      hydrated = applyReplayUpdatesToServer(hydrated, replay)
      nextServerMap.set(hydrated.id, hydrated)
      idsForThisBase.push(hydrated.id)
    }
    nextBaseIds.set(baseUrl, idsForThisBase)

    if (data.stats && typeof data.stats === 'object') {
      totalCnt += Number(data.stats.total ?? idsForThisBase.length) || 0
      onlineCnt += Number(data.stats.online ?? 0) || 0
      offlineCnt += Number(data.stats.offline ?? 0) || 0
      speedIn += Number(data.stats.globalSpeedIn ?? 0) || 0
      speedOut += Number(data.stats.globalSpeedOut ?? 0) || 0
      netTx += Number(data.stats.globalNetTx ?? 0) || 0
      netRx += Number(data.stats.globalNetRx ?? 0) || 0
    } else {
      const now = Date.now()
      const on = idsForThisBase.filter((id) => isServerOnline(nextServerMap.get(id), now)).length
      totalCnt += idsForThisBase.length
      onlineCnt += on
      offlineCnt += idsForThisBase.length - on
    }

    if (data.regionStats && typeof data.regionStats === 'object') {
      for (const [reg, cnt] of Object.entries(data.regionStats)) {
        aggRegionStats[reg] = (aggRegionStats[reg] || 0) + (Number(cnt) || 0)
      }
    }

    if (data.sysConfig && typeof data.sysConfig === 'object') {
      if (typeof data.sysConfig.show_price === 'boolean') mergedSysConfig.show_price = data.sysConfig.show_price
      if (typeof data.sysConfig.show_expire === 'boolean') mergedSysConfig.show_expire = data.sysConfig.show_expire
      if (typeof data.sysConfig.show_tf === 'boolean') mergedSysConfig.show_tf = data.sysConfig.show_tf
      if (data.sysConfig.show_three_net_details === true) mergedSysConfig.show_three_net_details = true
    }
  }

  if (successCount === 0 && firstError) {
    dashboardLoading.value = false
    dashboardError.value = firstError?.message || 'Failed to fetch /api/servers'
    throw firstError
  }

  serverMap = nextServerMap
  baseServerIds = nextBaseIds
  pendingBuffer.clear()

  servers.value = Array.from(serverMap.values())
  stats.total = totalCnt
  stats.online = onlineCnt
  stats.offline = offlineCnt
  stats.globalSpeedIn = speedIn
  stats.globalSpeedOut = speedOut
  stats.globalNetTx = netTx
  stats.globalNetRx = netRx
  regionStats.value = aggRegionStats
  Object.assign(sysConfig, mergedSysConfig)

  dashboardLoadedOnce = true
  dashboardLoading.value = false
}

function connectDashboardWebSockets() {
  closeAllWebSockets('switch')
  if (wsPausedByUser) {
    wsStatus.value = 'paused'
    return
  }

  let openedAny = false
  for (const [baseUrl, ids] of baseServerIds.entries()) {
    if (!ids || ids.length === 0) continue
    openedAny = true
    openManagedWebSocket({
      key: `dash::${baseUrl || 'same-origin'}`,
      baseUrl,
      subscribeTarget: 'all',
      idsToSubscribe: ids,
      onBatchUpdate(updates) {
        for (const u of updates) {
          if (!u?.serverId) continue
          const current = pendingBuffer.get(u.serverId) || serverMap.get(u.serverId)
          if (!current) continue
          let next = current
          for (const sample of u.samples || []) {
            next = mergeIncrementalSample(next, sample)
          }
          pendingBuffer.set(u.serverId, next)
        }
        if (pendingBuffer.size > 0) {
          scheduleDashboardFlush()
        }
      }
    })
  }

  if (openedAny) {
    startWsSessionTimeoutIfConfigured()
  } else {
    wsStatus.value = 'idle'
  }
}

async function resolveDetailServerRest(serverId) {
  const known = serverMap.get(serverId)
  const candidateBases = known?._baseUrl !== undefined
    ? [known._baseUrl, ...getApiBases().filter((b) => b !== known._baseUrl)]
    : getApiBases()

  let lastErr = null
  for (let i = 0; i < candidateBases.length; i++) {
    const baseUrl = candidateBases[i]
    try {
      const res = await fetchServerDetail(serverId, {
        baseUrl,
        autoRedirect401: candidateBases.length === 1
      })
      const srv = res.data || {}
      let hydrated = {
        ...(known || {}),
        ...srv,
        _baseUrl: baseUrl
      }
      if (Array.isArray(srv.latestReportUpdates)) {
        hydrated = applyReplayUpdatesToServer(hydrated, srv.latestReportUpdates)
      }
      activeDetailBase = baseUrl
      detailServer.value = hydrated
      // Keep dashboard cache coherent if server was already loaded
      if (serverMap.has(serverId)) {
        serverMap.set(serverId, hydrated)
        servers.value = Array.from(serverMap.values())
      }
      return { server: hydrated, baseUrl }
    } catch (err) {
      lastErr = err
      if (err?.status === 401 || err?.status === 403) break
    }
  }
  throw lastErr || new Error('Server not found')
}

function connectDetailWebSocket(serverId, baseUrl) {
  closeAllWebSockets('switch')
  if (wsPausedByUser || !serverId) {
    wsStatus.value = 'paused'
    return
  }

  openManagedWebSocket({
    key: `detail::${serverId}`,
    baseUrl,
    subscribeTarget: serverId,
    onBatchUpdate(updates) {
      for (const u of updates) {
        if (u?.serverId && u.serverId !== serverId) continue
        let next = detailServer.value
        if (!next) continue
        for (const sample of u.samples || []) {
          next = mergeIncrementalSample(next, sample)
        }
        detailServer.value = next
        if (serverMap.has(serverId)) {
          serverMap.set(serverId, next)
        }
      }
    }
  })

  startWsSessionTimeoutIfConfigured()
}

function bindVisibilityWatcher() {
  if (visibilityBound || typeof document === 'undefined') return
  visibilityBound = true

  document.addEventListener('visibilitychange', async () => {
    if (document.hidden) {
      // Stop-loss immediately on tab hide while preserving last static state
      closeAllWebSockets('hidden')
      return
    }

    // Tab became visible again: replenish REST once per current page type, then reconnect WS
    if (wsPausedByUser || wsTimeoutPromptOpen.value) {
      wsStatus.value = 'paused'
      return
    }

    try {
      if (activeMode === 'dashboard') {
        await fetchDashboardRestOnce()
        if (activeMode === 'dashboard' && !document.hidden) {
          connectDashboardWebSockets()
        }
      } else if (activeMode === 'detail' && activeDetailId) {
        await resolveDetailServerRest(activeDetailId)
        if (activeMode === 'detail' && !document.hidden) {
          connectDetailWebSocket(activeDetailId, activeDetailBase)
        }
      }
    } catch {
      // Keep last known static snapshot on transient network errors
    }
  })
}

export async function activateDashboard(timeoutMinutes = 0, { forceReload = false } = {}) {
  bindVisibilityWatcher()
  const wasDashboard = activeMode === 'dashboard'
  activeMode = 'dashboard'
  activeDetailId = ''
  currentTimeoutMinutes = Number(timeoutMinutes || 0) || 0

  if (!dashboardLoadedOnce || forceReload) {
    await fetchDashboardRestOnce()
  }

  if (typeof document === 'undefined' || !document.hidden) {
    const hasHealthyDashboardWs =
      wasDashboard &&
      !forceReload &&
      wsConnections.size > 0 &&
      Array.from(wsConnections.keys()).every((k) => k.startsWith('dash::'))
    if (!hasHealthyDashboardWs) {
      connectDashboardWebSockets()
    }
  } else {
    wsStatus.value = 'hidden'
  }
}

export function deactivateDashboard() {
  if (activeMode === 'dashboard') {
    activeMode = 'none'
    closeAllWebSockets('leave')
  }
}

export async function activateServerDetail(serverId, timeoutMinutes = 0) {
  bindVisibilityWatcher()
  closeAllWebSockets('switch')

  activeMode = 'detail'
  activeDetailId = String(serverId || '')
  currentTimeoutMinutes = Number(timeoutMinutes || 0) || 0
  detailHours.value = DEFAULT_HISTORY_HOURS
  detailLoading.value = true
  historyLoading.value = true
  detailError.value = ''

  try {
    const { baseUrl } = await resolveDetailServerRest(activeDetailId)
    detailLoading.value = false

    const histRes = await fetchServerHistory(activeDetailId, DEFAULT_HISTORY_HOURS, {
      baseUrl,
      autoRedirect401: true
    })
    detailHistory.value = Array.isArray(histRes.data) ? histRes.data : []
    historyLoading.value = false

    if (activeMode === 'detail' && activeDetailId === String(serverId) && (typeof document === 'undefined' || !document.hidden)) {
      connectDetailWebSocket(activeDetailId, baseUrl)
    }
  } catch (err) {
    detailLoading.value = false
    historyLoading.value = false
    detailError.value = err?.message || 'Failed to load server telemetry'
    throw err
  }
}

export async function changeDetailHours(hours) {
  const normalized = normalizeHistoryHours(hours)
  if (normalized === detailHours.value && detailHistory.value.length > 0) return
  if (!activeDetailId) return

  const prevHours = detailHours.value
  detailHours.value = normalized
  historyLoading.value = true
  try {
    const res = await fetchServerHistory(activeDetailId, normalized, {
      baseUrl: activeDetailBase,
      autoRedirect401: true
    })
    detailHistory.value = Array.isArray(res.data) ? res.data : []
  } catch (err) {
    detailHours.value = prevHours
    throw err
  } finally {
    historyLoading.value = false
  }
}

export function deactivateServerDetail() {
  if (activeMode === 'detail') {
    activeMode = 'none'
    activeDetailId = ''
    closeAllWebSockets('leave')
  }
}

export function confirmContinueWsAfterTimeout() {
  wsTimeoutPromptOpen.value = false
  wsPausedByUser = false
  if (activeMode === 'dashboard') {
    connectDashboardWebSockets()
  } else if (activeMode === 'detail' && activeDetailId) {
    connectDetailWebSocket(activeDetailId, activeDetailBase)
  }
}

export function declineContinueWsAfterTimeout() {
  wsTimeoutPromptOpen.value = false
  wsPausedByUser = true
  wsStatus.value = 'paused'
}

export function resumeUserPausedWs() {
  wsPausedByUser = false
  wsTimeoutPromptOpen.value = false
  if (activeMode === 'dashboard') {
    connectDashboardWebSockets()
  } else if (activeMode === 'detail' && activeDetailId) {
    connectDetailWebSocket(activeDetailId, activeDetailBase)
  }
}

export function getServerByIdFromMemory(serverId) {
  return serverMap.get(serverId) || null
}

export function useTelemetryStore() {
  return {
    servers,
    stats,
    regionStats,
    sysConfig,
    dashboardLoading,
    dashboardError,
    wsStatus,
    wsTimeoutPromptOpen,
    wsPausedByUser: () => wsPausedByUser,
    detailServer,
    detailHistory,
    detailHours,
    detailLoading,
    historyLoading,
    detailError,
    activateDashboard,
    deactivateDashboard,
    activateServerDetail,
    changeDetailHours,
    deactivateServerDetail,
    confirmContinueWsAfterTimeout,
    declineContinueWsAfterTimeout,
    resumeUserPausedWs,
    getServerByIdFromMemory
  }
}
