import { cva } from 'class-variance-authority'

// Kit «QuickMenu» (`ed-qm`): the quick menu over the paused game. Drawn only: what it does stays in
// the app's `components/quick-menu/`.

// The panel's forms (the Kit's modifiers).
export const QuickMenuForm = {
  // `ed-qm--sheet`: the phone upright, from the bottom, 66 % of the window
  // (`expanded`: all of it less 48), the handle on top; the game stays visible above it.
  Sheet: 'sheet',
  // `ed-qm--drawer`: the side panel at the right edge, full height, as wide at
  // every level (420 · 360 on the phone on its side · 760 in TV).
  Drawer: 'drawer',
} as const
export type QuickMenuForm = (typeof QuickMenuForm)[keyof typeof QuickMenuForm]

// The actions for the chosen slot: two columns (1001); in TV's saves one column at the foot (1908).
export const QM_ACTIONS = 'grid grid-cols-2 gap-2'
// The long tail of a label the phone leaves out («Carica dallo slot 2» → «Carica», 1023).
export const QM_SHORT = 'touch:hidden'
// A speed's multiplier in the Segmented («Veloce 4×»): at the caption's weight, 4 after the name,
// under it on the phone, fainter on the chosen option (1011-1013).
export const QM_HINT =
  'ml-1 font-inherit font-normal tabular-nums touch:ml-0 touch:basis-full touch:text-center in-aria-checked:opacity-hint'

// What just happened, with its way back (1015-1017, 1000): the success icon, the words, a Low that
// undoes it. Empty (kept mounted, no words yet) it takes no room.
export const QM_STATUS =
  'empty:sr-only m-0 flex flex-wrap items-center gap-x-3 gap-y-1 text-(length:--d-caption-fs) leading-(--d-caption-lh) font-normal *:data-[slot=ed-btn]:ml-(--d-qm-status-pull) *:data-[slot=ed-btn]:text-(length:--d-caption-fs) *:data-[slot=ed-btn]:text-ink'
export const QM_STATUS_ICON = 'icon size-icon-sm text-success'

// TV's first level: the slots and, beside them in a column of 480, Carica and Salva (1907, 1908).
// The actions through `qm-actions:` (design-system/index.css: a slot with `__` never in brackets).
// Outside TV `contents`: the row and the actions stay the section's children, with its gap.
export const QM_SAVES =
  'contents tv:grid tv:grid-cols-qm-saves-tv tv:items-end tv:gap-(--d-qm-saves-gap) tv:qm-actions:grid-cols-1 tv:qm-actions:content-end tv:qm-actions:gap-(--d-qm-saves-actions-gap)'

// ---- Ridisegno 2 · 10: the package's anatomy (DS.md «QuickMenu», bundle-aggiunte 593-800) ----
// Top (the game's name and «Chiudi il gioco», or ← and a level's title) · Body (scrolls) · Base
// (Carica · Salva, «Riprendi il gioco», the keys). No glass: `surface-high`, opaque over the game.
// Its padding and gaps `--qm-pad` / `--qm-gap` (density.css).
export const qmPanelVariants = cva(
  'flex flex-col overflow-hidden border-0 bg-surface-high p-0 font-sans text-ink',
  {
    variants: {
      form: {
        [QuickMenuForm.Sheet]:
          'relative h-qm-sheet max-h-qm-sheet-max w-full flex-none rounded-t-2xl shadow-qm-sheet motion-ok:transition-[height] motion-ok:duration-panel motion-ok:ease-out',
        [QuickMenuForm.Drawer]:
          'absolute inset-y-0 right-0 z-overlay w-(--qm-drawer-w) max-w-full border-l border-outline-variant shadow-qm-drawer',
      },
      expanded: { true: '', false: '' },
    },
    compoundVariants: [{ form: QuickMenuForm.Sheet, expanded: true, class: 'h-qm-sheet-max' }],
    defaultVariants: { form: QuickMenuForm.Drawer, expanded: false },
  },
)

// The sheet's handle (bundle.css 2931-2933): a button 22 tall across the top, its bar 32 × 4 at 10,
// and a hit area of 96 × 48 from its top (`::after`), over the top's start.
export const QM_HANDLE =
  'relative z-raised h-qm-handle-h w-full flex-none cursor-grab touch-none border-0 bg-transparent p-0 before:absolute before:top-2.5 before:left-1/2 before:h-1 before:w-8 before:-translate-x-1/2 before:rounded-full before:bg-outline after:absolute after:top-0 after:left-1/2 after:h-12 after:w-24 after:-translate-x-1/2'

