import type { VariantProps } from 'class-variance-authority'
import { cva } from 'class-variance-authority'

export const DropdownMenuVariant = {
  // A game's «…» (L01 on a cover, L04): thick legacy-glass, the menu's own least width.
  Actions: 'actions',
} as const
export type DropdownMenuVariant = (typeof DropdownMenuVariant)[keyof typeof DropdownMenuVariant]

// `z-legacy-menu`, as Select's list: portaled to the page's end, it stays over the quick menu that holds
// its button (C06's «Altro» over a game, #131; `z-legacy-raised` put it under the menu's layer, where a
// tap reached the editor behind it and closed the menu).
export const dropdownMenuVariants = cva('legacy-glass-thick z-legacy-menu flex flex-col', {
  variants: {
    variant: {
      [DropdownMenuVariant.Actions]: 'min-w-legacy-menu-min gap-px p-legacy-2',
    },
  },
  defaultVariants: { variant: DropdownMenuVariant.Actions },
})
export type DropdownMenuVariants = VariantProps<typeof dropdownMenuVariants>

/** How far a menu sits from its button: the `--spacing-legacy-6` token, in CSS px. */
export const DROPDOWN_MENU_GAP = '--spacing-legacy-6'
