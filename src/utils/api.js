import { httpRequest } from './http.js'

export const ALLOWED_HISTORY_HOURS = Object.freeze([
  0.167,
  0.5,
  1,
  6,
  12,
  24,
  48,
  96,
  168
])

export const DEFAULT_HISTORY_HOURS = 0.167

export function normalizeHistoryHours(hours) {
  const num = Number(hours)
  if (ALLOWED_HISTORY_HOURS.includes(num)) return num
  return DEFAULT_HISTORY_HOURS
}

/**
 * 1. GET /api/config
 * Invoked once on initial bootstrap (or single Turnstile token exchange).
 */
export async function fetchSiteConfig({
  baseUrl = '',
  includeTurnstile = true,
  turnstileToken = '',
  autoRedirect401 = false,
  emit403Event = false
} = {}) {
  return httpRequest('/api/config', {
    method: 'GET',
    baseUrl,
    includeTurnstile,
    turnstileToken,
    autoRedirect401,
    emit403Event
  })
}

/**
 * 2. GET /api/servers
 * Invoked once on Dashboard entry (or once on visibility recovery).
 */
export async function fetchServerList({ baseUrl = '', autoRedirect401 = true, signal } = {}) {
  return httpRequest('/api/servers', {
    method: 'GET',
    baseUrl,
    autoRedirect401,
    signal
  })
}

/**
 * 3. GET /api/server?id=<id>
 * Invoked on standalone ServerDetail view.
 */
export async function fetchServerDetail(serverId, { baseUrl = '', autoRedirect401 = true, signal } = {}) {
  const encoded = encodeURIComponent(String(serverId || ''))
  return httpRequest(`/api/server?id=${encoded}`, {
    method: 'GET',
    baseUrl,
    autoRedirect401,
    signal
  })
}

/**
 * 4. GET /api/history/all?id=<id>&hours=<hours>
 * Default hours = 0.167 (10m). Re-queried ONLY when user switches time range.
 */
export async function fetchServerHistory(
  serverId,
  hours = DEFAULT_HISTORY_HOURS,
  { baseUrl = '', autoRedirect401 = true, signal } = {}
) {
  const safeHours = normalizeHistoryHours(hours)
  const encoded = encodeURIComponent(String(serverId || ''))
  return httpRequest(`/api/history/all?id=${encoded}&hours=${safeHours}`, {
    method: 'GET',
    baseUrl,
    autoRedirect401,
    signal
  })
}

/**
 * 5. POST /api/theme_options
 * Saves theme-specific runtime configuration (must be plain non-array object).
 */
export async function saveThemeOptionsApi(themeOptions, { baseUrl = '' } = {}) {
  if (!themeOptions || typeof themeOptions !== 'object' || Array.isArray(themeOptions)) {
    throw new Error('invalidThemeOptionsFormat')
  }
  return httpRequest('/api/theme_options', {
    method: 'POST',
    baseUrl,
    body: { theme_options: themeOptions },
    autoRedirect401: true
  })
}
