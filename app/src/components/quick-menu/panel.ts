// What the quick menu's panel keeps clear of the game. The panel itself is the design system's
// QuickMenu (its forms: Panel, Wide, Bottom, Side).
import { NO_INSET, type InsetPx } from '@/components/game/inset'

/** What the quick menu keeps clear of the game: the phone's sheet (the bottom), the side panel
 * (the right: the desktop's column, the phone's on its side), nothing (C09 over the game at its
 * real size), or `own`: the page shown sends its own (C06: TouchEditor, the game placed for the
 * touch layout being edited, #131). */
export const MenuInset = {
  Sheet: 'sheet',
  Side: 'side',
  None: 'none',
  Own: 'own',
} as const
export type MenuInset = (typeof MenuInset)[keyof typeof MenuInset]

/**
 * The edges of the window the phone's panel keeps clear of the game (#29), from where the panel
 * is (`rect`, CSS px) in a window of `view` size: above the sheet the game sits against it (the
 * board's game image over the sheet), beside the side panel it is centred in what is left.
 */
export function panelInset(
  kind: Exclude<MenuInset, 'own'>,
  rect: { left: number; top: number },
  view: { width: number; height: number },
): InsetPx {
  switch (kind) {
    case MenuInset.Sheet:
      return {
        ...NO_INSET,
        bottom: Math.max(0, Math.ceil(view.height - rect.top)),
        align: 'bottom',
      }
    case MenuInset.Side:
      return { ...NO_INSET, right: Math.max(0, Math.ceil(view.width - rect.left)) }
    case MenuInset.None:
      return NO_INSET
  }
}
