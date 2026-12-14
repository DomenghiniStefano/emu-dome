import type { VariantProps } from 'class-variance-authority'
import { cva } from 'class-variance-authority'

export const CardVariant = {
  // An opaque card on a page.
  Surface: 'surface',
  // A card of the game details' tabs: Surface, and on the phone the panel's corners and the
  // phone's room inside (`card-pad-touch`), board «Tel-Dettagli».
  Detail: 'detail',
  // A card inside a card, or one of a choice of cards (a setting's choice cards); `selected` marks
  // the chosen one.
  Raised: 'raised',
  // Raised, and the chosen one's text turns accent too (Settings scope bar: «Tutti i giochi»,
  // «Giochi <console>», «Solo questo gioco»).
  RaisedAccent: 'raisedAccent',
  // One of a choice of pictures (the cover picker): opaque surface, `selected` on accent-soft with
  // an accent-text edge; `data-empty` (nothing to show yet, «add one») draws a dashed strong edge;
  // disabled (L12 «Da uno screenshot» with none yet, the reason in its text) fades to `dim`.
  PictureChoice: 'pictureChoice',
  // One of a few cards to choose from on a page (the controllers in Controls, the A/B layout of
  // the first run): Surface's fill, hovered, and the chosen one on accent-soft with an accent-text
  // edge.
  Choice: 'choice',
  // Choice without the accent (the controllers in Controls: amber is only the main action): the
  // chosen one on surface-hover with an ink edge, as TileQuiet's.
  ChoiceQuiet: 'choiceQuiet',
  // One row of a list the user picks from, rendered `as="button"` (Saves: the games): cover,
  // text and badge in a row, no fill until hovered, `selected` on accent-soft.
  ListItem: 'listItem',
  // A card that holds rows separated by lines (Controls: shortcut lists, the remap table; the
  // rows of ui/link-row): no padding, the rows draw their own.
  List: 'list',
  // The quick menu's cards as buttons (Trello #62). Their heights are off the design system's
  // scales: pending tokens, or literals of this one place.
  // A small choice among a row of them, on surface (a quick-save slot, G07); `selected` marks the
  // chosen one. On the phone a 2px edge when chosen.
  Tile: 'tile',
  // Tile without the accent (the phone's «Altro › Salvataggi», owner 2026-11-22: the sheet's only
  // amber is «Riprendi»): the chosen one on surface-hover with an ink edge, 2px on the phone.
  TileQuiet: 'tileQuiet',
  // A tool to run or switch on and off (G07 Strumenti), its icon over its name; `selected` = on.
  // On the phone a row on surface: icon beside the name, 44 tall.
  Tool: 'tool',
  // A row that leads to another page: icon, name, chevron (G07, G08). Not ui/link-row: its own edge
  // and fill, control-lg tall; on the phone the touch minimum (its «Altro» list). `selected`: a
  // row that is on (the phone's «Scambia gli schermi»), neutral, never the accent. Focused, it
  // stands over its neighbours, so the next row never covers the bottom of its ring (#131).
  NavRow: 'navRow',
  // A line of a list, no edge of its own (G10): the list draws the box.
  ListRow: 'listRow',
} as const
export type CardVariant = (typeof CardVariant)[keyof typeof CardVariant]

// The room inside a card, when it is not its variant's own (Surface: `card-pad`, 10). Set with
// Surface or List; the other variants keep their own.
export const CardPad = {
  // 8 (`card-pad-md`): a stat, a line with its action, one side of a save conflict.
  Snug: 'snug',
  // 6 (`card-pad-sm`): a card packed with a picture and actions (a slot tile, «Continua a
  // giocare»), a banner with a button at its end.
  Tight: 'tight',
} as const
export type CardPad = (typeof CardPad)[keyof typeof CardPad]

