<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from '../composables/useI18n.js'
import { useSiteConfig } from '../composables/useSiteConfig.js'
import { useTheme } from '../composables/useTheme.js'
import { getAdminEntryUrl } from '../utils/config.js'
import { closeDialogAnimated, wireDialogLightDismiss } from '../utils/dialog.js'

const props = defineProps({
  open: { type: Boolean, default: false }
})

const emit = defineEmits(['close'])

const { t } = useI18n()
const { isAuthenticated } = useSiteConfig()
const {
  themeState,
  savingTheme,
  saveFeedback,
  updateThemeOption,
  resetThemeToDefaults,
  persistThemeOptionsToServer
} = useTheme()

const dialogRef = ref(null)
let cleanupWire = null

const ACCENT_SWATCHES = computed(() => [
  { id: 'indigo', label: t('accentIndigo'), color: 'oklch(58% 0.20 268)' },
  { id: 'emerald', label: t('accentEmerald'), color: 'oklch(62% 0.17 160)' },
  { id: 'amber', label: t('accentAmber'), color: 'oklch(66% 0.16 65)' },
  { id: 'crimson', label: t('accentCrimson'), color: 'oklch(60% 0.20 18)' },
  { id: 'cyan', label: t('accentCyan'), color: 'oklch(64% 0.14 216)' },
  { id: 'graphite', label: t('accentGraphite'), color: 'oklch(52% 0.01 260)' }
])

const adminHref = computed(() => getAdminEntryUrl())

onMounted(() => {
  if (dialogRef.value) {
    cleanupWire = wireDialogLightDismiss(dialogRef.value, requestClose)
    dialogRef.value.addEventListener('close', () => {
      dialogRef.value.returnValue = ''
      emit('close')
    })
    if (props.open && !dialogRef.value.open) {
      dialogRef.value.showModal()
    }
  }
})

onBeforeUnmount(() => {
  cleanupWire?.()
})

watch(
  () => props.open,
  async (val) => {
    const el = dialogRef.value
    if (!el) return
    if (val && !el.open) {
      el.showModal()
    } else if (!val && el.open) {
      await closeDialogAnimated(el)
    }
  }
)

async function requestClose() {
  if (dialogRef.value?.open) {
    await closeDialogAnimated(dialogRef.value)
  } else {
    emit('close')
  }
}

async function handleSaveCloud() {
  try {
    await persistThemeOptionsToServer(isAuthenticated.value)
  } catch {
    // Error message reflected in saveFeedback
  }
}
</script>