// The top (603-612): 12 between its parts, as tall as a large control; a line under it once the
// body has scrolled.
export const QM_TOP =
  'relative flex min-h-(--d-ctl-lg) flex-none items-center gap-3 border-b border-transparent px-(--qm-pad) pt-(--qm-top-pt) pb-1 in-data-[qm=sheet]:pt-0 touch:in-data-[qm=drawer]:gap-2 touch:in-data-[qm=drawer]:*:data-[slot=ed-btn]:px-2.5 data-scrolled:border-outline-variant'
// On the phone on its side the name is 15 / 20, the top's parts 8 apart and its Button 10 at the
// sides, so the name is not cut (bundle.css 2913-2917).
export const QM_NAME =
  'm-0 min-w-0 flex-1 truncate text-heading font-semibold text-ink touch:in-data-[qm=drawer]:text-subhead touch:in-data-[qm=drawer]:font-semibold tv:text-(length:--d-heading-fs) tv:leading-(--d-heading-lh)'

// The body (616-618): it scrolls, its blocks never shrink, `--qm-gap` between them. `end`: the
// first level leans on the base (the frequent things near «Riprendi»).
export const qmBodyVariants = cva(
  // The phone on its side with the pages in a row: 8 between the blocks, 4 under them (bundle.css
  // 2994, 3000), so the first level fits 360 of height (a06-006).
  'flex min-h-0 flex-1 flex-col gap-(--qm-gap) overscroll-contain px-(--qm-pad) pt-1 pb-2 *:flex-none touch:in-data-[qm=drawer]:pb-1 touch:in-data-[qm=drawer]:qm-has-pages:gap-2',
  {
    variants: {
      // The sheet at rest: the body does not scroll; a drag on it grows the sheet (bundle.css 2937).
      locked: { true: 'touch-none overflow-hidden', false: 'overflow-auto' },
      more: {
        none: '',
        below: 'qm-more-below',
        above: 'qm-more-above',
        both: 'qm-more-both',
      },
    },
    defaultVariants: { locked: false, more: 'none' },
  },
)

// The cue over the base (630-636, 1102): a pill 28 tall on `surface-highest`, 8 above the base's
// line, in its middle; it says the body has more («Tira su per vedere tutto» on the sheet).
export const QM_CUE =
  'absolute bottom-full left-1/2 z-raised mb-(--qm-over-base) inline-flex h-(--qm-cue-h) -translate-x-1/2 cursor-pointer items-center gap-1 rounded-full border-0 bg-surface-highest pr-(--qm-cue-pr) pl-(--qm-cue-pl) text-(length:--d-caption-fs) font-medium whitespace-nowrap text-ink shadow-md qm-outcome-shown:invisible'
export const QM_CUE_ICON = 'icon size-(--qm-cue-icon)'

// The base (646-668): 8 between its rows, the line above it, the system's bar under the sheet.
export const qmBaseVariants = cva(
  'relative flex flex-none flex-col gap-(--qm-base-gap) border-t border-outline-variant bg-inherit px-(--qm-pad) pt-(--qm-base-pt) pb-(--qm-base-pb) *:data-[slot=ed-hints]:justify-center',
  {
    variants: {
      // The phone on its side: Carica · Salva · Riprendi on one row, what comes before over it.
      row: {
        true: 'grid grid-cols-qm-base-row gap-x-1.5 gap-y-1 pt-1 pb-2 *:col-span-full qm-actions:contents *:data-qm-resume:col-span-1',
        false: '',
      },
    },
    defaultVariants: { row: false },
  },
)

// Carica · Salva (657-663): two equal columns; each a Medium with the slot in its note.
export const QM_BASE_ACTIONS = 'grid grid-cols-2 gap-(--qm-base-gap)'
export const QM_ACTION =
  'h-auto min-h-(--d-ctl-lg) justify-start gap-3 rounded-(--d-r-field) py-1.5 text-left tv:px-6 in-data-qm-row:min-h-12 in-data-qm-row:px-2 in-data-qm-row:[&>svg]:hidden'
