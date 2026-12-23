// When a tooltip shows (Kit «Tooltip»): the name of an icon alone, after TOOLTIP_DELAY_MS, for the
// mouse resting over it and for the keyboard and the controller resting on it (the focus ring is
// showing, `data-nav` on <html>, or the browser says `:focus-visible`); it hides at once. Only on
// the desktop: on the phone and in TV the name is elsewhere (its `aria-label`, the button bar). A
// press hides it and the focus that follows a press does not bring it back; a touch never shows it.
// Esc hides it first, in the capture phase, so the dialog or the screen behind still gets that Esc.
import { onBeforeUnmount, onMounted, ref, shallowRef, watch, type Ref } from 'vue'

/** How long the mouse rests on the element before its tooltip shows, in ms. */
export const TOOLTIP_DELAY_MS = 500

/** Whether `el` is laid out for the desktop: neither the phone's density nor TV mode around it. */
export const tooltipDensity = (el: Element): boolean =>
  el.closest('[data-density="touch"], [data-layout="tv"]') === null

/** Whether `target` is laid out for the desktop ({@link tooltipDensity}), kept current when the phone's
 * density or TV mode comes or goes on <html>: an element whose only job is its Tooltip is a focus
 * stop there and nowhere else. */
export function useTooltipDensity(target: Readonly<Ref<HTMLElement | null | undefined>>) {
  const desk = ref(true)
  const read = () => {
    if (target.value) desk.value = tooltipDensity(target.value)
  }
  let watcher: MutationObserver | undefined
  onMounted(() => {
    read()
    watcher = new MutationObserver(read)
    watcher.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-density', 'data-layout'],
    })
  })
  watch(target, read)
  onBeforeUnmount(() => watcher?.disconnect())
  return desk
}

/** Whether a focus that landed on `el` came from the controller or the keyboard. */
export function focusShowsTooltip(el: Element): boolean {
  if ('nav' in document.documentElement.dataset) return true
  try {
    return el.matches(':focus-visible')
  } catch {
    // A DOM without the selector (the unit tests' jsdom): only the focus ring says it.
    return false
  }
}

/** The open state of one element's tooltip and the listeners that drive it. */
export function useTooltip() {
  const open = ref(false)
  const anchor = shallowRef<HTMLElement | null>(null)
  let timer: ReturnType<typeof setTimeout> | undefined
  let pressed = false

  function clear() {
    if (timer === undefined) return
    clearTimeout(timer)
    timer = undefined
  }
  function show(el: HTMLElement) {
    clear()
    if (!tooltipDensity(el)) return
    anchor.value = el
    open.value = true
  }
  function hide() {
    clear()
    open.value = false
  }
  function onKey(e: KeyboardEvent) {
    if (e.key === 'Escape') hide()
  }
  watch(open, isOpen => {
    if (isOpen) window.addEventListener('keydown', onKey, { capture: true })
    else window.removeEventListener('keydown', onKey, { capture: true })
  })
  onBeforeUnmount(() => {
    hide()
    window.removeEventListener('keydown', onKey, { capture: true })
  })

  function later(el: HTMLElement) {
    clear()
    timer = setTimeout(() => show(el), TOOLTIP_DELAY_MS)
  }

  const on = {
    pointerenter(e: PointerEvent) {
      if (e.pointerType === 'touch' || !(e.currentTarget instanceof HTMLElement)) return
      later(e.currentTarget)
    },
    pointerleave: hide,
    pointerdown() {
      hide()
      pressed = true
      window.addEventListener('pointerup', () => setTimeout(() => (pressed = false), 1), {
        once: true,
      })
    },
    focus(e: FocusEvent) {
      if (pressed || !(e.currentTarget instanceof HTMLElement)) return
      if (focusShowsTooltip(e.currentTarget)) later(e.currentTarget)
    },
    blur: hide,
    click: hide,
  }

  return { open, anchor, on, hide }
}