// The gap between the card's parts is the caller's: the screens use 6, 10 and 14 today. A `touch:`
// class that changes a fill repeats the states after it (`touch:data-selected:…`): the touch
// variant comes later in the stylesheet than a state alone, so it would cover the state's fill.
export const cardVariants = cva('flex flex-col text-left', {
  variants: {
    variant: {
      [CardVariant.Surface]:
        'rounded-legacy-card border border-legacy-line bg-legacy-surface p-legacy-card-pad',
      [CardVariant.Detail]:
        'rounded-legacy-card border border-legacy-line bg-legacy-surface p-legacy-card-pad touch:rounded-legacy-panel touch:p-legacy-card-pad-touch',
      [CardVariant.Raised]:
        'rounded-legacy-card border border-legacy-line bg-legacy-surface-raised p-legacy-card-pad-sm data-selected:border-legacy-accent-text data-selected:bg-legacy-accent-soft',
      [CardVariant.RaisedAccent]:
        'rounded-legacy-card border border-legacy-line bg-legacy-surface-raised p-legacy-card-pad-sm data-selected:border-legacy-accent-text data-selected:bg-legacy-accent-soft data-selected:text-legacy-accent-text',
      [CardVariant.PictureChoice]:
        'rounded-legacy-card border border-legacy-line bg-legacy-surface p-legacy-card-pad-sm disabled:cursor-not-allowed disabled:opacity-legacy-dim data-empty:not-data-selected:border-dashed data-empty:not-data-selected:border-legacy-line-strong data-selected:border-legacy-accent-text data-selected:bg-legacy-accent-soft',
      [CardVariant.Choice]:
        'rounded-legacy-card border border-legacy-line bg-legacy-surface px-legacy-10 py-legacy-8 enabled:hover:not-data-selected:bg-legacy-surface-hover data-selected:border-legacy-accent-text data-selected:bg-legacy-accent-soft',
      [CardVariant.ChoiceQuiet]:
        'rounded-legacy-card border border-legacy-line bg-legacy-surface px-legacy-10 py-legacy-8 enabled:hover:not-data-selected:bg-legacy-surface-hover data-selected:border-legacy-ink data-selected:bg-legacy-surface-hover',
      [CardVariant.ListItem]:
        'flex-row items-center gap-legacy-8 rounded-legacy-card border-0 bg-transparent p-legacy-6 hover:not-data-selected:bg-legacy-surface-hover data-selected:bg-legacy-accent-soft',
      [CardVariant.List]:
        'm-legacy-0 list-none overflow-hidden rounded-legacy-card border border-legacy-line bg-legacy-surface p-legacy-0',
      [CardVariant.Tile]:
        'rounded-legacy-card border border-legacy-line bg-legacy-surface p-legacy-4 data-selected:border-legacy-accent-text data-selected:bg-legacy-accent-soft touch:data-selected:border-legacy-strong',
      [CardVariant.TileQuiet]:
        'rounded-legacy-card border border-legacy-line bg-legacy-surface p-legacy-4 data-selected:border-legacy-ink data-selected:bg-legacy-surface-hover touch:data-selected:border-legacy-strong',
      [CardVariant.Tool]:
        'min-h-legacy-tool items-center justify-center rounded-legacy-card border border-legacy-line bg-legacy-surface-raised px-legacy-8 py-legacy-6 text-center text-legacy-caption-inline font-legacy-semibold whitespace-nowrap enabled:hover:bg-legacy-surface-hover disabled:cursor-not-allowed disabled:opacity-legacy-dim data-selected:border-legacy-accent-text data-selected:bg-legacy-accent-soft data-selected:text-legacy-accent-text touch:h-legacy-touch touch:flex-row touch:justify-start touch:bg-legacy-surface touch:px-legacy-10 touch:text-left touch:text-legacy-cta-inline touch:enabled:hover:bg-legacy-surface-hover touch:data-selected:bg-legacy-accent-soft',
      [CardVariant.NavRow]:
        'relative h-legacy-control-lg flex-row items-center rounded-legacy-card border border-legacy-line bg-legacy-surface px-legacy-10 text-legacy-ink focus:z-legacy-raised enabled:hover:bg-legacy-surface-hover disabled:cursor-not-allowed disabled:opacity-legacy-locked data-selected:border-legacy-line-strong data-selected:bg-legacy-surface-hover touch:h-legacy-touch',
      [CardVariant.ListRow]:
        'min-h-legacy-control-lg flex-row items-center border-0 bg-transparent px-legacy-10 py-legacy-4 text-legacy-ink enabled:hover:bg-legacy-surface-hover disabled:cursor-not-allowed disabled:opacity-legacy-locked',
    },
    pad: {
      [CardPad.Snug]: 'p-legacy-card-pad-md',
      [CardPad.Tight]: 'p-legacy-card-pad-sm',
    },
  },
  defaultVariants: { variant: CardVariant.Surface },
})
export type CardVariants = VariantProps<typeof cardVariants>