export const QM_ACTION_TEXTS = 'flex min-w-0 flex-1 flex-col'
export const QM_NOTE =
  'text-(length:--d-caption-fs) leading-(--d-caption-lh) font-normal text-balance text-ink-muted'
// «Riprendi il gioco» (651-654): the whole width, as tall as a large control (56 on the sheet). On
// the phone on its side Carica · Salva · Riprendi are 48 tall, «Riprendi» keeping its icon
// (bundle.css 2534, 2541, 3053).
export const QM_RESUME_WIDE =
  'h-auto min-h-(--d-ctl-lg) w-full in-data-qm-row:min-h-12 in-data-qm-row:gap-1.5 in-data-qm-row:px-2 in-data-qm-row:whitespace-nowrap'

// The pages (702-718): on the phone, upright and on its side, one row of three or four vertical
// cards (`row`, bundle.css 2940-2947, 3049-3051, 3073-3077: icon and arrow on top, the title below,
// wrapping and balanced, the value as a line under it; 72 tall with four, 60 with three, 8 apart);
// in the side panel rows on one column (`list`). Each on the tonal veil. Four cards: 8 / 6 at the
// sides (the drawer's), so «Schermi e immagine» keeps two lines on a 360 phone.
export const qmPagesVariants = cva('grid gap-2 *:rounded-(--d-r-field) *:bg-tonal', {
  variants: {
    layout: {
      row: [
        'grid-flow-col auto-cols-fr',
        '*:grid *:min-h-qm-page-card-3 *:grid-cols-qm-page-card *:grid-rows-qm-page-card *:content-start *:items-center *:gap-0.5 *:px-2.5 *:py-1.5',
        'has-[>:nth-child(4)]:*:min-h-qm-page-card has-[>:nth-child(4)]:*:gap-1 has-[>:nth-child(4)]:*:py-2 has-[>:nth-child(4)]:*:pl-2 has-[>:nth-child(4)]:*:pr-1.5',
        'item-lead:col-start-1 item-lead:row-start-1',
        'item-trail:col-start-2 item-trail:row-start-1 item-trail:justify-self-end',
        'item-text:col-span-2 item-text:row-start-2 item-text:self-start',
        // The title's own leading and weight (ITEM_TITLE's utilities set them on the element, and
        // the size's would lose to them), wrapping whole, never cut (2947, 3075).
        'item-title:text-qm-page item-title:leading-(--text-qm-page--line-height) item-title:font-medium item-title:overflow-visible item-title:text-clip item-title:whitespace-normal item-title:text-balance',
        'item-sub:text-caption item-lead:*:size-5',
        'has-[>:nth-child(4)]:item-trail:*:size-icon-sm',
      ],
      list: 'grid-cols-1 *:min-h-(--d-ctl-lg) tv:*:min-h-16 tv:*:py-3',
    },
  },
  defaultVariants: { layout: 'list' },
})
export type QmPagesLayout = 'row' | 'list'

// A row with a Segmented has it under its name, at the menu's whole width, the options sharing it
// (every row of the frames a06-023 is `ed-setting--under`; bundle.css 2615-2616): beside the name it
// overflows the panel.
const QM_SEG_ROW = [
  '*:has-data-seg:flex-col *:has-data-seg:items-stretch',
  '*:has-data-seg:setting-text:self-stretch',
  '*:has-data-seg:setting-control:max-w-none',
  '*:has-data-seg:setting-control:*:flex *:has-data-seg:setting-control:*:w-full',
  '*:has-data-seg:setting-control:*:*:flex-1',
].join(' ')

// A page's rows (727-730): SettingRows with no list ground, 20 apart (32 in TV).
// Its rows keep no padding, least height or ground of their own: the menu's padding is theirs
// (bundle.css 2610-2611, `.ed-qm__rows > .ed-setting`).
export const QM_ROWS = `flex flex-col gap-(--qm-rows-gap) *:data-[slot=ed-setting]:min-h-0 *:data-[slot=ed-setting]:p-0 *:data-[slot=ed-setting]:bg-transparent ${QM_SEG_ROW}`
// A block's title in the body (697): `label`, 500, `ink-muted`.
export const QM_BLOCK_TITLE =
  'm-0 text-(length:--d-label-fs) leading-(--d-label-lh) font-medium text-ink-muted'
