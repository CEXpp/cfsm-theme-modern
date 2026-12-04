const stripTrailingSlash = (val) => String(val || '').trim().replace(/\/+$/, '')

let cachedConfiguredBases = null
let cachedBases = null

export function resetApiBasesCache() {
  cachedConfiguredBases = null
  cachedBases = null
}

export function getConfiguredApiBases() {
  if (cachedConfiguredBases) return cachedConfiguredBases
  if (typeof document === 'undefined') return []
  const metaContent = document.querySelector('meta[name="apiBase"]')?.getAttribute('content') || ''
  cachedConfiguredBases = metaContent
    .split(',')
    .map(stripTrailingSlash)
    .filter(Boolean)
  return cachedConfiguredBases
}

export function getApiBases() {
  if (cachedBases && cachedBases.length > 0) return cachedBases
  const configured = getConfiguredApiBases()
  if (configured.length > 0) {
    cachedBases = configured
    return cachedBases
  }
  const origin = typeof window !== 'undefined' ? stripTrailingSlash(window.location.origin) : ''
  cachedBases = origin ? [origin] : ['']
  return cachedBases
}

export function isCrossOriginBase(baseUrl) {
  if (typeof window === 'undefined' || !baseUrl) return false
  try {
    const u = new URL(baseUrl, window.location.origin)
    return u.origin !== window.location.origin
  } catch {
    return false
  }
}

export function getAdminEntryUrl(baseUrl = '') {
  const targetBase = stripTrailingSlash(baseUrl) || getConfiguredApiBases()[0] || ''
  if (targetBase && isCrossOriginBase(targetBase)) {
    return `${targetBase}/admin#/admin`
  }
  return '/admin#/admin'
}

export function getStaticAssetUrl(assetPath, serverBaseUrl = '') {
  const normalized = assetPath.startsWith('/') ? assetPath : `/${assetPath}`
  const targetBase = stripTrailingSlash(serverBaseUrl) || getConfiguredApiBases()[0] || ''
  if (targetBase && isCrossOriginBase(targetBase)) {
    return `${targetBase}${normalized}`
  }
  return normalized
}

export function buildWsUrl(baseUrl, subscribeTarget = 'all') {
  const fallbackOrigin = typeof window !== 'undefined' ? window.location.origin : 'https://localhost'
  const parsed = new URL(baseUrl || fallbackOrigin, fallbackOrigin)
  parsed.protocol = parsed.protocol === 'https:' ? 'wss:' : 'ws:'
  parsed.pathname = '/api/ws'
  parsed.search = ''
  parsed.hash = ''
  parsed.searchParams.set('subscribe', subscribeTarget)

  const sameHost = typeof window !== 'undefined' && parsed.host === window.location.host
  if (!sameHost) {
    try {
      const token = localStorage.getItem('jwt_token')
      if (token) {
        parsed.searchParams.set('token', token)
      }
    } catch {
      // Ignore storage access errors in restricted modes
    }
  }
  return parsed.toString()
}
