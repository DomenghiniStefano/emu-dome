// Focus navigation with the controller and the keyboard, for every screen.
//
// A screen registers a scope with `useNavScope(root, { back })`; the steps (`dispatchNav`) come
// from `emu://nav` (the controller, routed in Rust) or from the arrow keys / Enter / Esc.
// Directions move the focus spatially to the nearest focusable element in that direction, by
// bounding rects, so a segmented control moves left/right within itself and up/down out of it
// without any per-screen code. `confirm` clicks the focused element, `back` calls the scope's
// `back`. Esc on the keyboard is the same `back` for a scope that asks for it (`escape`), and for
// a part of a screen that goes back on its own (`useEscapeBack`).
//
// Scopes form a tree that follows the component tree (provide / inject): a scope registered
// inside another one's component is its child. The steps go down the tree to the newest child
// with its root in the page, level by level, so a child wins over its parent whatever their
// mount order (Vue mounts a child before its parent). Two kinds:
// - a scope (`useNavScope`): a screen, a menu, a dialog; the focus moves inside its root;
// - a section (`useNavSection`): a part of a screen with its own `back` / `tab` (the shell's
//   sections); the focus still moves across the whole screen around it.
// A long grid can move the focus by row and column itself (`useNavGrid`): a step inside it asks
// the grid first, and moves spatially only when the grid lets it leave.
// `back`, `tab` and `level` bubble: from the deepest scope up, the first handler that does not
// return `false` takes the step; they stop at the first scope (a section's parent screen gets what its
// section leaves, a screen behind a dialog gets nothing).
//
// The focus ring shows only while moving without the mouse: `data-nav` on <html>
// (styles.css), set by a step or a key, cleared by the pointer. The focused element also
// carries `data-nav-focus`, because `:focus` does not match while the window is in the
// background, and the controller keeps working then (SDL reads pads in the background).
import { inject, onBeforeUnmount, onMounted, provide, type InjectionKey, type Ref } from 'vue'
import type { NavAction } from './emu'

/** A step's handler: `false` = not handled here, the step goes on to the parent. */
type Handler<A extends unknown[]> = (...args: A) => boolean | void

interface Scope {
  root: Ref<HTMLElement | null>
  back?: Handler<[]>
  /** L1 / R1 (`prev` / `next`): the screen's own tabs (TV: the shell's sections). */
  tab?: Handler<[dir: -1 | 1]>
  /** L2 / R2 (`prevLevel` / `nextLevel`): the previous / next level of a scope bar (Settings). */
  level?: Handler<[dir: -1 | 1]>
  /**
   * Every step, before nav.ts acts on it, for a screen that works by steps of its own (the C09
   * screens editor: the d-pad moves a screen, Select folds its panel, the right stick resizes).
   * Asked only when its scope is the one the focus moves in; `false`: nav.ts goes on as usual.
   * A section's (Settings in TV: ◀ ▶ change the focused row's value) is asked first, while the
   * focus is inside its root and no scope above it (a dialog) takes the steps.
   */
  own?: Handler<[action: NavAction]>
  /** Y (`search`, X01): the shell opens its search. Bubbles like `back`, so a dialog stops it. */
  search?: Handler<[]>
  /** A scope keeps the focus inside its root; a section (false) only adds handlers. */
  contain: boolean
  /** The scopes registered inside this one, oldest first. */
  children: Scope[]
}

/** The scopes with no scope above them, oldest first. */
const topScopes: Scope[] = []
const PARENT: InjectionKey<Scope> = Symbol('navScope')

/** The last scope of `list` that passes `test`. */
function lastOf(list: Scope[], test: (s: Scope) => unknown): Scope | undefined {
  for (let i = list.length - 1; i >= 0; i--) {
    const s = list[i]
    if (s && test(s)) return s
  }
  return undefined
}

/** The scopes that receive the steps, top down: the newest shown child at each level, or, when that
 * one is a section, the sibling holding the focus (a row of quick settings, a date field beside
 * them). A sibling holds it when its root or a descendant scope's root does: a dialog, popover or
 * Select is portaled out of the section that opened it but registered as its child. */
function activePath(): Scope[] {
  const path: Scope[] = []
  const active = document.activeElement
  const holds = (s: Scope): boolean =>
    !!active && (!!s.root.value?.contains(active) || s.children.some(holds))
  let level = topScopes
  for (;;) {
    const newest = lastOf(level, s => s.root.value)
    if (!newest) return path
    // The newest `contain` scope (a dialog just opened) wins even before the focus is in it.
    const focused = newest.contain ? undefined : lastOf(level, s => !!s.root.value && holds(s))
    const next = focused ?? newest
    path.push(next)
    level = next.children
  }
}

/** Where the focus moves: the deepest scope of the path (not a section). */
function movementScope(path: Scope[]): Scope | undefined {
  return lastOf(path, s => s.contain) ?? path.at(-1)
}

/** Runs `call` from the deepest scope up, until one handles it or a scope (not a section) ends it. */
function bubble(path: Scope[], call: (s: Scope) => boolean | void) {
  for (let i = path.length - 1; i >= 0; i--) {
    const s = path[i]
    if (!s) return
    if (call(s) !== false) return
    if (s.contain) return
  }
}

