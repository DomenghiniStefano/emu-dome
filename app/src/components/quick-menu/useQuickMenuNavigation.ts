// Moving between the quick menu's levels with the focus where the hand expects it: a page opens
// on its marked control (else its back arrow); B / Esc go back one level and focus the control
// the page was opened from (by its `FocusMark.Opener`, else the chosen slot); from the first
// level they resume the game. Every page, the touch editor included, goes back to the level that
// opened it.
import { nextTick, ref, type Ref } from 'vue'
import type { Travel } from '@/lib/motion'
import { FocusMark, QuickMenuView } from './view'

// Not a radio group itself: it takes a tab stop for its radios, and focusing it would scroll the
// whole group to the top, its page's first lines out of sight.
const CONTROL = 'button, input, select, [tabindex]:not([role="radiogroup"])'

export interface NavigationHooks {
  /** B / Esc on the first level. */
  resume: () => void
  /** Back on the first level from a page. */
  home: () => void
}

type Opener = { id: string | null; el: HTMLElement | null }

export function useQuickMenuNavigation(root: Ref<HTMLElement | null>, hooks: NavigationHooks) {
  const view = ref<QuickMenuView>(QuickMenuView.Home)
  /** Where the page shown came from (lib/motion.ts): forward on opening, back on the way back;
   * in place when the menu opens. */
  const direction = ref<Travel>(0)
  /**
   * The way back, one entry per page opened: the level it was opened from and the control that
   * opened it, focused again on the way back by its `FocusMark.Opener` identity, since the level
   * is unmounted while the page shows (the element is kept only for a control without the mark
   * that is still there).
   */
  const trail: { from: QuickMenuView; opener: Opener | null }[] = []

  function openerOf(e: Event | string | null): Opener | null {
    if (typeof e === 'string') return { id: e, el: null }
    const el = e?.currentTarget instanceof HTMLElement ? e.currentTarget : null
    if (!el) return null
    const marked = el.closest<HTMLElement>(`[${FocusMark.Opener}]`)
    return { id: marked?.getAttribute(FocusMark.Opener) ?? null, el }
  }

  const find = (selector: string) => root.value?.querySelector<HTMLElement>(selector) ?? null

  /** The opener back on the remounted level, else the chosen slot (the first level) or the
   * level's first control. */
  function focusOpener(level: QuickMenuView, opener: Opener | null) {
    const target = opener?.id
      ? find(`[${FocusMark.Opener}="${CSS.escape(opener.id)}"]`)
      : opener?.el?.isConnected
        ? opener.el
        : null
    if (target) target.focus()
    else if (level === QuickMenuView.Home) void focusChosenSlot()
    else focusPage()
  }

  /** The page's marked control (or the first one inside a marked group), else its back arrow. */
  function focusPage() {
    const mark = find(`[${FocusMark.SubInitial}]:not(:disabled)`)
    // A marked group of choices: the chosen one, else its first.
    const first = mark?.matches(CONTROL)
      ? mark
      : (mark?.querySelector<HTMLElement>('[role="radio"][aria-checked="true"]:not(:disabled)') ??
        mark?.querySelector<HTMLElement>(`:is(${CONTROL}):not(:disabled)`))
    const target = first ?? find(`[${FocusMark.Back}]`) ?? find(`[${FocusMark.Resume}]`)
    // The browser centres a focus it has to scroll to, taking the page's first lines out of sight
    // on a short window: only as far as the control needs.
    target?.focus({ preventScroll: true })
    target?.scrollIntoView?.({ block: 'nearest' })
  }

  /** Opens a page; `e` is the press that opened it, or the opener's `FocusMark.Opener` id when the
   * press is not at hand (null: no control to come back to). */
  function open(next: QuickMenuView, e: Event | string | null) {
    trail.push({ from: view.value, opener: openerOf(e) })
    direction.value = 1
    view.value = next
    void nextTick(focusPage)
  }

  function back() {
    if (view.value === QuickMenuView.Home) return hooks.resume()
    const step = trail.pop() ?? { from: QuickMenuView.Home, opener: null }
    direction.value = -1
    view.value = step.from
    if (step.from === QuickMenuView.Home) hooks.home()
    void nextTick(() => focusOpener(step.from, step.opener))
  }

  /** Opening the menu focuses «Riprendi» (else the chosen slot). */
  async function focusChosenSlot() {
    await nextTick()
    const target = find(`[${FocusMark.Resume}]`) ?? find(`[${FocusMark.ChosenSlot}]`)
    target?.focus({ preventScroll: true })
  }

  return { view, direction, open, back, focusChosenSlot, focusPage }
}
