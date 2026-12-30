// X01, a row the search opened: how it is found (also when drawn after its own reads), ringed into
// view and focused. DOM helpers only; useLitRow decides which row and when.
import type { SettingKey } from '@/emu'

/** A setting's row: its own, or a row that draws it with another (the speed range,
 * `data-setting-keys`). */
export const rowOf = (key: SettingKey) =>
  `[data-setting-key="${key}"], [data-setting-keys~="${key}"]`

/** Waits for elements drawn later inside `box()`, one wait at a time. */
export function rowWaiter(box: () => HTMLElement | null) {
  /** Gives up the wait under way. */
  let giveUp: (() => void) | null = null
  const stop = () => giveUp?.()
  /** The element once it is drawn («Controller e tastiera»'s rows and «Cosa sincronizzare»'s come
   * after their own reads); null when stopped first (another page is picked). */
  function whenDrawn(selector: string): Promise<HTMLElement | null> {
    stop()
    return new Promise(resolve => {
      const host = box()
      if (!host) return resolve(null)
      const done = (el: HTMLElement | null) => {
        seen.disconnect()
        giveUp = null
        resolve(el)
      }
      const seen = new MutationObserver(() => {
        const el = host.querySelector<HTMLElement>(selector)
        if (el) done(el)
      })
      giveUp = () => done(null)
      seen.observe(host, { subtree: true, childList: true, attributeFilter: ['data-setting-key'] })
      const now = host.querySelector<HTMLElement>(selector)
      if (now) done(now)
    })
  }
  return { whenDrawn, stop }
}

/** The row scrolled into view and its control focused (the row itself with nothing to press). */
export function focusLitRow(el: HTMLElement) {
  // 48 under the bar (the column's scroll padding, `--d-page-scroll-t`), a11-202 / a11-203.
  el.scrollIntoView({ block: 'start' })
  const control = el.matches('button')
    ? el
    : el.querySelector<HTMLElement>('button, input, [tabindex]:not([tabindex="-1"])')
  if (control) control.focus({ preventScroll: true })
  else focusOwnRow(el)
}

/** A row with nothing to press («Prossimamente» alone) takes the focus itself, named by its title
 * and described by the rest of its text (the Badge, the description). */
function focusOwnRow(el: HTMLElement) {
  const ids = (sel: string) =>
    [...el.querySelectorAll(sel)]
      .map(n => n.id)
      .filter(Boolean)
      .join(' ')
  el.tabIndex = -1
  el.setAttribute('role', 'group')
  el.setAttribute('aria-labelledby', ids('[data-slot="ed-setting__title"]'))
  el.setAttribute(
    'aria-describedby',
    ids('[data-slot="ed-setting__text"] [id]:not([data-slot="ed-setting__title"])'),
  )
  el.focus({ preventScroll: true })
}