const FOCUSABLE = 'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'

/** Mark the element a scope focuses first with this attribute (`data-nav-initial`). */
const INITIAL = '[data-nav-initial]'

let watching = false

/** Shows the focus ring: the user is moving with the controller or the keyboard. */
export function showFocusRing() {
  document.documentElement.dataset.nav = ''
  if (watching) return
  watching = true
  window.addEventListener('pointerdown', () => delete document.documentElement.dataset.nav, {
    capture: true,
  })
  let marked: HTMLElement | null = null
  const mark = (el: EventTarget | null) => {
    if (marked) delete marked.dataset.navFocus
    marked = el instanceof HTMLElement ? el : null
    if (marked) marked.dataset.navFocus = ''
  }
  // Only a focus moving to nothing (`relatedTarget` null) clears the mark: a window going to
  // the background blurs the element too, and the mark must survive that.
  document.addEventListener('focusin', e => mark(e.target))
  document.addEventListener('focusout', e => {
    if (!e.relatedTarget && document.activeElement !== e.target) mark(null)
  })
  if (document.activeElement !== document.body) mark(document.activeElement)
}

/**
 * The elements a step can land on inside `within`: focusable, not disabled (`disabled` or
 * `aria-disabled="true"`), not inside an `inert` subtree, laid out. `visibility: hidden` is
 * checked by `shown`, only on the element about to be chosen (it needs the computed style).
 */
function candidates(within: HTMLElement): HTMLElement[] {
  return [...within.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
    el =>
      !el.matches(':disabled, [aria-disabled="true"]') &&
      !el.closest('[inert]') &&
      el.getClientRects().length > 0,
  )
}

const shown = (el: HTMLElement) => getComputedStyle(el).visibility !== 'hidden'

/**
 * Where a step measures `el` from and to: its own box, or the box of its child marked
 * `data-nav-box` for an element that lies over others it must reach (a settings row's link over
 * the whole row, `ed-setting__go`, measured at its ›): a candidate inside the box it steps from
 * is never in any direction (`score`), so the link and the control raised above it would not reach
 * each other.
 */
function navRect(el: HTMLElement): DOMRect {
  return (el.querySelector(':scope > [data-nav-box]') ?? el).getBoundingClientRect()
}

function focusables(root: HTMLElement): HTMLElement[] {
  return candidates(root).filter(shown)
}

const SCROLLS = /(auto|scroll)/

/**
 * The nearest ancestor of `el` inside `root` that scrolls (overflow auto / scroll, and content
 * larger than its box), or null. A step looks there first: on a long list or grid only its own
 * elements are measured, the rest of the screen only when nothing is there in that direction.
 */
function scrollBox(el: HTMLElement, root: HTMLElement): HTMLElement | null {
  for (let p = el.parentElement; p && p !== root && root.contains(p); p = p.parentElement) {
    const big = p.scrollHeight > p.clientHeight || p.scrollWidth > p.clientWidth
    if (!big) continue
    const style = getComputedStyle(p)
    if (SCROLLS.test(style.overflowY) || SCROLLS.test(style.overflowX)) return p
  }
  return null
}

function focus(el: HTMLElement | null | undefined) {
  if (!el) return
  el.focus({ preventScroll: true })
  el.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  fitTall(el)
  uncover(el)
  uncoverFoot(el)
}

/**
 * Ridisegno 25f: an element taller than the room its box's scroll padding leaves (a choice card
 * on the phone on its side) but no taller than the box: `scrollIntoView` puts its top under the
 * padding and cuts its end. Brought up to the box's end, its top still in the box.
 */
function fitTall(el: HTMLElement) {
  const box = scrollBox(el, document.body)
  if (!box) return
  const b = box.getBoundingClientRect()
  const r = el.getBoundingClientRect()
  if (r.height > b.height) return
  const by = Math.min(r.bottom - b.bottom, r.top - b.top)
  if (by < 1) return
  // The box's own pixels (the interface's zoom).
  box.scrollTop += by * (box.clientHeight / b.height)
}

/**
 * The bar the line of `el` can scroll under (`data-nav-sticky`: the scope bar), or null: in the
 * same column, before `el`, and sticky in the layout drawn now (TV; elsewhere it scrolls away).
 */
function stickyBar(el: HTMLElement): HTMLElement | null {
  const bars = [...document.querySelectorAll<HTMLElement>('[data-nav-sticky]')]
  return (
    bars.find(
      bar =>
        !!bar.parentElement?.contains(el) &&
        follows(bar, el) &&
        getComputedStyle(bar).position === 'sticky',
    ) ?? null
  )
}

/** Whether `el` comes after `bar` in the page, outside it. */
const follows = (bar: HTMLElement, el: HTMLElement) =>
  !bar.contains(el) && !!(bar.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING)

/**
 * Ridisegno 25f: the foot the line of `el` can scroll under (`data-nav-sticky-foot`: the quick
 * menu's foot, sticky at the bottom), or null: in the same column, after `el`, sticky now.
 */
