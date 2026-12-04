let supportsDisplayTransition

function canTransitionDisplay() {
  if (supportsDisplayTransition !== undefined) return supportsDisplayTransition
  if (typeof window === 'undefined' || !window.CSS?.supports?.('transition-behavior', 'allow-discrete') || !document.body) {
    return false
  }
  const probe = document.createElement('div')
  probe.style.cssText = 'transition: display 1s allow-discrete !important; display: block;'
  document.body.appendChild(probe)
  getComputedStyle(probe).display
  probe.style.display = 'none'
  supportsDisplayTransition = getComputedStyle(probe).display === 'block'
  probe.remove()
  return supportsDisplayTransition
}

export function supportsTopLayerExit() {
  if (typeof window === 'undefined') return false
  return Boolean(window.CSS?.supports?.('overlay', 'auto') && canTransitionDisplay())
}

/**
 * Animates closing a native <dialog> smoothly across browsers, including Firefox/Safari
 * where discrete display/overlay exit transitions need data-closing fallback.
 */
export async function closeDialogAnimated(dialog, returnValue = '') {
  if (!dialog || !dialog.open) return
  if (!supportsTopLayerExit()) {
    dialog.setAttribute('data-closing', '')
    const animations = typeof dialog.getAnimations === 'function' ? dialog.getAnimations({ subtree: true }) : []
    if (animations.length > 0) {
      await Promise.race([
        Promise.allSettled(animations.map((a) => a.finished)),
        new Promise((r) => setTimeout(r, 400))
      ])
    }
    if (!dialog.hasAttribute('data-closing')) return
    dialog.removeAttribute('data-closing')
  }
  dialog.close(returnValue)
}

/**
 * Installs Modern Web Guidance light-dismiss fallback for browsers without native
 * HTMLDialogElement.prototype.closedBy support (e.g. Safari), checking both press
 * and release outside the dialog bounding box so text-drag selection never closes it.
 */
export function wireDialogLightDismiss(dialog, onCloseRequest) {
  if (!dialog || typeof HTMLDialogElement === 'undefined') return () => {}

  const cleanups = []

  // Route Esc / native cancel through animated close when allowed
  const onCancel = (ev) => {
    if (dialog.getAttribute('closedby') === 'none') {
      ev.preventDefault()
      return
    }
    if (!supportsTopLayerExit()) {
      ev.preventDefault()
      if (onCloseRequest) onCloseRequest()
      else closeDialogAnimated(dialog)
    }
  }
  dialog.addEventListener('cancel', onCancel)
  cleanups.push(() => dialog.removeEventListener('cancel', onCancel))

  if (!('closedBy' in HTMLDialogElement.prototype) && dialog.getAttribute('closedby') === 'any') {
    const isOutside = (e) => {
      const r = dialog.getBoundingClientRect()
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom
    }
    let pressedOutside = false
    const onPointerDown = (e) => {
      if (e.target !== dialog) {
        pressedOutside = false
        return
      }
      pressedOutside = isOutside(e)
    }
    const onPointerUp = (e) => {
      if (pressedOutside && e.target === dialog && isOutside(e)) {
        if (onCloseRequest) onCloseRequest()
        else closeDialogAnimated(dialog)
      }
      pressedOutside = false
    }
    dialog.addEventListener('pointerdown', onPointerDown)
    dialog.addEventListener('pointerup', onPointerUp)
    cleanups.push(() => {
      dialog.removeEventListener('pointerdown', onPointerDown)
      dialog.removeEventListener('pointerup', onPointerUp)
    })
  }

  return () => {
    for (const fn of cleanups) fn()
  }
}
