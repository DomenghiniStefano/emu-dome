// Where the focus goes when a setting's row changes under it (SettingRow, and a screen's own
// setting row drawn on another primitive: the game folders' summary, #471).
import { nextTick, onBeforeUnmount } from 'vue'

const CONTROLS = 'button, [href], input, select, textarea, [tabindex="0"]'

/** Where the focus goes in `el`: its chosen choice, else its first control. */
export function focusTarget(el: Element | null): HTMLElement | null {
  return (
    el?.querySelector<HTMLElement>('[aria-checked="true"], input:checked') ??
    el?.querySelector<HTMLElement>(CONTROLS) ??
    null
  )
}

/** The focus went nowhere (the way back gone with it) or is still in `row`. */
export function focusNowhereOrIn(row: Element | null | undefined): boolean {
  const a = document.activeElement
  return !a || a === document.body || !!row?.contains(a)
}

/**
 * A row that goes while it holds the focus («Solo le modificate»: reset, or its last folder
 * removed) hands it to the next row's control (the previous one's at the end), else to the page's
 * nearest control still there: the first after it, or the last before it. `row`: the row's
 * element, read when it unmounts.
 */
export function useFocusKeptOnUnmount(row: () => HTMLElement | null | undefined) {
  onBeforeUnmount(() => {
    const gone = row()
    if (!gone?.contains(document.activeElement)) return
    const near = gone.nextElementSibling ?? gone.previousElementSibling
    const page = [
      ...(gone.closest('[data-slot="ed-page"]')?.querySelectorAll<HTMLElement>(CONTROLS) ?? []),
    ].filter(el => !gone.contains(el))
    const isAfter = (el: HTMLElement) =>
      !!(gone.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING)
    const others = [...page.filter(isAfter), ...page.filter(el => !isAfter(el)).reverse()]
    // The row leaves the DOM after this hook: the others are asked once it has.
    void nextTick(() => {
      if (!focusNowhereOrIn(gone)) return
      for (const el of [focusTarget(near), ...others]) {
        if (!el?.isConnected || el.matches(':disabled')) continue
        el.focus()
        if (document.activeElement === el) return
      }
    })
  })
}