function stickyFoot(el: HTMLElement): HTMLElement | null {
  const feet = [...document.querySelectorAll<HTMLElement>('[data-nav-sticky-foot]')]
  return (
    feet.find(
      foot =>
        !!foot.parentElement?.contains(el) &&
        follows(el, foot) &&
        getComputedStyle(foot).position === 'sticky',
    ) ?? null
  )
}

/** Scrolls the line of `el` up from under its sticky foot (the mirror of `uncover`). */
function uncoverFoot(el: HTMLElement) {
  const foot = stickyFoot(el)
  const box = foot && scrollBox(foot, document.body)
  if (!foot || !box) return
  const over = foot.getBoundingClientRect()
  const row = el.closest<HTMLElement>(NAV_ROW)
  const room = over.top - box.getBoundingClientRect().top
  const line = row && row.getBoundingClientRect().height <= room ? row : el
  const under = line.getBoundingClientRect().bottom - over.top
  if (under < 1) return
  box.scrollTop += under * (foot.offsetHeight / over.height)
}

/** Scrolls the line of `el` out from under its sticky bar: `scrollIntoView` counts it as shown. */
function uncover(el: HTMLElement) {
  const bar = stickyBar(el)
  const box = bar && scrollBox(bar, document.body)
  if (!bar || !box) return
  const over = bar.getBoundingClientRect()
  // The whole line when it fits under the bar; a taller one (choice cards on several lines) only
  // up to `el`, or bringing out its top would push `el` out at the bottom.
  const row = el.closest<HTMLElement>(NAV_ROW)
  const room = box.getBoundingClientRect().bottom - over.bottom
  const line = row && row.getBoundingClientRect().height <= room ? row : el
  const under = over.bottom - line.getBoundingClientRect().top
  if (under < 1) return
  const was = box.scrollTop
  // The rectangles are on screen, `scrollTop` in the box's own pixels: apart by the page's zoom.
  box.scrollTop -= under * (bar.offsetHeight / over.height)
  // Again while it moves: a bar pushed out at the page's end comes back down on the row.
  if (box.scrollTop < was) uncover(el)
}

/**
 * Whether the user has not moved the focus yet: it is nowhere, or still on the shell rail's
 * current item (`aria-current="page"`), where the shell's autofocus puts it while a section is
 * still loading.
 */
function focusUnmoved(): boolean {
  const active = document.activeElement
  if (!active || active === document.body) return true
  return active instanceof HTMLElement && active.getAttribute('aria-current') === 'page'
}

/**
 * Focuses `root`'s first element: the one marked `data-nav-initial`, else its first focusable.
 * `unlessMoved`: only while the user has not moved the focus yet (a section whose content
 * arrives after the shell's autofocus).
 */
export function focusInitial(root: HTMLElement, { unlessMoved = false } = {}) {
  if (unlessMoved && !focusUnmoved()) return
  // The first marked element laid out: a component may draw one control in two places, CSS
  // showing one per density (DetailsHero's actions). Never one inside `inert`: the page a shell
  // transition is taking away, still in the DOM beside the one arriving.
  const all = [...root.querySelectorAll<HTMLElement>(INITIAL)].filter(el => !el.closest('[inert]'))
  const marked = all.find(el => el.getClientRects().length > 0) ?? all[0]
  // `data-nav-still`: the page opens at its top, not scrolled to the element (E05 on the phone on
  // its side, where the drawing would be cut).
  if (marked?.hasAttribute('data-nav-still')) return marked.focus({ preventScroll: true })
  focus(marked && !marked.matches(':disabled') ? marked : focusables(root)[0])
}

/** The focused element, when it is inside `root`. */
function current(root: HTMLElement): HTMLElement | null {
  const active = document.activeElement
  return active instanceof HTMLElement && root.contains(active) && active !== root ? active : null
}

export type Direction = 'up' | 'down' | 'left' | 'right'

/** Gap between two ranges on one axis, 0 when they overlap. */
const gap = (a0: number, a1: number, b0: number, b1: number) => Math.max(0, b0 - a1, a0 - b1)

/**
 * How far `to` is from `from` going in `dir`, or null when it is not in that direction.
 * Distance along the direction, plus twice the sideways gap (an element in line wins over
 * a nearer one off to the side), plus a little of the sideways offset to break ties.
 */
function score(from: DOMRect, to: DOMRect, dir: Direction): number | null {
  const slack = 2
  const horizontal = dir === 'left' || dir === 'right'
  const along =
    dir === 'right'
      ? to.left - from.right
      : dir === 'left'
        ? from.left - to.right
        : dir === 'down'
          ? to.top - from.bottom
          : from.top - to.bottom
  if (along < -slack) return null
  const side = horizontal
    ? gap(from.top, from.bottom, to.top, to.bottom)
    : gap(from.left, from.right, to.left, to.right)
  const offset = horizontal
    ? Math.abs(to.top + to.height / 2 - (from.top + from.height / 2))
    : Math.abs(to.left + to.width / 2 - (from.left + from.width / 2))
  return Math.max(0, along) + side * 2 + offset * 0.01
}

type Scored = { el: HTMLElement; to: DOMRect; s: number }

/** A line ◀ ▶ stay in while it has something that way, and that ↑ ↓ reach before the next one in
 * line (marked by attribute, never by component): a setting's row, the scope bar's lines. */
