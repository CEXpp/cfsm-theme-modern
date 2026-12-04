<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from '../composables/useI18n.js'
import { useTelemetryStore } from '../composables/useTelemetryStore.js'
import { closeDialogAnimated, wireDialogLightDismiss } from '../utils/dialog.js'

const { t } = useI18n()
const { wsTimeoutPromptOpen, confirmContinueWsAfterTimeout, declineContinueWsAfterTimeout } = useTelemetryStore()

const dialogRef = ref(null)
let cleanupWire = null

onMounted(() => {
  if (dialogRef.value) {
    cleanupWire = wireDialogLightDismiss(dialogRef.value)
    if (wsTimeoutPromptOpen.value && !dialogRef.value.open) {
      dialogRef.value.showModal()
    }
  }
})

onBeforeUnmount(() => {
  cleanupWire?.()
})

watch(wsTimeoutPromptOpen, async (open) => {
  const el = dialogRef.value
  if (!el) return
  if (open && !el.open) {
    el.showModal()
  } else if (!open && el.open) {
    await closeDialogAnimated(el)
  }
})

async function handleContinue() {
  if (dialogRef.value?.open) {
    await closeDialogAnimated(dialogRef.value, 'continue')
  }
  confirmContinueWsAfterTimeout()
}

async function handleStayStatic() {
  if (dialogRef.value?.open) {
    await closeDialogAnimated(dialogRef.value, 'pause')
  }
  declineContinueWsAfterTimeout()
}
</script>

<template>
  <dialog
    ref="dialogRef"
    class="modern-dialog"
    closedby="none"
    aria-labelledby="ws-timeout-title"
  >
    <div class="dialog-shell">
      <div class="dialog-header">
        <h1 id="ws-timeout-title" style="font-size: 1.02rem; font-weight: 650;">
          {{ t('wsTimeoutTitle') }}
        </h1>
      </div>
      <div class="dialog-body">
        <p style="font-size: 0.86rem; color: var(--text-secondary); line-height: 1.6;">
          {{ t('wsTimeoutDesc') }}
        </p>
      </div>
      <div class="dialog-footer">
        <button type="button" class="btn" @click="handleStayStatic">
          {{ t('wsStayStatic') }}
        </button>
        <button type="button" class="btn btn--primary" autofocus @click="handleContinue">
          {{ t('wsContinue') }}
        </button>
      </div>
    </div>
  </dialog>
</template>
