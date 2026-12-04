import { reactive, ref } from 'vue'
import { saveThemeOptionsApi } from '../utils/api.js'
import { getJwtToken, writeStorage } from '../utils/http.js'
import { setUserLanguageOverride } from './useI18n.js'

export const DEFAULT_THEME_OPTIONS = Object.freeze({
  layout: 'bento', // 'bento' | 'strip' | 'table'
  density: 'comfortable', // 'compact' | 'comfortable' | 'spacious'
  color_mode: 'auto', // 'auto' | 'light' | 'dark'
  accent: 'indigo', // 'indigo' | 'emerald' | 'amber' | 'crimson' | 'cyan' | 'graphite'
  surface_alpha: 88, // 60 - 100 (%)
  show_sparkline: true,
  show_billing: true,
  show_traffic: true,
  language: 'auto' // 'auto' | 'zh' | 'en'
})

const VALID_LAYOUTS = new Set(['bento', 'strip', 'table'])
const VALID_DENSITIES = new Set(['compact', 'comfortable', 'spacious'])
const VALID_COLOR_MODES = new Set(['auto', 'light', 'dark'])
const VALID_ACCENTS = new Set(['indigo', 'emerald', 'amber', 'crimson', 'cyan', 'graphite'])
const VALID_LANGS = new Set(['auto', 'zh', 'en'])

const themeState = reactive({ ...DEFAULT_THEME_OPTIONS })
const sitePreferredTheme = ref('auto')
const savingTheme = ref(false)
const saveFeedback = ref('')

function sanitizeThemeOptions(raw = {}) {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}
  const alphaNum = Number(src.surface_alpha)
  return {
    layout: VALID_LAYOUTS.has(src.layout) ? src.layout : DEFAULT_THEME_OPTIONS.layout,
    density: VALID_DENSITIES.has(src.density) ? src.density : DEFAULT_THEME_OPTIONS.density,
    color_mode: VALID_COLOR_MODES.has(src.color_mode) ? src.color_mode : DEFAULT_THEME_OPTIONS.color_mode,
    accent: VALID_ACCENTS.has(src.accent) ? src.accent : DEFAULT_THEME_OPTIONS.accent,
    surface_alpha: Number.isFinite(alphaNum) ? Math.min(100, Math.max(60, Math.round(alphaNum))) : DEFAULT_THEME_OPTIONS.surface_alpha,
    show_sparkline: typeof src.show_sparkline === 'boolean' ? src.show_sparkline : DEFAULT_THEME_OPTIONS.show_sparkline,
    show_billing: typeof src.show_billing === 'boolean' ? src.show_billing : DEFAULT_THEME_OPTIONS.show_billing,
    show_traffic: typeof src.show_traffic === 'boolean' ? src.show_traffic : DEFAULT_THEME_OPTIONS.show_traffic,
    language: VALID_LANGS.has(src.language) ? src.language : DEFAULT_THEME_OPTIONS.language
  }
}

export function applyThemeToDom() {
  if (typeof document === 'undefined') return
  const root = document.documentElement

  // Resolve effective color scheme: theme_options.color_mode -> /api/config preferred_theme -> system ('light dark')
  let effectiveMode = themeState.color_mode
  if (effectiveMode === 'auto') {
    if (sitePreferredTheme.value === 'dark' || sitePreferredTheme.value === 'light') {
      effectiveMode = sitePreferredTheme.value
    }
  }

  const metaScheme = document.querySelector?.('meta[name="color-scheme"]')
  if (effectiveMode === 'dark' || effectiveMode === 'light') {
    if (metaScheme) metaScheme.content = effectiveMode
    root.setAttribute('data-color-mode', effectiveMode)
    // Cache strictly for FOUC prevention on initial HTML paint (server remains source of truth)
    writeStorage('cfsm_color_scheme', effectiveMode)
  } else {
    if (metaScheme) metaScheme.content = 'light dark'
    root.setAttribute('data-color-mode', 'auto')
    writeStorage('cfsm_color_scheme', '')
  }

  root.setAttribute('data-accent', themeState.accent)
  root.setAttribute('data-density', themeState.density)
  root.style.setProperty('--density', themeState.density)
  root.style.setProperty('--surface-alpha', `${themeState.surface_alpha}%`)

  setUserLanguageOverride(themeState.language)
}

export function hydrateThemeFromConfig(siteConfig) {
  sitePreferredTheme.value = siteConfig?.preferred_theme || 'auto'
  const merged = sanitizeThemeOptions(siteConfig?.theme_options || {})
  Object.assign(themeState, merged)
  applyThemeToDom()
}

export function updateThemeOption(key, value) {
  if (!(key in DEFAULT_THEME_OPTIONS)) return
  const next = sanitizeThemeOptions({ ...themeState, [key]: value })
  Object.assign(themeState, next)
  saveFeedback.value = ''
  applyThemeToDom()
}

export function resetThemeToDefaults() {
  Object.assign(themeState, { ...DEFAULT_THEME_OPTIONS })
  saveFeedback.value = ''
  applyThemeToDom()
}

export async function persistThemeOptionsToServer(isAuthorized = false) {
  if (!isAuthorized && !getJwtToken()) {
    saveFeedback.value = 'need-auth'
    return false
  }
  savingTheme.value = true
  saveFeedback.value = ''
  try {
    const payload = sanitizeThemeOptions(themeState)
    const { data } = await saveThemeOptionsApi(payload)
    if (data?.theme_options && typeof data.theme_options === 'object' && !Array.isArray(data.theme_options)) {
      Object.assign(themeState, sanitizeThemeOptions(data.theme_options))
      applyThemeToDom()
    }
    saveFeedback.value = 'saved'
    return true
  } catch (err) {
    saveFeedback.value = err?.message || 'error'
    throw err
  } finally {
    savingTheme.value = false
  }
}

export function useTheme() {
  return {
    themeState,
    savingTheme,
    saveFeedback,
    updateThemeOption,
    resetThemeToDefaults,
    persistThemeOptionsToServer,
    applyThemeToDom
  }
}