const NAV_ROW = '[data-nav-row]'

/** The nearest element of `within` in `dir` from `from` (only those after `bar`, given one), or null. */
function nearest(
  from: HTMLElement,
  rect: DOMRect,
  dir: Direction,
  within: HTMLElement,
  bar: HTMLElement | null = null,
  foot: HTMLElement | null = null,
  skip: Element | null = null,
) {
  const scored: Scored[] = []
  for (const el of candidates(within)) {
    if (el === from || (bar && !follows(bar, el)) || (foot && !follows(el, foot))) continue
    if (skip?.contains(el)) continue
    const to = navRect(el)
    const s = score(rect, to, dir)
    if (s !== null) scored.push({ el, to, s })
  }
  scored.sort((a, b) => a.s - b.s)
  const live = scored.filter(c => shown(c.el))
  if (dir === 'up' || dir === 'down') {
    const line = nearerLine(from, rect, live, dir)
    if (line) return line
  }
  return live[0]?.el ?? null
}

/**
 * ↑ / ↓: the best element in line (no sideways gap) loses to one lying entirely before it along
 * the direction, the nearest of those (Android FocusFinder's `beamBeats`). A settings row keeps
 * its control on the right and its text on the left: ↓ from the left column reaches the next
 * line's control before the next left-aligned element further down. From a row, the same with
 * nothing in line: the best on score may be two rows away and less to the side.
 */
function nearerLine(
  el: HTMLElement,
  from: DOMRect,
  live: Scored[],
  dir: 'up' | 'down',
): HTMLElement | null {
  const inLine =
    live.find(c => gap(from.left, from.right, c.to.left, c.to.right) === 0) ??
    (el.closest(NAV_ROW) ? live[0] : undefined)
  if (!inLine) return null
  const along = (c: Scored) => (dir === 'down' ? c.to.top - from.bottom : from.top - c.to.bottom)
  const side = (c: Scored) => gap(from.left, from.right, c.to.left, c.to.right)
  // Past `from` (not beside it, which the score's slack lets in), before the one in line, and in a
  // line marked `data-nav-row`: elsewhere (two columns of cards side by side) ↓ would zigzag
  // between the columns (kit-nav «ds radio», the Kit's choice cards beside another section's).
  const before = live.filter(
    c =>
      along(c) >= 0 &&
      (dir === 'down' ? c.to.bottom <= inLine.to.top : c.to.top >= inLine.to.bottom) &&
      c.el.closest(NAV_ROW) !== null,
  )
  before.sort((a, b) => along(a) - along(b) || side(a) - side(b))
  return before[0]?.el ?? null
}

/**
 * Entering a radio group from outside lands on its chosen radio, as Tab does: Reka chooses the
 * radio a keyboard arrow focuses, so landing on the nearest one would change the choice. A row of
 * tabs the same way, on its selected tab (#461).
 */
const CHOSEN: Record<string, [group: string, chosen: string]> = {
  radio: ['[role="radiogroup"]', '[role="radio"][aria-checked="true"]'],
  tab: ['[role="tablist"]', '[role="tab"][aria-selected="true"]'],
}
function entering(to: HTMLElement | null, from: HTMLElement): HTMLElement | null {
  const rule = CHOSEN[to?.getAttribute('role') ?? '']
  if (!to || !rule) return to
  const group = to.closest(rule[0])
  if (!group || group.contains(from)) return to
  const chosen = group.querySelector<HTMLElement>(rule[1])
  return chosen && !chosen.matches(':disabled, [data-disabled], [aria-disabled="true"]')
    ? chosen
    : to
}

function move(root: HTMLElement, dir: Direction) {
  const from = current(root)
  if (!from) return focusInitial(root)
  if (gridStep(from, dir)) return
  const rect = navRect(from)
  // ◀ ▶ look in the element's own line first (`data-nav-row`: a setting's row, whose «Ripristina»
  // sits under its name and its control at the top right), then in its scroll box, then anywhere.
  const line = dir === 'left' || dir === 'right' ? from.closest<HTMLElement>(NAV_ROW) : null
  const box = scrollBox(from, root)
  // ↑ under a sticky bar: the rows scrolled beneath it come before the bar itself.
  const bar = dir === 'up' && box ? stickyBar(from) : null
  // ↓ over a sticky foot: the rows scrolled beneath it come before the foot itself (Ridisegno 25f).
  // Its box may be the scope's root itself (the quick menu's panel), which `box` never is.
  const foot = dir === 'down' ? stickyFoot(from) : null
  const to =
    (line && root.contains(line) && nearest(from, rect, dir, line)) ||
    (bar?.parentElement && nearest(from, rect, dir, bar.parentElement, bar)) ||
    (foot?.parentElement && nearest(from, rect, dir, foot.parentElement, null, foot)) ||
    (box && nearest(from, rect, dir, box)) ||
    nearest(from, rect, dir, root)
  // Into the foot from the rows: what is left beneath it (rows with nothing to focus, a disabled
  // one's reason) is scrolled out, the box's end.
  const footBox = foot && to && foot.contains(to) ? scrollBox(foot, document.body) : null
  if (footBox) footBox.scrollTop = footBox.scrollHeight
  focus(entering(to, from))
  if (dir === 'up') showTop(document.activeElement)
}

