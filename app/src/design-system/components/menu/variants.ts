import type { VariantProps } from 'class-variance-authority'
import { cva } from 'class-variance-authority'

// Kit «Menu» (DS v2, was DropdownMenu): the actions on one thing, behind its «…». On the desktop a
// panel under the «…»: opaque `surface-sheet`, radius 16 (TV 20), no edge, the floating shadow,
// padding 4, 200 to `container-xs` wide (a long item wraps). On the phone and in TV it is the
// body of a Dialog (the sheet, the TV panel 512 wide) and loses its own surface: the sheet's list,
// its items in line with the dialog's text (`data-slot="dialog"` around it).
export const MENU =
  'z-menu flex min-w-menu max-w-xs flex-col gap-0.5 rounded-lg bg-surface-sheet p-1 font-sans text-ink shadow-float tv:rounded-xl in-data-[slot=dialog]:-mx-ring-room in-data-[slot=dialog]:max-w-none in-data-[slot=dialog]:bg-transparent in-data-[slot=dialog]:p-0 in-data-[slot=dialog]:shadow-none tv:in-data-[slot=dialog]:-mx-ring-room-tv'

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
  'group/mi relative flex min-h-control w-full cursor-pointer items-start gap-1.5 rounded-sm border-0 bg-transparent px-3 py-menu-item-y text-left font-sans text-label text-ink touch:min-h-control-touch touch:gap-2 touch:px-4 touch:py-menu-item-y-touch touch:text-label-touch tv:min-h-control-tv tv:gap-3 tv:px-6 tv:py-menu-item-y-tv tv:text-label-tv aria-disabled:cursor-not-allowed not-aria-disabled:pointer-hover:bg-tonal-hover not-aria-disabled:active:bg-tonal-hover in-data-[slot=dialog]:px-ring-room tv:in-data-[slot=dialog]:px-ring-room-tv',
  {
    variants: {
      tone: {
        [MenuItemTone.Neutral]: '',
        [MenuItemTone.Danger]: 'text-danger',
      },
    },
    defaultVariants: { tone: MenuItemTone.Neutral },
  },
)
export type MenuItemVariants = VariantProps<typeof menuItemVariants>

/** The icon's box, as tall as the label's line, so it stays on the first line. */
export const menuIconVariants = cva(
  'grid h-(--text-label--line-height) flex-none place-items-center group-aria-disabled/mi:opacity-disabled touch:h-(--text-label-touch--line-height) tv:h-(--text-label-tv--line-height)',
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
export const MENU_ICON = 'icon size-icon-sm touch:size-icon tv:size-icon-lg'
export const MENU_LABEL = 'flex min-w-0 flex-1 flex-col'
export const MENU_TEXT = 'group-aria-disabled/mi:opacity-disabled'
/** Why an item is unavailable, under its words, at full opacity. */
export const MENU_HINT = 'text-caption text-ink-muted touch:text-caption-touch tv:text-caption-tv'
/** Before the group that destroys: a line from edge to edge of the panel (of the sheet's text). */
export const MENU_SEPARATOR =
  'm-0 -mx-1 my-1 h-0 border-0 border-t border-outline-variant in-data-[slot=dialog]:mx-0'

/** The panel under its «…», 4 away (the Kit's preview), kept 8 from a window edge. */
export const MENU_GAP = '--spacing-1'
export const MENU_EDGE = '--spacing-2'
/** The «…» stays the caller's element: the wrapper takes no box. */
export const MENU_ANCHOR = 'contents'
