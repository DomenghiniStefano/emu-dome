import type { VariantProps } from 'class-variance-authority'
import { cva } from 'class-variance-authority'

// Kit «Card» (DS v2): the container that holds a group of contents, and the choice card. Tone, not
// lines: `surface` with no edge and no shadow; radius 16 · 20 · 28 and padding 16 · 16 · 32 by
// density. A card inside a card draws the same (bundle.css R1: the nested card is `surface` too);
// a nested choice card takes the tonal veil and the field's radius.
export const CARD =
  'flex flex-col gap-2 rounded-lg bg-surface p-4 font-sans text-ink touch:rounded-xl tv:rounded-2xl tv:p-8'

// What a card's heading is.
export const CardTitleKind = {
  // The card's name: `heading` of the density.
  Title: 'title',
  // A data card's title («File del gioco»), as the page's blocks: `subhead` in `ink-muted`.
  Overline: 'overline',
} as const
export type CardTitleKind = (typeof CardTitleKind)[keyof typeof CardTitleKind]

export const cardTitleVariants = cva('m-0', {
  variants: {
    kind: {
      [CardTitleKind.Title]: 'text-heading touch:text-heading-touch tv:text-heading-tv',
      [CardTitleKind.Overline]:
        'text-subhead text-ink-muted touch:text-subhead-touch tv:text-subhead-tv',
    },
  },
  defaultVariants: { kind: CardTitleKind.Title },
})
export type CardTitleVariants = VariantProps<typeof cardTitleVariants>

// What a line of a card says.
export const CardTextKind = {
  // A description: `caption` in `ink-muted`.
  Text: 'text',
  // A data card's value under its title («Su questo computer»): `label` in `ink`.
  Value: 'value',
  // A path and a size: `caption` in `ink-muted`, wrapped where it must, never cut (the one place
  // it is read whole).
  Path: 'path',
} as const
export type CardTextKind = (typeof CardTextKind)[keyof typeof CardTextKind]

export const cardTextVariants = cva('m-0', {
  variants: {
    kind: {
      [CardTextKind.Text]:
        'text-caption font-normal text-ink-muted touch:text-caption-touch tv:text-caption-tv tv:font-normal',
      [CardTextKind.Value]: 'text-label text-ink touch:text-label-touch tv:text-label-tv',
      [CardTextKind.Path]:
        'text-caption font-normal text-ink-muted wrap-anywhere touch:text-caption-touch tv:text-caption-tv tv:font-normal',
    },
  },
  defaultVariants: { kind: CardTextKind.Text },
})
export type CardTextVariants = VariantProps<typeof cardTextVariants>

// A data card's facts (`ed-facts`): label `ink-muted`, value `ink`, two columns; on the phone the
// label above its value. Codes, fingerprints and ids in the monospace font.
export const FACTS =
  'm-0 mt-2 grid grid-cols-[max-content_minmax(0,1fr)] gap-x-6 gap-y-1 text-caption font-normal touch:grid-cols-1 touch:gap-0 touch:text-caption-touch tv:text-caption-tv tv:font-normal'
export const FACT_LABEL = 'text-ink-muted'
export const FACT_VALUE = 'm-0 text-ink wrap-anywhere touch:mb-2'
export const FACT_CODE = 'font-mono'

// How a choice card is laid out.
export const ChoiceCardLayout = {
  // An option understood better with a picture or a long description: an optional 16:9 preview on
  // top, the title, the description.
  Stack: 'stack',
  // A horizontal choice (`ed-choicerow`, a connected controller): icon, name, how it is connected,
  // the check on the right. In a `ChoiceRows` grid.
  Row: 'row',
} as const
export type ChoiceCardLayout = (typeof ChoiceCardLayout)[keyof typeof ChoiceCardLayout]

// The tonal veil and the field's radius (12 · 16 · 20); padding 8 8 12 in every density. Chosen:
// `selected` with its check. Under a pointer (never chosen, never unavailable): the hover veil.
// Unavailable (the native `disabled` of a form field): all but the reason fades.
export const choiceCardVariants = cva(
  'group/choice relative flex cursor-pointer gap-2 rounded-md border-0 bg-tonal px-2 pt-2 pb-3 text-left font-sans text-ink disabled:cursor-not-allowed data-[state=checked]:bg-selected data-[state=checked]:text-on-selected not-disabled:not-data-[state=checked]:pointer-hover:bg-tonal-hover motion-ok:transition-[background-color] motion-ok:duration-fast motion-ok:ease-out touch:rounded-lg tv:rounded-xl',
  {
    variants: {
      layout: {
        [ChoiceCardLayout.Stack]: 'flex-col',
        [ChoiceCardLayout.Row]:
          'flex-row items-center gap-3 pr-check-room touch:pr-check-room-touch tv:pr-check-room-tv',
      },
    },
    defaultVariants: { layout: ChoiceCardLayout.Stack },
  },
)
export type ChoiceCardVariants = VariantProps<typeof choiceCardVariants>

/** What fades on an unavailable choice card (its reason, the description, does not). */
const FADES = 'group-disabled/choice:opacity-disabled'

export const CHOICE_MEDIA = `block aspect-video mb-1 overflow-hidden rounded-xs bg-tonal touch:rounded-sm tv:rounded-md ${FADES}`
export const CHOICE_TITLE = `block px-1 text-body font-normal touch:text-body-touch tv:text-body-tv tv:font-normal ${FADES}`
/** A row's name: one line with the ellipsis on the desktop (the whole name in `title`); two lines
 * on the phone and in TV, where `title` is not seen. */
export const CHOICE_ROW_TITLE =
  'truncate touch:line-clamp-2 touch:whitespace-normal tv:line-clamp-2 tv:whitespace-normal'
export const CHOICE_TEXT =
  'block px-1 text-caption font-normal text-ink-muted touch:text-caption-touch tv:text-caption-tv tv:font-normal'
export const CHOICE_ROW_TEXTS = 'flex min-w-0 flex-1 flex-col gap-0.5'
export const CHOICE_ICON = `icon flex-none size-icon text-ink-muted touch:size-icon-lg tv:size-icon-xl ${FADES}`

// The check: a `selected-mark` disc in the corner, concentric with the card (4 from its edges);
// in a row, in the middle of the right side.
export const choiceCheckVariants = cva(
  `absolute hidden size-check place-items-center rounded-full bg-selected-mark text-on-selected-mark group-data-[state=checked]/choice:grid ${FADES}`,
  {
    variants: {
      layout: {
        [ChoiceCardLayout.Stack]: 'top-1 right-1',
        [ChoiceCardLayout.Row]: 'top-1/2 right-4 -mt-2.5 touch:-mt-3 tv:right-8 tv:-mt-4',
      },
    },
    defaultVariants: { layout: ChoiceCardLayout.Stack },
  },
)
export const CHOICE_CHECK_GLYPH = 'size-3 stroke-3 touch:size-4 tv:size-5'

// Choice cards in rows (`ed-choicerows`): a grid of 240 columns on the desktop, one column on the
// phone, 480 columns in TV with the TV gutter.
export const CHOICE_ROWS =
  'grid grid-cols-choice-rows gap-2 touch:grid-cols-1 tv:grid-cols-choice-rows-tv tv:gap-layout-gutter-tv'