/**
 * ↑ onto the first element of its scroll box brings the box to its top, when the element stays in
 * it there: `scrollIntoView` alone leaves what is above it (a page's title) out of view.
 */
function showTop(el: Element | null) {
  if (!(el instanceof HTMLElement)) return
  const box = scrollBox(el, document.body)
  if (!box || box.scrollTop === 0 || candidates(box)[0] !== el) return
  const b = box.getBoundingClientRect()
  // At a CSS zoom the rects are the screen's, the scroll the box's own (as `fitTall`).
  const end = (el.getBoundingClientRect().bottom - b.top) * (box.clientHeight / b.height)
  if (end + box.scrollTop <= box.clientHeight) box.scrollTop = 0
}

// ---- Grids that move by row and column
//
// A long grid (the library's covers, windowed: most tiles are not in the DOM) moves the focus
// itself instead of having every tile measured (`useNavGrid`): a step from an element inside it
// asks the grid first. The grid answers the element to focus, a promise of it (a tile it has to
// render first), or `false`: the step leaves the grid and moves spatially as everywhere else.

/** A grid's own step from `from` (an element inside it, or the grid itself) towards `dir`. */
export type GridStep = (
  from: HTMLElement,
  dir: Direction,
) => HTMLElement | Promise<HTMLElement | null> | false

const GRID = '[data-nav-grid]'
const grids = new WeakMap<Element, GridStep>()

/** Whether the grid around `from` took the step (the focus moves now or once rendered). */
function gridStep(from: HTMLElement, dir: Direction): boolean {
  const grid = from.closest(GRID)
  const step = grid && grids.get(grid)
  if (!grid || !step) return false
  const to = step(from, dir)
  if (to === false) return false
  if (to instanceof HTMLElement) {
    focus(to)
    return true
  }
  // Rendered later: focused only if the focus is still in the grid by then.
  void to.then(el => {
    if (el && grid.contains(document.activeElement)) focus(el)
  })
  return true
}

/** Registers `root` as a grid that moves the focus itself (`GridStep`) while it is mounted. */
export function useNavGrid(root: Ref<HTMLElement | null>, step: GridStep) {
  let el: HTMLElement | null = null
  onMounted(() => {
    el = root.value
    if (!el) return
    el.dataset.navGrid = ''
    grids.set(el, step)
  })
  onBeforeUnmount(() => {
    if (el) grids.delete(el)
  })
}

/**
 * Focuses the element a controller step down from `from` reaches in `within`, else a step up: for
 * a control that goes away leaving nothing to focus in its place (BannerStack's «N altri
 * avvisi»). `within` is the scope root read while that control still had the focus
 * (`activeScopeRoot()`): once it is gone the focus is on the body and the newest scope would answer.
 */
export function focusBelow(from: HTMLElement, within: HTMLElement) {
  const rect = navRect(from)
  focus(entering(nearest(from, rect, 'down', within) ?? nearest(from, rect, 'up', within), from))
}

/**
 * Focuses the nearest element of `within` a step towards `dir` from `from`, as a step would if
 * `within` were all there is; false when `within` has none that way (the step is left to nav.ts).
 * `skip`: a part of `within` left out (Settings' page: ↓ never lands in the SideNav beside it).
 */
export function focusToward(
  from: HTMLElement,
  dir: Direction,
  within: HTMLElement,
  skip: Element | null = null,
): boolean {
  const to = nearest(from, navRect(from), dir, within, null, null, skip)
  if (!to) return false
  focus(entering(to, from))
  return true
}

/** Root the focus moves in now: the deepest scope receiving the steps (not a section). */
export function activeScopeRoot(): HTMLElement | null {
  return movementScope(activePath())?.root.value ?? null
}

/**
 * Whether a section under the scope the focus moves in took `action` (`own`), the deepest first,
 * each only while the focus is inside its root.
 */
function sectionOwns(path: Scope[], scope: Scope, action: NavAction): boolean {
  const active = document.activeElement
  const below = path.slice(path.indexOf(scope) + 1).reverse()
  return below.some(
    s => !!s.own && !!active && !!s.root.value?.contains(active) && s.own(action) !== false,
  )
}

// ---- Held directions
//
// A direction held repeats (`pad.repeat` on the controller, the system's key repeat on the
// keyboard): good along a list or a grid, wrong where one step is a whole menu. Where the focus is
// inside an element marked `data-nav-once` the repeats are dropped, so one press is one step: the
// sections' bar (the Navigation), a TV row whose ◀ ▶ change a value in place (a
// switch, a short choice, the editing level). The mark's value says along which axis: `x` left /
// right, `y` up / down, empty both. A repeat of anything but a direction (confirm, back...) is
// always dropped: the controller never sends one, a held Enter would click again and again.

/** Mark the part where a held direction steps once per press with this attribute. */
const ONCE = '[data-nav-once]'

const AXIS: Partial<Record<NavAction, 'x' | 'y'>> = {
  left: 'x',
  right: 'x',
  up: 'y',
  down: 'y',
  stickLeft: 'x',
  stickRight: 'x',
  stickUp: 'y',
  stickDown: 'y',
}

