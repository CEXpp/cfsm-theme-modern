import { getAdminEntryUrl, getApiBases } from './config.js'

export const STORAGE_KEYS = Object.freeze({
  JWT_TOKEN: 'jwt_token',
  TURNSTILE_TOKEN: 'turnstile_token',
  TURNSTILE_VERIFIED: 'turnstile_verified'
})

export const TURNSTILE_INVALID_EVENT = 'cfsm:turnstile-invalid'
export const AUTH_REQUIRED_EVENT = 'cfsm:auth-required'

let globalTurnstileEnabled = null

export function setGlobalTurnstileEnabled(enabled) {
  globalTurnstileEnabled = Boolean(enabled)
}

export function getGlobalTurnstileEnabled() {
  return globalTurnstileEnabled
}

export function readStorage(key) {
  try {
    return localStorage.getItem(key) || ''
  } catch {
    return ''
  }
}

export function writeStorage(key, value) {
  try {
    if (value == null || value === '') {
      localStorage.removeItem(key)
    } else {
      localStorage.setItem(key, String(value))
    }
  } catch {
    // Ignore storage quota / privacy errors
  }
}

export function getJwtToken() {
  return readStorage(STORAGE_KEYS.JWT_TOKEN)
}

export function clearJwtToken() {
  writeStorage(STORAGE_KEYS.JWT_TOKEN, '')
}

function perBaseVerifiedKey(baseUrl) {
  return baseUrl ? `${STORAGE_KEYS.TURNSTILE_VERIFIED}::${baseUrl}` : STORAGE_KEYS.TURNSTILE_VERIFIED
}

export function getTurnstileVerified(baseUrl = '') {
  if (baseUrl) {
    const specific = readStorage(perBaseVerifiedKey(baseUrl))
    if (specific) return specific
  }
  return readStorage(STORAGE_KEYS.TURNSTILE_VERIFIED)
}

export function saveTurnstileVerified(verifiedValue, baseUrl = '') {
  if (!verifiedValue) return
  writeStorage(STORAGE_KEYS.TURNSTILE_VERIFIED, verifiedValue)
  if (baseUrl) {
    writeStorage(perBaseVerifiedKey(baseUrl), verifiedValue)
  }
  writeStorage(STORAGE_KEYS.TURNSTILE_TOKEN, '')
}

export function clearTurnstileCredentials(baseUrl = '') {
  writeStorage(STORAGE_KEYS.TURNSTILE_TOKEN, '')
  writeStorage(STORAGE_KEYS.TURNSTILE_VERIFIED, '')
  if (baseUrl) {
    writeStorage(perBaseVerifiedKey(baseUrl), '')
  }
}

export function redirectToAdminLogin(baseUrl = '') {
  if (typeof window === 'undefined') return
  const target = getAdminEntryUrl(baseUrl)
  window.location.assign(target)
}

export class HttpError extends Error {
  constructor(message, status, code = null, baseUrl = '') {
    super(message)
    this.name = 'HttpError'
    this.status = status
    this.code = code
    this.baseUrl = baseUrl
  }
}

function buildHeaders({
  baseUrl = '',
  includeAuth = true,
  includeTurnstile = true,
  turnstileToken = '',
  hasBody = false
} = {}) {
  const headers = {
    Accept: 'application/json'
  }
  if (hasBody) {
    headers['Content-Type'] = 'application/json'
  }

  if (includeAuth) {
    const jwt = getJwtToken()
    if (jwt) {
      headers.Authorization = `Bearer ${jwt}`
    }
  }

  // Never attach Turnstile headers when turnstile_enabled !== true
  const shouldAttachTurnstile =
    includeTurnstile &&
    (globalTurnstileEnabled === true ||
      (globalTurnstileEnabled === null && Boolean(turnstileToken || getTurnstileVerified(baseUrl))))

  if (shouldAttachTurnstile) {
    if (turnstileToken) {
      headers['X-Turnstile-Token'] = turnstileToken
    } else {
      const verified = getTurnstileVerified(baseUrl)
      if (verified) {
        headers['X-Turnstile-Verified'] = verified
      }
    }
  }

  return headers
}

export async function httpRequest(path, {
  method = 'GET',
  body = undefined,
  baseUrl = '',
  includeAuth = true,
  includeTurnstile = true,
  turnstileToken = '',
  autoRedirect401 = true,
  emit403Event = true,
  timeoutMs = 15000,
  signal = undefined
} = {}) {
  const resolvedBase = baseUrl || getApiBases()[0] || ''
  const controller = new AbortController()
  const timer = timeoutMs > 0
    ? setTimeout(() => controller.abort(new DOMException('Request timeout', 'TimeoutError')), timeoutMs)
    : null

  const onAbort = () => controller.abort(signal?.reason)
  if (signal) {
    if (signal.aborted) controller.abort(signal.reason)
    else signal.addEventListener('abort', onAbort, { once: true })
  }

  try {
    const res = await fetch(`${resolvedBase}${path}`, {
      method,
      headers: buildHeaders({
        baseUrl: resolvedBase,
        includeAuth,
        includeTurnstile,
        turnstileToken,
        hasBody: body !== undefined
      }),
      body: body !== undefined ? JSON.stringify(body) : undefined,
      credentials: 'include',
      signal: controller.signal
    })

    if (res.status === 401) {
      clearJwtToken()
      if (autoRedirect401) {
        redirectToAdminLogin(resolvedBase)
      } else if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent(AUTH_REQUIRED_EVENT, { detail: { baseUrl: resolvedBase, path } }))
      }
      throw new HttpError('Unauthorized (401)', 401, 401, resolvedBase)
    }

    if (res.status === 403) {
      clearTurnstileCredentials(resolvedBase)
      if (emit403Event && typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent(TURNSTILE_INVALID_EVENT, { detail: { baseUrl: resolvedBase } }))
      }
      throw new HttpError('Turnstile verification required (403)', 403, 403, resolvedBase)
    }

    let payload = null
    try {
      payload = await res.json()
    } catch {
      payload = null
    }

    if (!res.ok) {
      const msg = payload?.error || payload?.message || `HTTP ${res.status}`
      throw new HttpError(msg, res.status, payload?.code || payload?.message || res.status, resolvedBase)
    }

    if (payload && typeof payload === 'object' && payload.turnstile_verified) {
      saveTurnstileVerified(payload.turnstile_verified, resolvedBase)
    }

    return { data: payload, baseUrl: resolvedBase, status: res.status }
  } finally {
    if (timer) clearTimeout(timer)
    if (signal) signal.removeEventListener('abort', onAbort)
  }
}
