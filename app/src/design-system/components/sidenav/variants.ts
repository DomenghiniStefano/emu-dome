/** A category in the column (Kit «SideNav»): its name, translated; a line under it («Prossimamente»,
 * the Cloud's state); how many settings are changed in it (`ed-modcount` on the line under it). */
export interface SideNavItem {
  id: string
  label: string
  sub?: string
  count?: number
}

/** A group of categories under its quiet title; with no `label`, items before the groups («In primo
 * piano»). */
export interface SideNavGroup {
  id: string
  label?: string
  items: SideNavItem[]
}

// Only on the desktop and in TV: the phone shows the categories as a page of rows, so no touch look.

/** The column: the header (the slot: the section's title, its search) 12 above the groups. */
export const SIDENAV = 'flex min-h-0 min-w-0 flex-col gap-3 overflow-hidden'

// The list's rows (bundle.css `.ed-sidenav*`, the ListItem v2): groups 20 apart (TV 32), a title 8
// above its items (TV 12), items 2 apart. The list takes the room the header leaves and scrolls in
// it (`flex-1`, a zero basis): the header (a title, a search field) keeps its height.
// Ridisegno 2 · 02: the list is the part that scrolls (`ed-sidenav__scroll`, utilities.css
// `sidenav-scroll`): no bar, 32 of fade where it goes on, the current item kept clear of it.
export const SIDENAV_GROUPS = 'flex flex-1 flex-col gap-5 sidenav-scroll tv:gap-8'

/** Ridisegno 2 · 02: how many settings of the category differ (`ed-modcount`, «● 1 modificata» in
 * `danger`), on the line under its name. */
export const SIDENAV_MODCOUNT = 'modcount'
/** The count's full words for a screen reader («1 impostazione modificata»), hidden on screen. */
export const SR_ONLY = 'sr-only'
/** The fade's depth at the list's edges, which the current item is kept clear of (bundle.css 2203). */
export const SIDENAV_FADE = 32
export const SIDENAV_GROUP = 'flex flex-col gap-2 tv:gap-3'
export const SIDENAV_ITEMS = 'flex flex-col gap-0.5'

/** A group's title: the quiet `subhead` in `ink-muted`, at the rows' side padding. */
export const SIDENAV_GROUP_LABEL =
  'm-0 px-(--d-card-pad) text-(length:--d-overline-fs) leading-(--d-overline-lh) font-medium text-ink-muted'

// An item: no surface and no edge, the field's radius (12 · TV 20), the state layer under the
// pointer and on a press. The current one (`aria-current="true"`) takes the `selected` veil and the
// `accent-text` bar on its left (`--d-mark`: the strong edge, twice that in TV); the veil wins over
// TV's focus fill too. The ring is drawn inside (`data-ring="inset"`).
export const SIDENAV_ITEM =
  'relative flex min-h-(--d-row-min) w-full cursor-pointer items-center gap-3 rounded-(--d-r-field) border-0 bg-transparent px-(--d-card-pad) py-(--d-row-py) text-left font-sans text-ink no-underline motion-ok:transition-colors motion-ok:duration-fast motion-ok:ease-out pointer-hover:bg-tonal-hover active:bg-tonal-hover aria-[current=true]:bg-selected after:absolute after:inset-y-0 after:left-0 after:my-auto after:h-6 after:w-(--d-mark) after:rounded-r-full aria-[current=true]:after:bg-accent-text tv:not-aria-[current=true]:nav-focus:bg-surface-bright'

/** The title, up to two lines: `label` at 400 (TV 450). */
export const SIDENAV_TITLE =
  'line-clamp-2 text-(length:--d-label-fs) leading-(--d-label-lh) font-normal tv:font-book'

/** The title and its line. */
export const SIDENAV_TEXT = 'flex min-w-0 flex-1 flex-col'

export const SIDENAV_SUB =
  'truncate text-(length:--d-caption-fs) leading-(--d-caption-lh) font-normal tv:font-medium text-ink-muted'