/** Whether a repeated `action` is dropped where the focus is now. */
function onceHere(action: NavAction): boolean {
  const axis = AXIS[action]
  if (!axis) return true
  const once = document.activeElement?.closest<HTMLElement>(ONCE)
  if (!once) return false
  const along = once.dataset.navOnce ?? ''
  return along === '' || along === axis
}

/**
 * Ridisegno 2 · 03: a held ◀ ▶ that brought a slider to its end stays there: only a new press
 * goes on past it (to what is beside it), so holding a direction to reach the end does not leave.
 */
function repeatAtSliderEnd(action: NavAction): boolean {
  const el = document.activeElement
  const dir: Direction | null = action === 'left' || action === 'right' ? action : null
  return (
    dir !== null &&
    el instanceof HTMLElement &&
    el.getAttribute('role') === 'slider' &&
    el.matches(ROVING_ITEM) &&
    sliderAtEnd(el, dir)
  )
}

// ---- Guide / Home
//
// The controller's Home reaches the interface only while it reads the buttons itself (a button's
// capture, the button test: Rust `Router::listen`), as the way out of it: the newest listener
// takes it, whatever the scopes and the focus.

const homeListeners: (() => void)[] = []

/** Calls `listener` at the controller's Home (`home`) until the answered function is called. */
export function onHomeButton(listener: () => void): () => void {
  homeListeners.push(listener)
  return () => {
    const i = homeListeners.lastIndexOf(listener)
    if (i >= 0) homeListeners.splice(i, 1)
  }
}

/** One step to the scopes that receive the steps (`activePath`). `ring: false` for a step that is
 * not a move without the mouse (Android's own back, #131): the focus ring stays as it was.
 * `repeat`: the step comes again from a direction still held, not from a press (see above). */
export function dispatchNav(action: NavAction, opts: { ring?: boolean; repeat?: boolean } = {}) {
  if (opts.repeat && (onceHere(action) || repeatAtSliderEnd(action))) return
  if (opts.ring !== false) showFocusRing()
  if (action === 'home') return homeListeners.at(-1)?.()
  const path = activePath()
  const scope = movementScope(path)
  const root = scope?.root.value
  if (!root) return
  if (sectionOwns(path, scope, action)) return
  if (scope.own && scope.own(action) !== false) return
  // `select` and the right stick (`stick*`) mean something only to a scope that owns them.
  switch (action) {
    case 'back':
      bubble(path, s => (s.back ? s.back() : false))
      return
    case 'prev':
    case 'next': {
      const dir = action === 'prev' ? -1 : 1
      bubble(path, s => (s.tab ? s.tab(dir) : false))
      return
    }
    case 'prevLevel':
    case 'nextLevel': {
      const dir = action === 'prevLevel' ? -1 : 1
      bubble(path, s => (s.level ? s.level(dir) : false))
      return
    }
    case 'search':
      bubble(path, s => (s.search ? s.search() : false))
      return
    // X: the focused item's other actions, as a right click (a cover opens its game details).
    case 'more':
      current(root)?.dispatchEvent(
        new MouseEvent('contextmenu', { bubbles: true, cancelable: true }),
      )
      return
    // Start: the focused item's «…», or the page its row opens. The element (or one around it)
    // answers `navstart`; X keeps the right click above, which on a setting's row resets it.
    case 'start':
      current(root)?.dispatchEvent(new CustomEvent('navstart', { bubbles: true, cancelable: true }))
      return
    case 'confirm': {
      const el = current(root)
      if (!el) return focusInitial(root)
      if (ownsEnter(el)) sendKey(el, 'Enter')
      else el.click()
      return
    }
    case 'up':
    case 'down':
    case 'left':
    case 'right': {
      const el = current(root)
      if (el && ownsArrow(el, action)) return sendKey(el, ARROW_KEY[action])
      if (stepSlider(el, action)) return
      move(root, action)
    }
  }
}

// ---- Elements that handle keys themselves (the design system's Reka UI primitives)
//
// Some Reka components move the focus or act on a key of their own: a tab list or a segmented
// group moves along itself on the arrows (roving focus), a slider thumb steps on them, an open
// select list moves among its options, and a tab, an option, a select field or a switch acts on
// Enter. If nav.ts moved too, one key would act twice. So, by the attributes Reka renders (never
// by component name; none of them is on the screens written before the design system):
// - along its axis, the key belongs to the element: `keyToNav` lets the keyboard's key through
//   untouched, and a controller step is sent to the element as that same key (`sendKey`), which
//   App.vue's listener then ignores by this same rule;
// - at the ends of a roving group (the primitives turn Reka's looping off) and on the other axis,
//   nav.ts moves spatially as everywhere else; so at a slider's ends (its `aria-valuenow` at
//   `aria-valuemin` / `aria-valuemax`, Ridisegno 2 · 03); an open list has no ends;
// - Enter on a tab, an option, a select field, a switch or a menu item is the element's:
//   `confirm` sends it Enter instead of a click.
// - any other arrow a control already handled (`defaultPrevented`; a slider thumb's and a closed
//   select's up / down are not among them: Slider.vue and Select.vue take them from Reka first and
//   send them here as steps) is not a keyboard step too; the app's listeners are
//   on the window, bubbling, so they read it after the control's. The controller is untouched: its
//   steps never pass through `keyToNav`. Exceptions: `STOPS_UNMOVED`.
// An open DropdownMenu's arrows are nav.ts's: its scope holds the focus and the items are moved
// among spatially (Reka's own arrow handling did not move between our `as-child` items, measured
// headless 2026-11-21), so a menu item owns Enter only.
// A segment of a Reka date field (the DateTimeField primitive, always inside its popover) owns
// every arrow, like an open list: up and down its value, left and right along the field (Reka
// stops at its ends; nothing else is in the popover, and nav.ts would land on the field's hidden
// native input), and Enter (the primitive's «done»).
// docs/specs/2026-11-18-design-system-foundations.md, Decision 6.

