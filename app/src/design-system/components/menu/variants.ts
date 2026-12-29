import type { VariantProps } from 'class-variance-authority'
import { cva } from 'class-variance-authority'

// Kit «Menu» (DS v2, was DropdownMenu): the actions on one thing, behind its «…». On the desktop a
// panel under the «…»: opaque `surface-sheet`, radius 16 (TV 20), no edge, the floating shadow,
// padding 4, 200 to `container-xs` wide (a long item wraps). On the phone and in TV it is the
// body of a Dialog (the sheet, the TV panel 512 wide) and loses its own surface: the sheet's list,
// its items in line with the dialog's text (`data-slot="ed-dialog"` around it).
export const MENU =
  'z-menu flex min-w-menu has-menu-jump:min-w-menu-jump max-w-xs flex-col gap-0.5 rounded-lg bg-surface-sheet p-1 font-sans text-ink shadow-float tv:rounded-xl in-data-[slot=ed-dialog]:-mx-(--d-ring-room) in-data-[slot=ed-dialog]:max-w-none in-data-[slot=ed-dialog]:bg-transparent in-data-[slot=ed-dialog]:p-0 in-data-[slot=ed-dialog]:shadow-none'

// An item's tone.
export const MenuItemTone = {
  Neutral: 'neutral',
  // It destroys something («Elimina i salvataggi…»): its words and icon `danger`, always last,
  // after a MenuSeparator.
  Danger: 'danger',
} as const
export type MenuItemTone = (typeof MenuItemTone)[keyof typeof MenuItemTone]

// An item: at least a control tall (28 · 48 · 64), `label`, radius 8; the icon stays on the first
// line of two. The mouse lights it with `surface-hover` (as a press does), the keyboard's and the
// controller's cursor is the ring drawn inside (`data-ring="inset"`). Unavailable: the icon and
// the words faded, the reason under them at full opacity, no hover.
export const menuItemVariants = cva(
  'group/mi relative flex min-h-(--d-ctl) w-full cursor-pointer items-start gap-(--d-gap) rounded-sm border-0 bg-transparent px-(--d-pad-x-sm) py-(--d-menu-item-y) text-left font-sans text-(length:--d-label-fs) leading-(--d-label-lh) font-medium aria-disabled:cursor-not-allowed not-aria-disabled:pointer-hover:bg-tonal-hover not-aria-disabled:active:bg-tonal-hover in-data-[slot=ed-dialog]:px-(--d-ring-room)',
  {
    variants: {
      // The words' colour only here (Ridisegno 20): with `text-ink` in the base, the stylesheet's
      // order kept a Danger item's words in `ink`.
      tone: {
        [MenuItemTone.Neutral]: 'text-ink',
        [MenuItemTone.Danger]: 'text-danger',
      },
    },
    defaultVariants: { tone: MenuItemTone.Neutral },
  },
)
export type MenuItemVariants = VariantProps<typeof menuItemVariants>

/** The icon's box, as tall as the label's line, so it stays on the first line. */
export const menuIconVariants = cva(
  'grid h-(--d-label-lh) flex-none place-items-center group-aria-disabled/mi:opacity-disabled',
  {
    variants: {
      tone: {
        [MenuItemTone.Neutral]: 'text-ink-muted',
        [MenuItemTone.Danger]: 'text-danger',
      },
    },
    defaultVariants: { tone: MenuItemTone.Neutral },
  },
)
export const MENU_ICON = 'icon size-(--d-icon)'
export const MENU_LABEL = 'flex min-w-0 flex-1 flex-col'
export const MENU_TEXT = 'group-aria-disabled/mi:opacity-disabled'
/** Why an item is unavailable, under its words, at full opacity. */
export const MENU_HINT =
  'text-(length:--d-caption-fs) leading-(--d-caption-lh) font-normal text-ink-muted'
/** Before the group that destroys: a line from edge to edge of the panel (of the sheet's text). */
export const MENU_SEPARATOR =
  'm-0 -mx-1 my-1 h-0 border-0 border-t border-outline-variant in-data-[slot=ed-dialog]:mx-0'

/** Ridisegno 29: a panel taller than the room Reka leaves it (the game toolbar's «Altro» on a
 * short window at interface zoom 150) scrolls inside the window instead of running past its edge.
 * The desktop's panel only (Menu.vue): the phone's and TV's sheet keeps its own scroll. */
export const MENU_FIT = 'max-h-(--reka-dropdown-menu-content-available-height) overflow-y-auto'

/** Ridisegno 29: an item's end, on its first line: its key (`shortcut`, a Kbd at the Tooltip's
 * inline size, TOOLTIP_KBD) and, for an item that is on (`checked`), the Kit's chosen mark, the
 * Select's (SELECT_MARK, SELECT_MARK_GLYPH), shown: it is hidden there until its option is chosen. */
export const MENU_END = 'grid h-(--d-label-lh) flex-none place-items-center'
export const MENU_CHECK = 'visible'

/** Ridisegno 2 · 02 (DS.md §3 «Segni in coda alla riga», §4 «Menu», bundle.css 3559-3567): an item
 * that takes to another section (`ed-menu__jump`) ends with the section's name in `ink-muted` and
 * `arrow-up-right` 16, 16 from the words; the row centres them on one line. */
export const MENU_ITEM_JUMP = 'items-center'
export const MENU_JUMP =
  'ms-auto inline-flex flex-none items-center gap-1 ps-4 text-(length:--d-caption-fs) leading-(--d-caption-lh) text-ink-muted'
export const MENU_JUMP_ICON = 'icon size-4'

/** The note under the items on the desktop, in line with their words. */
export const MENU_NOTE = 'px-(--d-pad-x-sm) py-(--d-menu-item-y)'

/** The panel under its «…», 4 away (the Kit's preview), kept 8 from a window edge. */
export const MENU_GAP = '--spacing-1'
export const MENU_EDGE = '--spacing-2'
/** A panel whose «…» is in a Dialog: the Dialog's layer (later in the page, so over it), not the
 * menu's, which is under. */
export const MENU_OVER_DIALOG = 'z-dialog'
/** The «…» stays the caller's element: the wrapper takes no box. */
export const MENU_ANCHOR = 'contents'
