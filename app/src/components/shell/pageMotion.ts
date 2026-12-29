// How the shell's page changes (package DS.md «Motion», animazioni/ANIMAZIONI.md, Ridisegno 2 ·
// 05), decided from the route before and after (pure), and the hooks the transitions share:
// - phone: an inner page comes in from the right over the one before (`push`), back is the same
//   backwards (`pop`); the bottom bar's roots fade through (`through`);
// - desktop and TV: every change a 160 fade with 8 from below (`fade`).
// The classes are the `ed-page-*` utilities of design-system/styles/motion.css.
// Not done: an interrupted change does not turn back from where it is (package DS.md «Motion»).
// Vue's <Transition> ends a running enter at once when a leave starts (its classes go, the page
// snaps to its place), and coming back to the page just left mounts a new one from its start;
// reversing would take a transition driven by hand (Web Animations), not a class change.
import { inertWhileLeaving } from '@/lib/motion'
import { sectionOf } from './sections'
import type { Route } from './route'

export type PageMove = 'forward' | 'back' | 'root'

/** How deep a route stands: a root 0, an inner place or a game's details one more each. */
const depth = (r: Route) =>
  (r.details !== null ? 1 : 0) + (sectionOf(r.section) !== r.section ? 1 : 0)

/** A root reached from another section's root is a root; else forward or back by the trail (a
 * move pushes, Back pops: Cloud or Saves back to the Library too), then by depth; the same depth
 * with the same trail a root. */
export function pageMove(from: Route, to: Route): PageMove {
  if (
    depth(from) === 0 &&
    depth(to) === 0 &&
    to.trail.length === 0 &&
    sectionOf(from.section) !== to.section
  )
    return 'root'
  if (to.trail.length > from.trail.length) return 'forward'
  if (to.trail.length < from.trail.length) return 'back'
  const a = depth(from)
  const b = depth(to)
  if (b > a) return 'forward'
  if (b < a) return 'back'
  return 'root'
}

export const PageMotion = { Push: 'push', Pop: 'pop', Through: 'through', Fade: 'fade' } as const
export type PageMotion = (typeof PageMotion)[keyof typeof PageMotion]

export function pageMotion(phone: boolean, move: PageMove): PageMotion {
  if (!phone) return PageMotion.Fade
  if (move === 'root') return PageMotion.Through
  return move === 'forward' ? PageMotion.Push : PageMotion.Pop
}

/** Vue `<Transition>`'s classes per motion (no `leave-from`: a leave starts from where the page
 * is; an interrupted enter still snaps, see the head of this file). */
export const PAGE_TRANSITION: Record<
  PageMotion,
  {
    enterFromClass: string
    enterActiveClass: string
    leaveActiveClass: string
    leaveToClass: string
  }
> = {
  [PageMotion.Push]: {
    enterFromClass: 'ed-page-push-from',
    enterActiveClass: 'ed-page-push-enter',
    leaveActiveClass: 'ed-page-push-leave',
    leaveToClass: 'ed-page-push-to',
  },
  [PageMotion.Pop]: {
    enterFromClass: 'ed-page-pop-from',
    enterActiveClass: 'ed-page-pop-enter',
    leaveActiveClass: 'ed-page-pop-leave',
    leaveToClass: 'ed-page-pop-to',
  },
  [PageMotion.Through]: {
    enterFromClass: 'ed-page-through-from',
    enterActiveClass: 'ed-page-through-enter',
    leaveActiveClass: 'ed-page-through-leave',
    leaveToClass: 'ed-page-through-to',
  },
  [PageMotion.Fade]: {
    enterFromClass: 'ed-page-fade-from',
    enterActiveClass: 'ed-page-fade-enter',
    leaveActiveClass: 'ed-page-fade-leave',
    leaveToClass: 'ed-page-fade-to',
  },
}

/**
 * A page change inside a view (package DS.md «Motion»: the phone's inner pages): a Settings page
 * over its list, Spazio, Licenze, Novità, Cartelle, a licence, the Saves panel. On the phone a
 * push going in (`forward`), a pop coming back; elsewhere nothing moves (`css: false`: Vue swaps
 * at once). The view's box around it is `relative`, clipped sideways.
 */
export function innerSlide(phone: boolean, forward: boolean) {
  return {
    ...PAGE_TRANSITION[forward ? PageMotion.Push : PageMotion.Pop],
    css: phone,
    onBeforeLeave: releaseLeaving,
  }
}

/**
 * `<Transition>`'s `before-leave` for a page: the focus leaves it (else the new page's first focus
 * sees a moved focus and gives up, and the focus falls to `<body>` when the old page goes) and it
 * takes no press or focus while it goes.
 */
export function releaseLeaving(el: Element) {
  const active = document.activeElement
  if (active instanceof HTMLElement && el.contains(active)) active.blur()
  inertWhileLeaving(el)
}