/** An item of a Reka roving group or a slider thumb: owns the arrows of its `data-orientation`. */
const ROVING_ITEM = '[data-reka-collection-item][data-orientation]'
/** An open Reka listbox (a Select's options): owns every arrow. */
const OPEN_LIST = '[role="listbox"][data-dismissable-layer]'
/** A segment of a Reka date field (day, month, year, hour…; its literals are not focusable). */
const DATE_SEGMENT = '[role="spinbutton"][data-reka-date-field-segment]'
/** Reka elements that act on Enter themselves (`data-state` is Reka's; a menu item has none). */
const ENTER_OWNER = [
  ...['tab', 'option', 'combobox', 'switch'].map(role => `[role="${role}"][data-state]`),
  `[role="menuitem"]`,
  DATE_SEGMENT,
].join(', ')

/** Where Reka stops an arrow that moves nothing: a roving group's item at its end, an open menu (it
 * does not move between our items). There `ownsArrow` decides, not `defaultPrevented`. */
const STOPS_UNMOVED = `${ROVING_ITEM}:not([role="slider"]), [role="menu"], [role="menu"] *`

const ARROW_KEY: Record<Direction, string> = {
  up: 'ArrowUp',
  down: 'ArrowDown',
  left: 'ArrowLeft',
  right: 'ArrowRight',
}

/** Whether `el` handles the arrow of `dir` itself, so nav.ts must not move the focus. */
export function ownsArrow(el: Element, dir: Direction): boolean {
  if (el.closest(OPEN_LIST)) return true
  if (el.matches(DATE_SEGMENT)) return true
  if (!(el instanceof HTMLElement) || !el.matches(ROVING_ITEM)) return false
  const horizontal = dir === 'left' || dir === 'right'
  if ((el.dataset.orientation === 'horizontal') !== horizontal) return false
  // Ridisegno 2 · 03: a slider owns its arrows except the one past its end (`aria-valuenow` at
  // `aria-valuemin` / `-max`), which nav.ts takes and moves on spatially.
  if (el.getAttribute('role') === 'slider') return !sliderAtEnd(el, dir)
  // A roving group: the item's nearest ancestor with an orientation that is not an item itself.
  const group = el.parentElement?.closest('[data-orientation]:not([data-reka-collection-item])')
  if (!group) return true
  const items = [...group.querySelectorAll<HTMLElement>('[data-reka-collection-item]')].filter(
    item =>
      !item.matches(':disabled, [data-disabled]') &&
      item.closest('[data-orientation]:not([data-reka-collection-item])') === group,
  )
  const at = items.indexOf(el)
  const forward = dir === 'right' || dir === 'down'
  return forward ? at < items.length - 1 : at > 0
}

/** Ridisegno 2 · 03: whether a slider's arrow of `dir` would go past its end (no value: never). */
function sliderAtEnd(el: Element, dir: Direction): boolean {
  const now = Number(el.getAttribute('aria-valuenow') ?? NaN)
  const end = Number(
    el.getAttribute(dir === 'right' || dir === 'down' ? 'aria-valuemax' : 'aria-valuemin') ?? NaN,
  )
  return Number.isFinite(now) && Number.isFinite(end) && now === end
}

/** Whether `el` acts on Enter itself. */
export function ownsEnter(el: Element): boolean {
  return el.matches(ENTER_OWNER)
}

function sendKey(el: HTMLElement, key: string) {
  el.dispatchEvent(
    new KeyboardEvent('keydown', { key, code: key, bubbles: true, cancelable: true }),
  )
}

/** A focused slider takes left / right as its own steps (the focus stays on it). */
function stepSlider(el: HTMLElement | null, dir: Direction): boolean {
  if (!(el instanceof HTMLInputElement) || el.type !== 'range') return false
  if (dir !== 'left' && dir !== 'right') return false
  if (dir === 'left') el.stepDown()
  else el.stepUp()
  el.dispatchEvent(new Event('input', { bubbles: true }))
  el.dispatchEvent(new Event('change', { bubbles: true }))
  return true
}

const KEY_DIRECTION: Record<string, Direction | undefined> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
}

