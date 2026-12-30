import type { VariantProps } from 'class-variance-authority'
import { cva } from 'class-variance-authority'

// Kit «Card» (DS v2): the container that holds a group of contents, and the choice card. Tone, not
// lines: `surface` with no visible edge and no shadow (bundle.css keeps the base rule's 1px edge,
// made transparent: it counts in the card's size); radius 16 · 20 · 28 and padding 16 · 16 · 32 by
// density. A card inside a card draws the same (bundle.css R1: the nested card is `surface` too);
// a nested choice card takes the tonal veil and the field's radius.
export const CARD =
  'flex flex-col gap-2 rounded-(--d-r-card) border border-transparent bg-surface p-(--d-card-pad) font-sans text-ink'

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
      [CardTitleKind.Title]: 'text-(length:--d-heading-fs) leading-(--d-heading-lh) font-medium',
      [CardTitleKind.Overline]:
        'text-(length:--d-subhead-fs) leading-(--d-subhead-lh) font-medium text-ink-muted',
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
        'text-(length:--d-caption-fs) leading-(--d-caption-lh) font-normal tv:font-medium text-ink-muted',
      [CardTextKind.Value]:
        'text-(length:--d-label-fs) leading-(--d-label-lh) font-medium text-ink',
      [CardTextKind.Path]:
        'text-(length:--d-caption-fs) leading-(--d-caption-lh) font-normal text-ink-muted wrap-anywhere tv:font-normal',
    },
  },
  defaultVariants: { kind: CardTextKind.Text },
})
export type CardTextVariants = VariantProps<typeof cardTextVariants>

// A data card's facts (`ed-facts`): label `ink-muted`, value `ink`, two columns; on the phone the
// label above its value. Codes, fingerprints and ids in the monospace font.
export const FACTS =
  'm-0 mt-2 grid grid-cols-[max-content_minmax(0,1fr)] gap-x-6 gap-y-1 text-(length:--d-caption-fs) leading-(--d-caption-lh) font-normal touch:grid-cols-1 touch:gap-0 tv:font-normal'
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

// The tonal veil and the field's radius (12 · 16 · 20); padding 8 8 12 in every density. Chosen,
// as the frames draw it (a09-002, a11-006, a11-009, a06-019; bundle.css 1586, 2419, 2791): the
// `selected` veil and its check; in an `ed-choices` strip an ink edge of 2 drawn inside too, in
// every theme; outside a strip the edge only in Chiaro, on `surface`. (DS.md «Card» says «velo
// `selected` + bordo d'inchiostro 2 px» for every chosen card: the frames win.) Under a pointer
// (never chosen, never unavailable): the hover veil.
// Unavailable (the native `disabled` of a form field): all but the reason fades.
export const choiceCardVariants = cva(
  'group/choice relative flex cursor-pointer gap-2 rounded-(--d-r-field) border border-transparent bg-tonal px-2 pt-2 pb-3 text-left font-sans text-ink disabled:cursor-not-allowed data-[state=checked]:bg-selected data-[state=checked]:text-on-selected in-data-[slot=ed-choices]:data-[state=checked]:inset-ring-(length:--border-width-strong) in-data-[slot=ed-choices]:data-[state=checked]:inset-ring-ink light:data-[state=checked]:inset-ring-(length:--border-width-strong) light:data-[state=checked]:inset-ring-ink light:not-in-data-[slot=ed-choices]:data-[state=checked]:bg-surface light:not-in-data-[slot=ed-choices]:data-[state=checked]:text-ink not-disabled:not-data-[state=checked]:pointer-hover:bg-tonal-hover motion-ok:transition-button motion-ok:not-disabled:active:scale-(--scale-press)',
  {
    variants: {
      layout: {
        [ChoiceCardLayout.Stack]:
          'flex-col qm-drawer-desk:flex-row qm-drawer-desk:items-center qm-drawer-desk:gap-3 qm-drawer-desk:pr-(--d-check-room)',
        [ChoiceCardLayout.Row]: 'flex-row items-center gap-3 pr-(--d-check-room)',
      },
    },
    defaultVariants: { layout: ChoiceCardLayout.Stack },
  },
)
export type ChoiceCardVariants = VariantProps<typeof choiceCardVariants>

/** What fades on an unavailable choice card (never its reason; the description when the reason is
 * apart, `CHOICE_TEXT_FADES`). */
const FADES = 'group-disabled/choice:opacity-disabled'

// In the desktop's quick menu the preview is 72 wide at the card's start.
const MEDIA_IN_DRAWER =
  'qm-drawer-desk:w-(--size-choice-row-media) qm-drawer-desk:flex-none qm-drawer-desk:mb-0'
export const CHOICE_MEDIA = `${MEDIA_IN_DRAWER} block aspect-video mb-1 overflow-hidden rounded-(--d-choice-media-r) bg-tonal ${FADES}`
// Ridisegno 2 · 03 (`img.ed-card__media--shot`): the effect's real preview, 3:2, filling with its
// pixels kept sharp, the nested radius, `letterbox` behind; `--soft` blurs it (the smoothing).
export const CHOICE_SHOT = `${MEDIA_IN_DRAWER} block w-full h-auto aspect-3/2 object-cover pixelated mb-1 rounded-(--d-choice-media-r) bg-letterbox ${FADES}`
export const CHOICE_SHOT_SOFT = 'card-media-soft'
// Ridisegno 2 · 03 (`ed-card__why`): why an unavailable card is so, at full opacity in `ink`.
export const CHOICE_WHY =
  'mt-0.5 block text-(length:--d-caption-fs) leading-(--d-caption-lh) font-normal text-ink'
