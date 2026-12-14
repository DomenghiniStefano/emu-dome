// Where the quick menu's legacy-glass panel sits and how it is cut, per layout: the desktop's column, the
// phone's sheet, the phone's side panel. Its shadow (`shadow-legacy-sheet`) and widths are pending tokens,
// awaiting a design decision (spec Decision 5).
import { cva } from 'class-variance-authority'
import { NO_INSET, type InsetPx } from '@/components/game/inset'
import { QuickMenuView } from './view'

export const PanelLayout = {
  /**
   * Desktop (#381): a column as tall as the window at its right edge, the game fitted beside it
   * (the side where a wide window leaves room, the phone's on its side). In TV mode (#30) the
   * same column scaled up (`legacy-zoom-tv`); a zoomed element's viewport units grow with it, so its
   * height is divided back.
   */
  Menu: 'menu',
  /**
   * Phone in portrait: a bottom sheet under the game, one height for every tab (#398: it starts
   * at G09's place, so the tab row never moves), never higher than leaves `sheet-game-min` of the
   * game above it; no handle.
   * Its foot keeps above the navigation bar should the system show it (`safe-bottom`; in game
   * the bars are hidden and it is 0, #131).
   */
  Sheet: 'sheet',
  /**
   * Phone on its side (#29; owner, 2026-11-22: 300 px, was the card's 440): the sheet's content in
   * a column as tall as the window at its right edge, the game beside it; clear of the status bar
   * and, turned the other way, of the camera.
   */
  Side: 'side',
} as const
export type PanelLayout = (typeof PanelLayout)[keyof typeof PanelLayout]

/** Where the phone's sheet starts. */
export const SheetTop = {
  /** As tall as the content (the restart confirmation; a sheet whose height is set inline). */
  Content: 'content',
  /** Every tab and page (#398): under the game's 3:2 image and lower, more of the game above. */
  Screens: 'screens',
} as const
export type SheetTop = (typeof SheetTop)[keyof typeof SheetTop]

/** Thick glass's material without its float shadow: the quick menu draws its own. */
export const panelVariants = cva('legacy-glass-thick-flat flex flex-col border-legacy-line', {
  variants: {
    layout: {
      [PanelLayout.Menu]:
        'absolute inset-y-legacy-0 right-legacy-0 w-legacy-pause-panel max-w-full gap-legacy-12 border-l p-legacy-16 shadow-legacy-sheet tv:legacy-zoom-tv tv:h-[calc(100vh/var(--legacy-zoom-tv)/var(--tv-scale))]',
      [PanelLayout.Sheet]:
        'absolute inset-x-legacy-0 bottom-legacy-0 max-h-[calc(100%-var(--spacing-legacy-sheet-game-min))] gap-legacy-8 rounded-t-legacy-panel border-t px-legacy-12 pt-legacy-12 pb-[calc(var(--spacing-legacy-16)+var(--spacing-legacy-safe-bottom))] text-legacy-lead shadow-legacy-sheet',
      [PanelLayout.Side]:
        'absolute inset-y-legacy-0 right-legacy-0 w-legacy-side-panel max-w-full gap-legacy-8 border-l pt-legacy-side-panel-top pr-legacy-side-panel-end pb-[calc(var(--spacing-legacy-12)+var(--spacing-legacy-safe-bottom))] pl-legacy-12 text-legacy-lead shadow-legacy-sheet',
    },
    top: {
      [SheetTop.Content]: '',
      [SheetTop.Screens]: 'top-[calc(100vw*2/3+var(--spacing-legacy-sheet-screens))]',
    },
  },
})

export const MENU_PANEL = panelVariants({ layout: PanelLayout.Menu })
export const SIDE_PANEL = panelVariants({ layout: PanelLayout.Side })

/**
 * The phone's sheet for a view (#398): every tab and page starts at G09's place, so the sheet has
 * one height and the tabs never move under a thumb (a shorter page's content sits in the glass, a
 * longer one scrolls inside). Only the restart confirmation, which is no tab, is as tall as it is,
 * and so is a sheet that takes the touch controls' band (`inBand`: its height is set by the band).
 */
export function sheetPanel(view: QuickMenuView, inBand = false): string {
  const top = inBand || view === QuickMenuView.Restart ? SheetTop.Content : SheetTop.Screens
  return panelVariants({ layout: PanelLayout.Sheet, top })
}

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