/** Keyboard → step: arrows and Enter. Null for any other key (Esc: `useEscapeBack`). */
export function keyToNav(e: KeyboardEvent): NavAction | null {
  // A text field keeps left / right for its caret.
  const t = e.target
  const typing =
    t instanceof HTMLTextAreaElement ||
    (t instanceof HTMLInputElement && !['range', 'checkbox', 'radio', 'button'].includes(t.type))
  if (typing && (e.code === 'ArrowLeft' || e.code === 'ArrowRight')) return null
  // A multi-line field keeps Enter (a new line) and up / down while the caret has a line to move
  // to; on its first / last line they move the focus, so the keyboard is never stuck in it. A
  // controller's d-pad is not a key: it always steps out spatially.
  if (t instanceof HTMLTextAreaElement) {
    if (e.code === 'Enter' || e.code === 'NumpadEnter') return null
    if (e.code === 'ArrowUp' && t.value.slice(0, t.selectionStart).includes('\n')) return null
    if (e.code === 'ArrowDown' && t.value.slice(t.selectionEnd).includes('\n')) return null
  }
  // A key the focused element handles itself (the rule above).
  if (t instanceof Element) {
    const dir = KEY_DIRECTION[e.code]
    if (dir && ownsArrow(t, dir)) return null
    if (dir && e.defaultPrevented && !t.matches(STOPS_UNMOVED)) return null
    if ((e.code === 'Enter' || e.code === 'NumpadEnter') && ownsEnter(t)) return null
  }
  switch (e.code) {
    case 'ArrowUp':
      return 'up'
    case 'ArrowDown':
      return 'down'
    case 'ArrowLeft':
      return 'left'
    case 'ArrowRight':
      return 'right'
    case 'Enter':
    case 'NumpadEnter':
      return 'confirm'
    default:
      return null
  }
}

/**
 * Registers a screen for controller/keyboard navigation while it is mounted.
 * `autofocus` focuses its `data-nav-initial` element (or the first focusable) on mount;
 * `escape` makes Esc on the keyboard its `back` too (B = Esc). `own` sees every step first while
 * the focus moves in this scope (`Scope.own`).
 */
export function useNavScope(
  root: Ref<HTMLElement | null>,
  options: {
    back?: Handler<[]>
    tab?: Handler<[dir: -1 | 1]>
    level?: Handler<[dir: -1 | 1]>
    own?: Handler<[action: NavAction]>
    search?: Handler<[]>
    autofocus?: boolean
    escape?: boolean
  } = {},
) {
  register({
    root,
    back: options.back,
    tab: options.tab,
    level: options.level,
    own: options.own,
    search: options.search,
    contain: true,
    children: [],
  })
  onMounted(() => {
    if (options.autofocus && root.value) focusInitial(root.value)
  })
  if (options.escape) useEscapeBack(root, () => void options.back?.())
}

/**
 * Registers a part of a screen with its own `back` / `tab` (a section of the shell) while it is
 * mounted. The focus keeps moving across the whole screen; a step the section does not take
 * (its handler returns `false`, or it has none) goes on to the screen. `own` sees every step
 * first while the focus is inside the section (`Scope.own`).
 */
export function useNavSection(
  root: Ref<HTMLElement | null>,
  options: {
    back?: Handler<[]>
    tab?: Handler<[dir: -1 | 1]>
    level?: Handler<[dir: -1 | 1]>
    own?: Handler<[action: NavAction]>
  },
) {
  register({
    root,
    back: options.back,
    tab: options.tab,
    level: options.level,
    own: options.own,
    contain: false,
    children: [],
  })
}

/** Puts `scope` under the scope of the component around it (or at the top) while mounted. */
function register(scope: Scope) {
  const parent = inject(PARENT, null)
  provide(PARENT, scope)
  const siblings = parent ? parent.children : topScopes
  onMounted(() => siblings.push(scope))
  onBeforeUnmount(() => {
    const i = siblings.indexOf(scope)
    if (i >= 0) siblings.splice(i, 1)
  })
}

// ---- Esc
//
// One listener for the whole app. Esc goes to the latest registered part whose root is inside
// the scope that receives the steps: while a menu, a list or a dialog with a scope of its own is
// open above it, Esc is theirs (a Reka primitive closes on Esc itself). In game, Esc is the
// quick menu's key (useGameKeys.ts), not a step.

interface EscapeTarget {
  root: Ref<HTMLElement | null>
  back: () => void
}
const escapeTargets: EscapeTarget[] = []
let escapeListening = false

function onEscape(e: KeyboardEvent) {
  if (e.code !== 'Escape') return
  const active = activeScopeRoot()
  if (!active) return
  const target = [...escapeTargets]
    .reverse()
    .find(x => x.root.value !== null && active.contains(x.root.value))
  if (!target) return
  e.preventDefault()
  target.back()
}

/** Esc on the keyboard calls `back` while `root` is inside the scope that receives the steps. */
export function useEscapeBack(root: Ref<HTMLElement | null>, back: () => void) {
  const target: EscapeTarget = { root, back }
  onMounted(() => {
    escapeTargets.push(target)
    if (escapeListening) return
    escapeListening = true
    window.addEventListener('keydown', onEscape)
  })
  onBeforeUnmount(() => {
    const i = escapeTargets.indexOf(target)
    if (i >= 0) escapeTargets.splice(i, 1)
  })
}
