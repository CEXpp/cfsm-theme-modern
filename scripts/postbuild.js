#!/usr/bin/env node
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const rootDir = path.resolve(__dirname, '..')
const distDir = path.join(rootDir, 'dist')

function loadDotEnv(filePath) {
  if (!fs.existsSync(filePath)) return
  const content = fs.readFileSync(filePath, 'utf8')
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line || line.startsWith('#')) continue
    const idx = line.indexOf('=')
    if (idx === -1) continue
    const key = line.slice(0, idx).trim()
    let val = line.slice(idx + 1).trim()
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1)
    }
    if (!(key in process.env)) {
      process.env[key] = val
    }
  }
}

function normalizeOrigin(raw) {
  const trimmed = String(raw || '').trim()
  if (!trimmed || /[\s;"']/.test(trimmed)) return ''
  try {
    const u = new URL(trimmed)
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return ''
    if (u.username || u.password || u.search || u.hash) return ''
    if (u.pathname && u.pathname !== '/') return ''
    return u.origin
  } catch {
    return ''
  }
}

function parseOrigins(csv) {
  return [...new Set(String(csv || '').split(',').map(normalizeOrigin).filter(Boolean))]
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function escapeCssUrl(val) {
  return String(val).replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/"/g, '\\"')
}

function buildBackgroundStyle(url) {
  const safe = escapeCssUrl(String(url || '').trim())
  if (!safe) return ''
  return `<style>body{background-image:url('${safe}') !important;background-size:cover !important;background-attachment:fixed !important;background-position:center !important;background-repeat:no-repeat !important;}</style>`
}

function buildStaticCspMeta({ apiOrigins = [], staticOrigins = [] }) {
  if (apiOrigins.length === 0 && staticOrigins.length === 0) return ''
  const wsOrigins = apiOrigins.flatMap((o) => {
    if (o.startsWith('https://')) return [o, o.replace('https://', 'wss://')]
    if (o.startsWith('http://')) return [o, o.replace('http://', 'ws://')]
    return [o]
  })
  const uniq = (arr) => [...new Set(arr.filter(Boolean))].join(' ')
  const directives = [
    `default-src 'self'`,
    `script-src ${uniq(["'self'", "'unsafe-inline'", 'https://challenges.cloudflare.com', 'https://static.cloudflareinsights.com', ...staticOrigins])}`,
    `style-src ${uniq(["'self'", "'unsafe-inline'", 'https://challenges.cloudflare.com', ...staticOrigins])}`,
    `img-src ${uniq(["'self'", 'https://challenges.cloudflare.com', 'https://raw.githubusercontent.com', ...apiOrigins, ...staticOrigins, 'data:'])}`,
    `font-src ${uniq(["'self'", 'https://challenges.cloudflare.com', ...staticOrigins, 'data:'])}`,
    `connect-src ${uniq(["'self'", 'https://challenges.cloudflare.com', 'https://static.cloudflareinsights.com', ...wsOrigins])}`,
    `frame-src https://challenges.cloudflare.com`,
    `object-src 'none'`,
    `base-uri 'self'`
  ].join('; ')
  return `<meta http-equiv="Content-Security-Policy" content="${escapeHtml(directives)}">`
}

loadDotEnv(path.join(rootDir, '.env'))

const apiOrigins = parseOrigins(process.env.API_BASE || '')
const cspApiOrigins = parseOrigins(process.env.CSP_API || '')
const cspStaticOrigins = parseOrigins(process.env.CSP_STATIC || '')
const title = String(process.env.TITLE || '').trim()
const bgImage = String(process.env.BACKGROUND_IMAGE || '').trim()

const indexPath = path.join(distDir, 'index.html')
if (!fs.existsSync(indexPath)) {
  throw new Error('dist/index.html not found after build')
}

let html = fs.readFileSync(indexPath, 'utf8')

if (title) {
  html = html.replace(/<title>.*?<\/title>/is, `<title>${escapeHtml(title)}</title>`)
}

if (apiOrigins.length > 0) {
  const meta = `<meta name="apiBase" content="${escapeHtml(apiOrigins.join(','))}">`
  if (/<meta\b(?=[^>]*\bname=["']apiBase["'])[^>]*>/i.test(html)) {
    html = html.replace(/<meta\b(?=[^>]*\bname=["']apiBase["'])[^>]*>/i, meta)
  } else {
    html = html.replace('</head>', `  ${meta}\n</head>`)
  }
}

if (cspApiOrigins.length > 0 || cspStaticOrigins.length > 0) {
  const cspMeta = buildStaticCspMeta({
    apiOrigins: [...apiOrigins, ...cspApiOrigins],
    staticOrigins: cspStaticOrigins
  })
  if (cspMeta) {
    html = html.replace('</head>', `  ${cspMeta}\n</head>`)
  }
}

if (bgImage) {
  html = html.replace('</head>', `  ${buildBackgroundStyle(bgImage)}\n</head>`)
}

fs.writeFileSync(indexPath, html, 'utf8')

// Strict artifact validation: ONLY index.html and assets/ are permitted in dist/
const entries = fs.readdirSync(distDir).sort()
const illegal = entries.filter((name) => name !== 'index.html' && name !== 'assets')
if (illegal.length > 0) {
  throw new Error(`Invalid entries in dist/: ${illegal.join(', ')}. Only index.html and assets/ are permitted.`)
}
console.log('[postbuild] Verified dist/ contains strictly index.html + assets/')
