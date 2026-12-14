/** A category in the column (Kit «SideNav»): its name, translated; a line under it («Prossimamente»);
 * the Count badge of the settings changed in it. */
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

// The list's rows (bundle.css `.ed-sidenav*`, the ListItem v2): groups 20 apart (TV 32), a title 8
// above its items (TV 12), items 2 apart.
export const SIDENAV_GROUPS = 'flex min-h-0 flex-col gap-5 overflow-y-auto tv:gap-8'
export const SIDENAV_GROUP = 'flex flex-col gap-2 tv:gap-3'
export const SIDENAV_ITEMS = 'flex flex-col gap-0.5'

/** A group's title: the quiet `subhead` in `ink-muted`, at the rows' side padding. */
export const SIDENAV_GROUP_LABEL =
  'm-0 px-4 text-subhead text-ink-muted touch:text-subhead-touch tv:px-8 tv:text-subhead-tv'

// An item: no surface and no edge, the field's radius (12 · 16 · 20), the state layer under the
// pointer and on a press. The current one (`aria-current="true"`) takes the `selected` veil and the
// `accent-text` bar on its left (`--d-mark`: 2, TV 4); the veil wins over TV's focus fill too. The
// ring is drawn inside (`data-ring="inset"`).
export const SIDENAV_ITEM =
  'relative flex min-h-row w-full cursor-pointer items-center gap-3 rounded-md border-0 bg-transparent px-4 py-2.5 text-left font-sans text-ink no-underline motion-ok:transition-colors motion-ok:duration-fast motion-ok:ease-out pointer-hover:bg-tonal-hover active:bg-tonal-hover aria-[current=true]:bg-selected after:absolute after:inset-y-0 after:left-0 after:my-auto after:h-6 after:w-0.5 after:rounded-r-full aria-[current=true]:after:bg-accent-text touch:min-h-row-touch touch:rounded-lg touch:py-3 tv:min-h-row-tv tv:rounded-xl tv:px-8 tv:py-5 tv:after:w-1 tv:not-aria-[current=true]:nav-focus:bg-surface-bright'

/** The title, up to two lines: `label` at 400 (TV 450). */
export const SIDENAV_TITLE =
  'line-clamp-2 text-label font-normal touch:text-label-touch tv:text-label-tv tv:font-book'

export const SIDENAV_SUB =
  'truncate text-caption text-ink-muted touch:text-caption-touch tv:text-caption-tv'
