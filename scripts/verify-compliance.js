#!/usr/bin/env node
/**
 * Comprehensive Compliance & 4-Combination Auth/Turnstile Verification Suite
 * Verifies every item in Section 八 (完工自查清单) of the CF-Server-Monitor Theme Spec.
 */
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const rootDir = path.resolve(__dirname, '..')
const srcDir = path.join(rootDir, 'src')
const distDir = path.join(rootDir, 'dist')

function walkFiles(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) walkFiles(full, out)
    else out.push(full)
  }
  return out
}

console.log('=== [1/6] Auditing Source Code & Build Artifacts ===')
const srcFiles = walkFiles(srcDir)

// Ensure no admin views exist
assert.equal(fs.existsSync(path.join(srcDir, 'views', 'admin')), false, 'views/admin must not exist in theme')

const ALLOWED_API_PATHS = new Set([
  '/api/config',
  '/api/servers',
  '/api/server',
  '/api/history/all',
  '/api/ws',
  '/api/theme_options'
])

const FORBIDDEN_PATTERNS = [
  { re: /\bsetInterval\s*\(/g, msg: 'Forbidden setInterval found' },
  { re: /\/admin\/api\b/g, msg: 'Forbidden /admin/api found' },
  { re: /\/updateDatabase\b/g, msg: 'Forbidden /updateDatabase found' },
  { re: /\/clearHistory\b/g, msg: 'Forbidden /clearHistory found' },
  { re: /\bsave_settings\b/g, msg: 'Forbidden save_settings found' },
  { re: /location\.reload\s*\(/g, msg: 'Forbidden location.reload() refresh loop risk found' }
]

for (const file of srcFiles) {
  const rel = path.relative(rootDir, file)
  const content = fs.readFileSync(file, 'utf8')

  for (const { re, msg } of FORBIDDEN_PATTERNS) {
    assert.equal(re.test(content), false, `${msg} in ${rel}`)
  }

  const matches = content.match(/\/api\/[a-zA-Z0-9_/-]+/g) || []
  for (const m of matches) {
    assert.equal(ALLOWED_API_PATHS.has(m), true, `Unauthorized API endpoint "${m}" found in ${rel}`)
  }
}
console.log('  ✓ Strictly 6 permitted /api/* endpoints; zero setInterval, zero admin APIs, zero location.reload()')

// Verify dist/ contains ONLY index.html + assets/
assert.equal(fs.existsSync(distDir), true, 'dist/ directory must exist')
const distEntries = fs.readdirSync(distDir).sort()
assert.deepEqual(distEntries, ['assets', 'index.html'], `dist/ must strictly contain index.html and assets/, got: ${distEntries}`)
const indexHtml = fs.readFileSync(path.join(distDir, 'index.html'), 'utf8')
assert.equal(/src="\.\//.test(indexHtml) || /href="\.\//.test(indexHtml), true, 'dist/index.html must use relative ./assets/ paths')
console.log('  ✓ dist/ contains strictly index.html + assets/ with relative ./assets/ references')

console.log('=== [2/6] Verifying Data Semantics (Tri-State Ping/Loss, Incremental Merge, GPU, Disk IO, Price) ===')
const formatMod = await import('../src/utils/format.js')

// Tri-state ping/loss
assert.deepEqual(formatMod.parseProbeTriState(false, true), { state: 'disabled', value: null })
assert.deepEqual(formatMod.parseProbeTriState(undefined, false), { state: 'disabled', value: null })
assert.deepEqual(formatMod.parseProbeTriState(null, true), { state: 'timeout', value: null })
assert.deepEqual(formatMod.parseProbeTriState(0, true), { state: 'ok', value: 0 })
assert.deepEqual(formatMod.parseProbeTriState(19.6, true), { state: 'ok', value: 19.6 })

// Incremental merge preserves report-level fields when high-frequency sample omits them
const fullServer = {
  id: 'srv-1',
  cpu: 12,
  ram_used: 1024,
  ram_total: 4096,
  disk_total: 51200,
  disk_used: 12000,
  disk: { read_bps: 4096, write_bps: 2048, read_iops: 10, write_iops: 5, await_ms: 1.2, util: 2.5 },
  gpu_info: [{ id: '0', name: 'RTX 4090', info: 42 }],
  ping_ct: 18,
  loss_ct: 0,
  processes: 188,
  last_updated: 1700000000000
}
const hfSample = {
  ts: 1700000002000,
  payload: { cpu: 62.3, ram_used: 2048, net_in_speed: 16384 }
}
const merged = formatMod.mergeIncrementalSample(fullServer, hfSample)
assert.equal(merged.cpu, 62.3)
assert.equal(merged.ram_used, 2048)
assert.equal(merged.disk_total, 51200, 'disk_total must not be cleared')
assert.deepEqual(merged.disk, fullServer.disk, 'disk IO object must be preserved')
assert.deepEqual(merged.gpu_info, fullServer.gpu_info, 'gpu_info must be preserved')
assert.equal(merged.ping_ct, 18, 'ping_ct must be preserved')
assert.equal(merged.loss_ct, 0, '0% loss must be preserved as 0')
assert.equal(merged.processes, 188, 'processes must be preserved')

// GPU JSON string vs array parsing & Disk IO check & Price semantics
assert.equal(formatMod.parseGpuList('[{"id":"0","name":"H100","info":91.2}]')[0].info, 91.2)
assert.equal(formatMod.hasValidDiskIo(undefined), false)
assert.equal(formatMod.hasValidDiskIo({ read_bps: 0, write_bps: 0, read_iops: 0, write_iops: 0, await_ms: 0, util: 0 }), false)
assert.equal(formatMod.hasValidDiskIo({ read_bps: 2048, write_bps: 0, read_iops: 2, write_iops: 0, await_ms: 0.5, util: 0.3 }), true)
assert.equal(formatMod.formatPriceLabel({ price: '0' }, 'zh'), '免费')
assert.equal(formatMod.formatPriceLabel({ price: '-1' }, 'en'), 'Free')
assert.equal(formatMod.formatPriceLabel({ price: '' }, 'zh'), '')
console.log('  ✓ Tri-state ping/loss (false/null/0), incremental merge, GPU JSON/array, Disk IO, and price semantics passed')

console.log('=== [3/6] Simulating All 4 Auth × Turnstile Matrix Combinations ===')

async function runScenario(name, scenarioFn) {
  const storage = new Map()
  const navigations = []
  const events = []

  globalThis.localStorage = {
    getItem: (k) => (storage.has(k) ? storage.get(k) : null),
    setItem: (k, v) => storage.set(k, String(v)),
    removeItem: (k) => storage.delete(k),
    clear: () => storage.clear()
  }

  const targetListeners = new Map()
  globalThis.window = {
    location: {
      origin: 'https://monitor.example.com',
      host: 'monitor.example.com',
      protocol: 'https:',
      pathname: '/',
      assign: (url) => navigations.push(url)
    },
    matchMedia: () => ({ matches: true, addEventListener: () => {} }),
    addEventListener: (ev, cb) => {
      if (!targetListeners.has(ev)) targetListeners.set(ev, [])
      targetListeners.get(ev).push(cb)
    },
    dispatchEvent: (ev) => {
      events.push(ev.type)
      for (const cb of targetListeners.get(ev.type) || []) cb(ev)
    }
  }
  globalThis.CustomEvent = class CustomEvent {
    constructor(type, init = {}) {
      this.type = type
      this.detail = init.detail
    }
  }
  globalThis.document = {
    title: 'CF Server Monitor',
    hidden: false,
    documentElement: { lang: 'zh-CN', setAttribute: () => {}, style: { setProperty: () => {} }, dataset: {} },
    body: { classList: { toggle: () => {} } },
    querySelector: () => ({ content: 'light dark', getAttribute: () => '' }),
    addEventListener: () => {}
  }

  await scenarioFn({ storage, navigations, events })
  console.log(`  ✓ ${name}`)
}

let importSeq = 0
async function loadFreshHttp() {
  importSeq++
  return import(`../src/utils/http.js?v=${importSeq}`)
}

// Combo 1: Public Site + Turnstile OFF
await runScenario('Combo 1: Public Site + Turnstile OFF (anonymous access, zero Turnstile headers)', async ({ navigations }) => {
  const seenHeaders = []
  globalThis.fetch = async (url, opts) => {
    seenHeaders.push({ url, headers: opts.headers })
    if (url.endsWith('/api/config')) {
      return new Response(JSON.stringify({
        version: '2.8.8',
        is_public: true,
        authorization: false,
        turnstile_enabled: false,
        turnstile_site_key: '',
        verified: false
      }), { status: 200 })
    }
    if (url.endsWith('/api/servers')) {
      return new Response(JSON.stringify({
        servers: [{ id: 'node-1', name: 'Tokyo-01', last_updated: Date.now(), cpu: 12 }],
        stats: { total: 1, online: 1, offline: 0, globalSpeedIn: 100, globalSpeedOut: 50, globalNetTx: 1000, globalNetRx: 2000 },
        regionStats: { JP: 1 },
        sysConfig: { show_three_net_details: false }
      }), { status: 200 })
    }
    throw new Error(`Unexpected URL ${url}`)
  }

  const httpMod = await loadFreshHttp()
  httpMod.setGlobalTurnstileEnabled(false)
  const cfg = await httpMod.httpRequest('/api/config', { includeTurnstile: false })
  assert.equal(cfg.data.is_public, true)
  const srvs = await httpMod.httpRequest('/api/servers')
  assert.equal(srvs.data.servers.length, 1)
  assert.equal(navigations.length, 0, 'Must not redirect anonymous user on public site')
  assert.equal(seenHeaders[1].headers['X-Turnstile-Token'], undefined)
  assert.equal(seenHeaders[1].headers['X-Turnstile-Verified'], undefined)
})

// Combo 2: Public Site + Turnstile ON
await runScenario('Combo 2: Public Site + Turnstile ON (verify once, cache X-Turnstile-Verified, reuse on refresh)', async ({ storage }) => {
  globalThis.fetch = async (url, opts) => {
    if (url.endsWith('/api/config')) {
      if (opts.headers['X-Turnstile-Token'] === 'one-time-tok') {
        return new Response(JSON.stringify({
          is_public: true,
          turnstile_enabled: true,
          turnstile_site_key: 'site-key-123',
          verified: true,
          turnstile_verified: 'encrypted-verified-cookie-1h'
        }), { status: 200 })
      }
      if (opts.headers['X-Turnstile-Verified'] === 'encrypted-verified-cookie-1h') {
        return new Response(JSON.stringify({
          is_public: true,
          turnstile_enabled: true,
          turnstile_site_key: 'site-key-123',
          verified: true
        }), { status: 200 })
      }
      return new Response(JSON.stringify({
        is_public: true,
        turnstile_enabled: true,
        turnstile_site_key: 'site-key-123',
        verified: false
      }), { status: 200 })
    }
    if (url.endsWith('/api/servers')) {
      assert.equal(opts.headers['X-Turnstile-Verified'], 'encrypted-verified-cookie-1h')
      return new Response(JSON.stringify({ servers: [], stats: { total: 0, online: 0, offline: 0 } }), { status: 200 })
    }
    throw new Error(`Unexpected URL ${url}`)
  }

  const httpMod = await loadFreshHttp()
  httpMod.setGlobalTurnstileEnabled(true)
  const initCfg = await httpMod.httpRequest('/api/config', { includeTurnstile: false })
  assert.equal(initCfg.data.verified, false)

  const verifiedCfg = await httpMod.httpRequest('/api/config', { turnstileToken: 'one-time-tok' })
  assert.equal(verifiedCfg.data.verified, true)
  assert.equal(storage.get('turnstile_verified'), 'encrypted-verified-cookie-1h')

  await httpMod.httpRequest('/api/servers')
  const refreshCfg = await httpMod.httpRequest('/api/config')
  assert.equal(refreshCfg.data.verified, true)
})

// Combo 3: Private Site + Turnstile OFF
await runScenario('Combo 3: Private Site + Turnstile OFF (unauthenticated jumps /admin#/admin; authenticated connects WS)', async ({ storage, navigations }) => {
  globalThis.fetch = async (url, opts) => {
    const authed = opts.headers.Authorization === 'Bearer valid-jwt'
    if (url.endsWith('/api/config')) {
      return new Response(JSON.stringify({
        is_public: false,
        authorization: authed,
        turnstile_enabled: false
      }), { status: 200 })
    }
    if (!authed) return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 })
    return new Response(JSON.stringify({ servers: [{ id: 'p-1' }], stats: { total: 1, online: 1, offline: 0 } }), { status: 200 })
  }

  const httpMod = await loadFreshHttp()
  httpMod.setGlobalTurnstileEnabled(false)
  await assert.rejects(() => httpMod.httpRequest('/api/servers'))
  assert.deepEqual(navigations, ['/admin#/admin'])

  storage.set('jwt_token', 'valid-jwt')
  const cfgMod = await import('../src/utils/config.js')
  const sameOriginWs = cfgMod.buildWsUrl('https://monitor.example.com', 'all')
  assert.equal(sameOriginWs, 'wss://monitor.example.com/api/ws?subscribe=all')
  const crossOriginWs = cfgMod.buildWsUrl('https://worker2.example.net', 'p-1')
  assert.equal(crossOriginWs, 'wss://worker2.example.net/api/ws?subscribe=p-1&token=valid-jwt')
})

// Combo 4: Private Site + Turnstile ON
await runScenario('Combo 4: Private Site + Turnstile ON (JWT + X-Turnstile-Verified; 403 clears cache & emits event without reload loop)', async ({ storage, events, navigations }) => {
  storage.set('jwt_token', 'valid-jwt')
  storage.set('turnstile_verified', 'valid-enc-cred')

  let force403 = false
  globalThis.fetch = async (url, opts) => {
    assert.equal(opts.headers.Authorization, 'Bearer valid-jwt')
    if (force403) {
      return new Response(JSON.stringify({ error: 'Turnstile expired' }), { status: 403 })
    }
    assert.equal(opts.headers['X-Turnstile-Verified'], 'valid-enc-cred')
    return new Response(JSON.stringify([{ timestamp: Date.now(), cpu: 20, ping_ct: null, loss_ct: 0 }]), { status: 200 })
  }

  const httpMod = await loadFreshHttp()
  httpMod.setGlobalTurnstileEnabled(true)
  const hist = await httpMod.httpRequest('/api/history/all?id=p-1&hours=0.167')
  assert.equal(hist.data.length, 1)

  force403 = true
  await assert.rejects(() => httpMod.httpRequest('/api/history/all?id=p-1&hours=1'))
  assert.equal(storage.has('turnstile_verified'), false)
  assert.equal(events.includes('cfsm:turnstile-invalid'), true)
  assert.equal(navigations.length, 0)
})

console.log('=== [4/6] Verifying Reactive Telemetry Store (1s Throttle, Multi-apiBase WS, Visibility & Timeout) ===')
{
  const wsInstances = []
  globalThis.WebSocket = class MockWebSocket {
    constructor(url) {
      this.url = url
      this.sent = []
      this.closed = false
      wsInstances.push(this)
      setTimeout(() => this.onopen?.(), 5)
    }
    send(payload) {
      this.sent.push(JSON.parse(payload))
    }
    close() {
      this.closed = true
    }
  }

  globalThis.document = {
    title: 'CFSM',
    hidden: false,
    visibilityListeners: [],
    createElement: () => ({}),
    documentElement: { lang: 'zh-CN', setAttribute: () => {}, style: { setProperty: () => {} }, dataset: {} },
    body: { classList: { toggle: () => {} } },
    querySelector: (sel) => ({
      content: 'light dark',
      getAttribute: () => (sel.includes('apiBase') ? 'https://w1.example.com,https://w2.example.com' : '')
    }),
    addEventListener: (ev, fn) => {
      if (ev === 'visibilitychange') globalThis.document.visibilityListeners.push(fn)
    }
  }
  const cfgMod = await import('../src/utils/config.js')
  cfgMod.resetApiBasesCache()

  let serversCallCount = 0
  globalThis.fetch = async (url) => {
    serversCallCount++
    if (url.startsWith('https://w1.example.com/api/servers')) {
      return new Response(JSON.stringify({
        servers: [{ id: 'w1-node', name: 'Alpha', cpu: 10, disk_total: 40960, last_updated: Date.now() }],
        stats: { total: 1, online: 1, offline: 0, globalSpeedIn: 100, globalSpeedOut: 50, globalNetTx: 10, globalNetRx: 20 }
      }), { status: 200 })
    }
    if (url.startsWith('https://w2.example.com/api/servers')) {
      return new Response(JSON.stringify({
        servers: [{ id: 'w2-node', name: 'Beta', cpu: 20, disk_total: 81920, last_updated: Date.now() }],
        stats: { total: 1, online: 1, offline: 0, globalSpeedIn: 200, globalSpeedOut: 80, globalNetTx: 30, globalNetRx: 40 }
      }), { status: 200 })
    }
    throw new Error(`Unexpected URL ${url}`)
  }

  const storeMod = await import('../src/composables/useTelemetryStore.js')
  const store = storeMod.useTelemetryStore()
  await store.activateDashboard(0)
  await new Promise((r) => setTimeout(r, 20))

  // Verify /api/servers is NOT queried a second time AND healthy WS is reused on repeated Dashboard activation
  await store.activateDashboard(0)
  assert.equal(serversCallCount, 2, 'Each apiBase queried strictly ONCE across repeated Dashboard activations')
  assert.equal(wsInstances.length, 2, 'Healthy Dashboard WS connections reused without redundant reconnect')
  assert.deepEqual(wsInstances[0].sent[0], { type: 'subscribe', scope: 'all', ids: ['w1-node'] })
  assert.deepEqual(wsInstances[1].sent[0], { type: 'subscribe', scope: 'all', ids: ['w2-node'] })

  // High-frequency WS burst -> buffered in memory, NOT updating immediately, merged after 1s
  wsInstances[0].onmessage({
    data: JSON.stringify({
      type: 'batchUpdate',
      updates: [{ serverId: 'w1-node', samples: [{ ts: Date.now(), data: { cpu: 44 } }, { ts: Date.now(), data: { cpu: 79 } }] }]
    })
  })
  assert.equal(store.getServerByIdFromMemory('w1-node').cpu, 10, 'Must buffer WS burst and not re-render immediately')
  await new Promise((r) => setTimeout(r, 1060))
  assert.equal(store.getServerByIdFromMemory('w1-node').cpu, 79, 'Merged latest value after 1s throttle window')
  assert.equal(store.getServerByIdFromMemory('w1-node').disk_total, 40960, 'Incremental merge preserved disk_total')

  // Visibility hidden -> closes all WS immediately
  globalThis.document.hidden = true
  for (const fn of globalThis.document.visibilityListeners) fn()
  assert.equal(wsInstances.every((w) => w.closed), true, 'All WS connections closed immediately when hidden')

  // Visibility visible -> replenishes REST once and reconnects WS
  globalThis.document.hidden = false
  for (const fn of globalThis.document.visibilityListeners) await fn()
  await new Promise((r) => setTimeout(r, 20))
  assert.equal(serversCallCount, 4, 'Visibility recovery replenished REST once per apiBase')
  assert.equal(wsInstances.length, 4, 'Visibility recovery reopened WS per apiBase')

  // Standalone Detail Page -> closes subscribe=all, queries /api/server + /api/history/all?hours=0.167, opens subscribe=<id>
  let detailCalls = []
  globalThis.fetch = async (url) => {
    detailCalls.push(url)
    if (url === 'https://w1.example.com/api/server?id=w1-node') {
      return new Response(JSON.stringify({ id: 'w1-node', name: 'Alpha', cpu: 25, last_updated: Date.now() }), { status: 200 })
    }
    if (url.startsWith('https://w1.example.com/api/history/all?id=w1-node&hours=')) {
      return new Response(JSON.stringify([{ timestamp: Date.now(), cpu: 25, ping_ct: null, loss_ct: 0 }]), { status: 200 })
    }
    throw new Error(`Unexpected detail URL ${url}`)
  }
  await store.activateServerDetail('w1-node', 0)
  await new Promise((r) => setTimeout(r, 20))
  assert.deepEqual(detailCalls, [
    'https://w1.example.com/api/server?id=w1-node',
    'https://w1.example.com/api/history/all?id=w1-node&hours=0.167'
  ])
  assert.equal(wsInstances[wsInstances.length - 1].url.includes('subscribe=w1-node'), true, 'Detail page must use subscribe=<id>')

  store.deactivateServerDetail()
  console.log('  ✓ Multi-apiBase ID isolation, single REST query, 1s WS throttle, visibility recovery & Detail subscribe=<id> verified')
}

console.log('=== [5/6] Verifying GitHub Actions Workflow Requirements ===')
const wfContent = fs.readFileSync(path.join(rootDir, '.github/workflows/deploy-dist.yml'), 'utf8')
assert.equal(/branches:\s*\n\s*-\s*main\s*\n\s*-\s*master/.test(wfContent), true, 'Workflow must trigger on main/master')
assert.equal(/workflow_dispatch:/.test(wfContent), true, 'Workflow must support workflow_dispatch')
assert.equal(/concurrency:/.test(wfContent), true, 'Workflow must configure concurrency')
assert.equal(/push\s+-f|--force/.test(wfContent), false, 'Workflow must NOT force push')
assert.equal(/git log -1 --pretty=%B/.test(wfContent), true, 'Workflow must preserve source commit message')
assert.equal(/refs\/heads\/dist/.test(wfContent), true, 'Workflow must push to fixed dist branch')
for (const secretName of ['API_BASE', 'TITLE', 'BACKGROUND_IMAGE', 'CSP_API', 'CSP_STATIC']) {
  assert.equal(wfContent.includes(`secrets.${secretName}`), true, `Workflow must inject secrets.${secretName}`)
}
console.log('  ✓ Workflow deploy-dist.yml meets every branch, commit message, non-force-push, concurrency, and Secrets rule')

console.log('=== [6/6] ALL COMPLIANCE CHECKS PASSED! ===')