<template>
  <dialog
    ref="dialogRef"
    class="modern-dialog"
    closedby="any"
    aria-labelledby="studio-dialog-title"
  >
    <div class="dialog-shell">
      <div class="dialog-header">
        <div>
          <h1 id="studio-dialog-title" style="font-size: 1.05rem; font-weight: 650;">
            {{ t('studioTitle') }}
          </h1>
          <p style="font-size: 0.75rem; color: var(--text-muted); margin-block-start: 0.15rem;">
            {{ t('studioSubtitle') }}
          </p>
        </div>
        <button type="button" class="btn btn--ghost" :aria-label="t('close')" @click="requestClose">✕</button>
      </div>

      <div class="dialog-body">
        <!-- Layout Mode -->
        <fieldset style="border: 0; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 0.45rem;">
          <legend style="font-size: 0.8rem; font-weight: 600; margin-block-end: 0.35rem;">{{ t('layoutMode') }}</legend>
          <div class="segmented-group" style="display: grid; grid-template-columns: repeat(3, 1fr);">
            <button
              type="button"
              class="segmented-btn"
              style="justify-content: center;"
              :aria-pressed="themeState.layout === 'bento'"
              @click="updateThemeOption('layout', 'bento')"
            >{{ t('viewBento') }}</button>
            <button
              type="button"
              class="segmented-btn"
              style="justify-content: center;"
              :aria-pressed="themeState.layout === 'strip'"
              @click="updateThemeOption('layout', 'strip')"
            >{{ t('viewStrip') }}</button>
            <button
              type="button"
              class="segmented-btn"
              style="justify-content: center;"
              :aria-pressed="themeState.layout === 'table'"
              @click="updateThemeOption('layout', 'table')"
            >{{ t('viewTable') }}</button>
          </div>
        </fieldset>

        <!-- Color Scheme (3-state settings control per Modern Web Guidance dark-mode-toggle) -->
        <fieldset style="border: 0; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 0.45rem;">
          <legend style="font-size: 0.8rem; font-weight: 600; margin-block-end: 0.35rem;">{{ t('colorScheme') }}</legend>
          <div class="segmented-group" style="display: grid; grid-template-columns: repeat(3, 1fr);">
            <button
              type="button"
              class="segmented-btn"
              style="justify-content: center;"
              :aria-pressed="themeState.color_mode === 'auto'"
              @click="updateThemeOption('color_mode', 'auto')"
            >{{ t('schemeAuto') }}</button>
            <button
              type="button"
              class="segmented-btn"
              style="justify-content: center;"
              :aria-pressed="themeState.color_mode === 'light'"
              @click="updateThemeOption('color_mode', 'light')"
            >{{ t('schemeLight') }}</button>
            <button
              type="button"
              class="segmented-btn"
              style="justify-content: center;"
              :aria-pressed="themeState.color_mode === 'dark'"
              @click="updateThemeOption('color_mode', 'dark')"
            >{{ t('schemeDark') }}</button>
          </div>
        </fieldset>

        <!-- Information Density -->
        <fieldset style="border: 0; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 0.45rem;">
          <legend style="font-size: 0.8rem; font-weight: 600; margin-block-end: 0.35rem;">{{ t('densityMode') }}</legend>
          <div class="segmented-group" style="display: grid; grid-template-columns: repeat(3, 1fr);">
            <button
              type="button"
              class="segmented-btn"
              style="justify-content: center;"
              :aria-pressed="themeState.density === 'compact'"
              @click="updateThemeOption('density', 'compact')"
            >{{ t('densityCompact') }}</button>
            <button
              type="button"
              class="segmented-btn"
              style="justify-content: center;"
              :aria-pressed="themeState.density === 'comfortable'"
              @click="updateThemeOption('density', 'comfortable')"
            >{{ t('densityComfortable') }}</button>
            <button
              type="button"
              class="segmented-btn"
              style="justify-content: center;"
              :aria-pressed="themeState.density === 'spacious'"
              @click="updateThemeOption('density', 'spacious')"
            >{{ t('densitySpacious') }}</button>
          </div>
        </fieldset>

        <!-- OKLCH Accent Palette (Checkmark + Text so never conveyed by color alone) -->
        <fieldset style="border: 0; padding: 0; margin: 0;">
          <legend style="font-size: 0.8rem; font-weight: 600; margin-block-end: 0.45rem;">{{ t('accentPalette') }}</legend>
          <div style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.45rem;">
            <button
              v-for="sw in ACCENT_SWATCHES"
              :key="sw.id"
              type="button"
              class="btn"
              style="justify-content: flex-start; gap: 0.5rem;"
              :style="themeState.accent === sw.id ? 'border-color: var(--accent); background: var(--accent-soft);' : ''"
              :aria-pressed="themeState.accent === sw.id"
              @click="updateThemeOption('accent', sw.id)"
            >
              <span
                :style="{ backgroundColor: sw.color }"
                style="inline-size: 0.9rem; block-size: 0.9rem; border-radius: 50%; flex-shrink: 0; forced-color-adjust: none;"
                aria-hidden="true"
              ></span>
              <span style="flex: 1; text-align: start;">{{ sw.label }}</span>
              <span v-if="themeState.accent === sw.id" aria-hidden="true">✓</span>
            </button>
          </div>
        </fieldset>

        <!-- Glass Surface Opacity -->
        <div style="display: flex; flex-direction: column; gap: 0.35rem;">
          <label for="surface-alpha-range" style="font-size: 0.8rem; font-weight: 600; display: flex; justify-content: space-between;">
            <span>{{ t('surfaceGlass') }}</span>
            <span class="mono">{{ themeState.surface_alpha }}%</span>
          </label>
          <input
            id="surface-alpha-range"
            type="range"
            min="60"
            max="100"
            step="2"
            :value="themeState.surface_alpha"
            @input="updateThemeOption('surface_alpha', Number($event.target.value))"
          >
        </div>

        <!-- Interface Language -->
        <fieldset style="border: 0; padding: 0; margin: 0;">
          <legend style="font-size: 0.8rem; font-weight: 600; margin-block-end: 0.35rem;">{{ t('languagePref') }}</legend>
          <div class="segmented-group" style="display: grid; grid-template-columns: repeat(3, 1fr);">
            <button
              type="button"
              class="segmented-btn"
              style="justify-content: center;"
              :aria-pressed="themeState.language === 'auto'"
              @click="updateThemeOption('language', 'auto')"
            >{{ t('langAuto') }}</button>
            <button
              type="button"
              class="segmented-btn"
              style="justify-content: center;"
              :aria-pressed="themeState.language === 'zh'"
              @click="updateThemeOption('language', 'zh')"
            >简体中文</button>
            <button
              type="button"
              class="segmented-btn"
              style="justify-content: center;"
              :aria-pressed="themeState.language === 'en'"
              @click="updateThemeOption('language', 'en')"
            >English</button>
          </div>
        </fieldset>

        <!-- Card Module Toggles -->
        <fieldset style="border: 0; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 0.45rem;">
          <legend style="font-size: 0.8rem; font-weight: 600; margin-block-end: 0.25rem;">{{ t('cardModules') }}</legend>

          <label style="display: flex; align-items: center; justify-content: space-between; font-size: 0.82rem; cursor: pointer;">
            <span>{{ t('modSparkline') }}</span>
            <input
              type="checkbox"
              :checked="themeState.show_sparkline"
              @change="updateThemeOption('show_sparkline', $event.target.checked)"
            >
          </label>

          <label style="display: flex; align-items: center; justify-content: space-between; font-size: 0.82rem; cursor: pointer;">
            <span>{{ t('modBilling') }}</span>
            <input
              type="checkbox"
              :checked="themeState.show_billing"
              @change="updateThemeOption('show_billing', $event.target.checked)"
            >
          </label>

          <label style="display: flex; align-items: center; justify-content: space-between; font-size: 0.82rem; cursor: pointer;">
            <span>{{ t('modTraffic') }}</span>
            <input
              type="checkbox"
              :checked="themeState.show_traffic"
              @change="updateThemeOption('show_traffic', $event.target.checked)"
            >
          </label>
        </fieldset>

        <!-- Save Status Feedback -->
        <p v-if="saveFeedback === 'saved'" style="font-size: 0.8rem; color: var(--status-ok); font-weight: 550;" role="status">
          ✓ {{ t('savedSuccess') }}
        </p>
        <div v-else-if="saveFeedback === 'need-auth'" style="font-size: 0.79rem; color: var(--status-warn); display: flex; align-items: center; justify-content: space-between; gap: 0.5rem;" role="alert">
          <span>{{ t('saveNeedAuth') }}</span>
          <a :href="adminHref" class="btn" style="min-block-size: 1.75rem; font-size: 0.74rem;">{{ t('signIn') }}</a>
        </div>
        <p v-else-if="saveFeedback" style="font-size: 0.8rem; color: var(--status-danger);" role="alert">
          {{ saveFeedback }}
        </p>
      </div>

      <div class="dialog-footer">
        <button type="button" class="btn btn--ghost" style="margin-inline-end: auto;" @click="resetThemeToDefaults">
          {{ t('resetDefaults') }}
        </button>
        <button type="button" class="btn" @click="requestClose">{{ t('close') }}</button>
        <button type="button" class="btn btn--primary" :disabled="savingTheme" @click="handleSaveCloud">
          {{ savingTheme ? t('saving') : t('saveCloud') }}
        </button>
      </div>
    </div>
  </dialog>
</template>