// In an `ed-choices` strip the name keeps two lines (three in TV), never more.
export const CHOICE_TITLE = `block px-1 text-(length:--d-body-fs) leading-(--d-body-lh) font-normal tv:font-normal in-data-[slot=ed-choices]:line-clamp-2 tv:in-data-[slot=ed-choices]:line-clamp-3 ${FADES}`
/** A row's name: one line with the ellipsis on the desktop (the whole name in `title`); two lines
 * on the phone and in TV, where `title` is not seen. */
export const CHOICE_ROW_TITLE =
  'truncate touch:line-clamp-2 touch:whitespace-normal tv:line-clamp-2 tv:whitespace-normal'
// The description; chosen in an `ed-choices` strip `ink` at 85 % (bundle.css 2794).
export const CHOICE_TEXT =
  'block px-1 text-(length:--d-caption-fs) leading-(--d-caption-lh) font-normal tv:font-medium text-ink-muted in-data-[slot=ed-choices]:group-data-[state=checked]/choice:text-choice-text-chosen'
// The same on a card with its reason (`why`): it fades with the card, the reason alone stays full
// (bundle.css 2806 `.ed-card__text:not(.ed-card__why)`). Without `why` a caller may still hold the
// reason in the description, which then stays full.
export const CHOICE_TEXT_FADES = `${CHOICE_TEXT} ${FADES}`
export const CHOICE_ROW_TEXTS = 'flex min-w-0 flex-1 flex-col gap-0.5'
// A stacked card's name, description and reason (`ed-choices__text`): one column with no gap.
export const CHOICE_TEXTS = 'flex min-w-0 flex-1 flex-col'
export const CHOICE_ICON = `icon flex-none size-(--d-icon-solo) text-ink-muted ${FADES}`

// The check: an `accent` disc with the `on-accent` tick (Ridisegno 2 · 03, DS.md «Card»), in Chiaro
// an `accent-text` edge of 1.5 inside, in the corner 8 from the card's edges, over a preview; in a
// row, in the middle of the right side.
export const choiceCheckVariants = cva(
  `absolute hidden size-check place-items-center rounded-full bg-accent text-on-accent light:inset-ring-(length:--border-width-check) light:inset-ring-accent-text group-data-[state=checked]/choice:grid ${FADES}`,
  {
    variants: {
      layout: {
        [ChoiceCardLayout.Stack]:
          'top-2 right-2 qm-drawer-desk:top-1/2 qm-drawer-desk:right-3 qm-drawer-desk:-translate-y-1/2',
        [ChoiceCardLayout.Row]: 'top-1/2 right-(--d-card-pad) mt-(--d-check-pull)',
      },
    },
    defaultVariants: { layout: ChoiceCardLayout.Stack },
  },
)
export const CHOICE_CHECK_GLYPH = 'size-(--d-glyph) stroke-3'

// Choice cards in rows (`ed-choicerows`): a grid of 240 columns on the desktop, one column on the
// phone, 480 columns in TV with the TV gutter. Ridisegno 19: in the quick menu's TV side panel two
// equal columns (bundle.css `[data-layout="tv"] .ed-qm--side .ed-choicerows`), written here so it
// beats the 480 columns (the panel's own descendant rule lost to them).
export const CHOICE_ROWS =
  'grid grid-cols-choice-rows gap-2 touch:grid-cols-1 tv:grid-cols-choice-rows-tv tv:gap-layout-gutter-tv tv:in-data-[qm=side]:grid-cols-2'

// Ridisegno 2 · 03 (`ed-choices`, DS.md «Card»): the choice cards of one setting, equal columns on
// the desktop and in TV (4, or `--3` / `--5`), 8 apart (16 in TV) with 4 above and below; on the
// phone a strip of 124 columns that scrolls sideways under the finger, out to the page's edges,
// each card snapping at the start (the chosen one brought into view by ChoiceGroup at its mount).
export const ChoicesColumns = {
  Four: 4,
  // `ed-choices--3`
  Three: 3,
  // `ed-choices--5`
  Five: 5,
} as const
export type ChoicesColumns = (typeof ChoicesColumns)[keyof typeof ChoicesColumns]

export const choicesVariants = cva(
  'grid w-full min-w-0 gap-(--d-choices-gap) py-1 touch:-mx-4 touch:w-auto touch:snap-x touch:snap-mandatory touch:auto-cols-choice-strip touch:grid-flow-col touch:grid-cols-none touch:scroll-px-4 touch:overflow-x-auto touch:px-4 touch:scrollbar-none touch:*:snap-start *:min-w-0',
  {
    variants: {
      columns: {
        [ChoicesColumns.Four]: 'not-touch:grid-cols-4',
        [ChoicesColumns.Three]: 'not-touch:grid-cols-3',
        [ChoicesColumns.Five]: 'not-touch:grid-cols-5',
      },
    },
    defaultVariants: { columns: ChoicesColumns.Four },
  },
)
