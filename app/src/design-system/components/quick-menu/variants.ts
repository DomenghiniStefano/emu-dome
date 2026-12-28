import type { VariantProps } from 'class-variance-authority'
import { cva } from 'class-variance-authority'

// Kit «QuickMenu» (`ed-qm`): the quick menu over the paused game. Drawn only: what it does stays in
// the app's `components/quick-menu/`.

// The panel's forms (the Kit's modifiers).
export const QuickMenuForm = {
  // The panel: 640 on the desktop, the sheet from the bottom on the phone, 1120 in TV.
  Panel: 'panel',
  // `ed-qm--side`: full height on the right edge, the game visible on the left; the phone on its
  // side (300) and «Schermi e immagine» in TV (780).
  Side: 'side',
  // `ed-qm--bottom`: «Schermi e immagine» on the desktop, 1040 wide at the bottom.
  Bottom: 'bottom',
  // `ed-qm--wide`: TV's first level, up to 1600, fitting the screen (with QuickMenuSaves); it
  // scrolls under its foot only when a Banner (E12) makes it taller.
  Wide: 'wide',
  // Ridisegno 2 · 10 (`ed-qm--sheet`): the phone upright, from the bottom, 66 % of the window
  // (`expanded`: all of it less 48), the handle on top; the game stays visible above it.
  Sheet: 'sheet',
  // Ridisegno 2 · 10 (`ed-qm--drawer`): the side panel at the right edge, full height, as wide at
  // every level (420 · 360 on the phone on its side · 760 in TV).
  Drawer: 'drawer',
} as const
export type QuickMenuForm = (typeof QuickMenuForm)[keyof typeof QuickMenuForm]

// What the panel gives what it holds (bundle.css's `.ed-qm …` rules, read by the parts through
// `data-slot`): on the phone the tools before the tiles (1561, 1562); the slots, the quick settings
// and the choice rows keep their height (1342); the Segmented's options stacked on the phone (1010):
// the tick stays on the name's line and the factor wraps under both (the Kit's column put the tick
// above the name), 4 in at the sides so the tick and the name fit a third of the phone, an option
// with no factor growing rather than breaking, the track growing with them;
// the choice rows two per row on the phone (1354). The slots by `data-slots`: under a ChoiceGroup
// `as-child` their `data-slot` is the group's.
const CONTEXT =
  '*:data-slots:flex-none *:data-[slot=ed-qset]:flex-none *:data-[slot=ed-choicerows]:flex-none touch:*:data-[slot=ed-tools]:order-1 touch:*:data-tiles:order-2 touch:seg-opts:h-auto touch:seg-opts:min-h-(--d-ctl) touch:seg-track:h-auto touch:seg-opts:px-1 touch:seg-hinted-opts:flex-wrap touch:seg-opts:content-center touch:seg-opts:gap-0 touch:seg-opts:py-1 touch:seg-opts:leading-stacked touch:**:data-[slot=ed-choicerows]:grid-cols-2'

/** On the phone, what the first level draws right under its tools (the changes «in prova», UX item
 * 39): the tools' order, later in the panel than they are. Not every Banner's: on the other pages
 * a Banner stays at the top. */
export const QM_AFTER_TOOLS = 'touch:order-1'

// Glass over the game, radius 28, no edge, the topmost shadow (995, 1556); 20 between the sections,
// 12 on the phone, 24 in TV (995, 1557, 1254). It scrolls; never taller than the window less its
// margins. On the phone the sheet from the bottom: `surface-high`, radius 28 at the top, the handle
// (1557, 1558).
export const quickMenuVariants = cva(
  `relative flex max-h-(--d-qm-max-h) max-w-full flex-col gap-(--d-qm-gap) overflow-auto rounded-(--d-r-sheet) border-0 pt-(--d-qm-pad-t) px-(--d-qm-pad-x) pb-(--d-qm-pad-b) font-sans text-ink glass-qm touch:rounded-b-none ${CONTEXT}`,
  {
    variants: {
      form: {
        [QuickMenuForm.Panel]:
          'w-(--d-qm-w) touch:before:absolute touch:before:top-2.5 touch:before:left-1/2 touch:before:h-1 touch:before:w-qm-handle touch:before:-translate-x-1/2 touch:before:rounded-full touch:before:bg-outline',
        // On the phone: absolute on the right, no handle, 16 on top, «Riprendi» (the last child)
        // at the foot, the choice rows one per row (1346, 1347, 1355, 1901-1903). In TV: absolute,
        // leaving the ButtonBar's room at its foot, the choice rows two per row (1259, 1349, 1356).
        // Ridisegno 19: it scrolls on the phone and in TV (bundle.css has `overflow:hidden`, which
        // leaves a long level out of reach by touch or wheel; the Kit README's TV rule says the panel
        // scrolls).
        // Ridisegno 25f: in TV the foot's ground goes on down to the panel's end (the ButtonBar's
        // room), so what scrolls under the foot never shows below it, behind the keys.
        [QuickMenuForm.Side]:
          'h-full max-h-none w-(--d-qm-side-w) touch:absolute touch:inset-y-0 touch:right-0 touch:z-overlay touch:h-auto touch:overflow-y-auto touch:touch-pan-y touch:overscroll-contain touch:pt-4 touch:*:last:order-3 touch:*:last:mt-auto touch:**:data-[slot=ed-choicerows]:grid-cols-1 tv:absolute tv:inset-y-0 tv:right-0 tv:z-overlay tv:h-auto tv:overflow-y-auto tv:pb-qm-side-tv tv:**:data-[slot=ed-choicerows]:grid-cols-2 tv:qm-foot:after:absolute tv:qm-foot:after:inset-x-0 tv:qm-foot:after:top-full tv:qm-foot:after:h-(--d-qm-foot-ground) tv:qm-foot:after:bg-inherit',
        // The quick settings and the choice rows four per row (1351, 1357).
        [QuickMenuForm.Bottom]:
          'w-qm-bottom **:data-[slot=ed-qset]:grid-cols-4 **:data-[slot=ed-choicerows]:grid-cols-4',
        // Ridisegno 19 (E12): no `overflow:hidden` (bundle.css 1906, `[data-layout="tv"]
        // .ed-qm--wide{...;overflow:hidden;...}`), which cut the pages off under the foot once the
        // Banner is there; the panel scrolls, as the Kit also says: bundle.css 1341 «QuickMenu · i
        // blocchi del pannello non si schiacciano: scorre il pannello» and the QuickMenu README
        // «TV» line 62 («I blocchi del pannello non si schiacciano: scorre il pannello»).
        [QuickMenuForm.Wide]: 'w-(--d-qm-w) tv:w-qm-wide tv:max-h-full',
        [QuickMenuForm.Sheet]: '',
        [QuickMenuForm.Drawer]: '',
      },
    },
    defaultVariants: { form: QuickMenuForm.Panel },
  },
)
export type QuickMenuVariants = VariantProps<typeof quickMenuVariants>

// The game's name as the head (`ed-dialog__head`, `ed-dialog__title`).
export const QM_HEAD = 'flex items-start gap-(--d-qm-head-gap)'
export const QM_TITLE =
  'm-0 min-w-0 text-(length:--d-heading-fs) leading-(--d-heading-lh) font-medium'

// A section (996, 1028): its title in `subhead` 500 `ink` (1559 over 998), with the Link that goes
// deeper on its right in the caption's size (997, 999).
export const QM_SEC = 'flex min-w-0 flex-col gap-(--d-qm-sec-gap)'
export const QM_SEC_HEAD =
  'flex items-baseline justify-between gap-4 *:data-[slot=ed-link]:text-(length:--d-caption-fs) *:data-[slot=ed-link]:leading-(--d-caption-lh)'
export const QM_SEC_TITLE =
  'm-0 text-(length:--d-subhead-fs) leading-(--d-subhead-lh) font-medium text-ink'

// The actions for the chosen slot: two columns (1001). As tiles (`--tiles`, the phone's first
// level): side by side, on the phone two per row and «Riprendi» under them (1247, 1562); in TV's
// saves one column at the foot (1908).
export const qmActionsVariants = cva('grid gap-2', {
  variants: {
    tiles: {
      false: 'grid-cols-2',
      true: 'grid-flow-col auto-cols-fr touch:grid-flow-row touch:grid-cols-2 touch:auto-cols-auto',
    },
  },
  defaultVariants: { tiles: false },
})
// A tile (1248, 1563-1566): icon on top, the name and «Slot N» under it, radius 20, as tall as a
// tool; on the phone a row 64 tall on the tonal veil; the High a pill 56 tall across both columns.
export const qmTileVariants = cva(
  'h-auto min-h-(--d-tool-h) flex-col items-start justify-between gap-1 rounded-xl py-3 text-left whitespace-normal',
  {
    variants: {
      high: {
        false:
          'touch:min-h-16 touch:flex-row touch:items-center touch:justify-start touch:gap-3 touch:px-4 touch:bg-tonal',
        true: 'touch:col-span-full touch:h-14 touch:min-h-14 touch:flex-row touch:items-center touch:justify-center touch:gap-2 touch:rounded-full touch:p-0',
      },
    },
    defaultVariants: { high: false },
  },
)
export const QM_TILE_TEXTS = 'flex min-w-0 flex-col items-start'
// «Slot N» under a tile's name: the note's size in the tile's colour, a little fainter (1250, 1566).
export const QM_TILE_NOTE =
  'text-(length:--d-caption-fs) leading-(--d-caption-lh) font-normal opacity-tile-note'

// The long tail of a label the phone leaves out («Carica dallo slot 2» → «Carica», 1023).
export const QM_SHORT = 'touch:hidden'
// A speed's multiplier in the Segmented («Veloce 4×»): at the caption's weight, 4 after the name,
// under it on the phone, fainter on the chosen option (1011-1013).
export const QM_HINT =
  'ml-1 font-inherit font-normal tabular-nums touch:ml-0 touch:basis-full touch:text-center in-aria-checked:opacity-hint'

// What just happened, with its way back (1015-1017, 1000): the success icon, the words, a Low that
// undoes it; in the foot, in its middle (1252). Empty (kept mounted, no words yet) it takes no room.
export const QM_STATUS =
  'empty:sr-only m-0 flex flex-wrap items-center gap-x-3 gap-y-1 text-(length:--d-caption-fs) leading-(--d-caption-lh) font-normal *:data-[slot=ed-btn]:ml-(--d-qm-status-pull) *:data-[slot=ed-btn]:text-(length:--d-caption-fs) *:data-[slot=ed-btn]:text-ink in-qm-foot:flex-1 in-qm-foot:justify-center in-qm-foot:text-center'
export const QM_STATUS_ICON = 'icon size-icon-sm text-success'

// The pages: rows on the ink veil, radius 8, as tall as a large control, two per row (one on the
// phone, one when alone) (1005-1007, 1024, 1344).
export const QM_PAGES =
  'grid grid-cols-2 gap-2 touch:grid-cols-1 has-only-child:grid-cols-1 *:min-h-(--d-ctl-lg) *:rounded-sm *:bg-ink-veil'

// The foot, always in sight at the bottom (1008, 1009, 1025, 1256): the panel scrolls under it, so
// it takes the panel's ground; on the phone two equal columns; in TV `surface-high`. The ButtonBar
// in its middle.
export const QM_FOOT =
  'sticky -bottom-(--d-qm-pad-b) z-sticky -mx-(--d-qm-pad-x) -mb-(--d-qm-pad-b) flex items-center gap-3 border-t border-outline-variant bg-inherit px-(--d-qm-pad-x) py-3 touch:grid touch:grid-cols-2 tv:bg-surface-high *:data-[slot=ed-hints]:flex-1 *:data-[slot=ed-hints]:justify-center'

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
        // The older forms draw with quickMenuVariants.
        [QuickMenuForm.Panel]: '',
        [QuickMenuForm.Side]: '',
        [QuickMenuForm.Bottom]: '',
        [QuickMenuForm.Wide]: '',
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
  'relative flex min-h-(--d-ctl-lg) flex-none items-center gap-3 border-b border-transparent px-(--qm-pad) pt-(--qm-pad) pb-1 in-data-[qm=sheet]:pt-0 tv:pt-8 data-scrolled:border-outline-variant'
export const QM_NAME =
  'm-0 min-w-0 flex-1 truncate text-heading font-semibold text-ink tv:text-(length:--d-heading-fs) tv:leading-(--d-heading-lh)'

// The body (616-618): it scrolls, its blocks never shrink, `--qm-gap` between them. `end`: the
// first level leans on the base (the frequent things near «Riprendi»).
export const qmBodyVariants = cva(
  'flex min-h-0 flex-1 flex-col gap-(--qm-gap) overscroll-contain px-(--qm-pad) pt-1 pb-2 *:flex-none',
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
  'absolute bottom-full left-1/2 z-raised mb-2 inline-flex h-7 -translate-x-1/2 cursor-pointer items-center gap-1 rounded-full border-0 bg-surface-highest pr-3 pl-2 text-(length:--d-caption-fs) font-medium whitespace-nowrap text-ink shadow-md qm-outcome-shown:invisible tv:mb-4 tv:h-12 tv:pr-5 tv:pl-4'
export const QM_CUE_ICON = 'icon size-icon-sm tv:size-7'

// The base (646-668): 8 between its rows, the line above it, the system's bar under the sheet.
export const qmBaseVariants = cva(
  'relative flex flex-none flex-col gap-2 border-t border-outline-variant bg-inherit px-(--qm-pad) pt-3 pb-[calc(var(--qm-pad)+var(--safe-b))] tv:gap-4 tv:pt-5 tv:pb-10 *:data-[slot=ed-hints]:justify-center',
  {
    variants: {
      // The phone on its side: Carica · Salva · Riprendi on one row, what comes before over it.
      row: {
        true: 'grid grid-cols-qm-base-row gap-1.5 *:col-span-full qm-actions:contents *:data-qm-resume:col-span-1',
        false: '',
      },
    },
    defaultVariants: { row: false },
  },
)

// Carica · Salva (657-663): two equal columns; each a Medium with the slot in its note.
export const QM_BASE_ACTIONS = 'grid grid-cols-2 gap-2 tv:gap-4'
export const QM_ACTION =
  'h-auto min-h-(--d-ctl-lg) justify-start gap-3 rounded-(--d-r-field) py-1.5 text-left tv:px-6 in-data-qm-row:px-2 in-data-qm-row:[&>svg]:hidden'
export const QM_ACTION_TEXTS = 'flex min-w-0 flex-1 flex-col'
export const QM_NOTE =
  'text-(length:--d-caption-fs) leading-(--d-caption-lh) font-normal text-balance text-ink-muted'
// «Riprendi il gioco» (651-654): the whole width, as tall as a large control (56 on the sheet).
export const QM_RESUME_WIDE =
  'h-auto min-h-(--d-ctl-lg) w-full in-data-qm-row:px-2 in-data-qm-row:whitespace-nowrap in-data-qm-row:[&>svg]:hidden'

// The pages (702-718): on the phone, upright and on its side, one row of three or four vertical
// cards (`row`, bundle.css 2940-2947, 3049-3051, 3073-3077: icon and arrow on top, the title below,
// wrapping and balanced, the value as a line under it; 72 tall with four, 60 with three, 8 apart);
// in the side panel rows on one column (`list`). Each on the tonal veil.
export const qmPagesVariants = cva('grid gap-2 *:rounded-(--d-r-field) *:bg-tonal', {
  variants: {
    layout: {
      row: [
        'grid-flow-col auto-cols-fr',
        '*:grid *:min-h-qm-page-card-3 *:grid-cols-qm-page-card *:grid-rows-qm-page-card *:content-start *:items-center *:gap-0.5 *:px-2.5 *:py-1.5',
        'has-[>:nth-child(4)]:*:min-h-qm-page-card has-[>:nth-child(4)]:*:gap-1 has-[>:nth-child(4)]:*:p-2 has-[>:nth-child(4)]:*:pl-2.5',
        '**:data-[slot=ed-item__lead]:col-start-1 **:data-[slot=ed-item__lead]:row-start-1',
        '**:data-[slot=ed-item__trail]:col-start-2 **:data-[slot=ed-item__trail]:row-start-1 **:data-[slot=ed-item__trail]:justify-self-end',
        '**:data-[slot=ed-item__text]:col-span-2 **:data-[slot=ed-item__text]:row-start-2 **:data-[slot=ed-item__text]:self-start',
        '**:data-[slot=ed-item__title]:text-qm-page **:data-[slot=ed-item__title]:whitespace-normal **:data-[slot=ed-item__title]:text-balance',
        '**:data-[slot=ed-item__sub]:text-caption **:data-[slot=ed-item__lead]:*:size-5',
        'has-[>:nth-child(4)]:**:data-[slot=ed-item__trail]:*:size-icon-sm',
      ],
      list: 'grid-cols-1 *:min-h-(--d-ctl-lg) tv:*:min-h-16 tv:*:py-3',
    },
  },
  defaultVariants: { layout: 'list' },
})
export type QmPagesLayout = 'row' | 'list'

// A page's rows (727-730): SettingRows with no list ground, 20 apart (32 in TV).
export const QM_ROWS = 'flex flex-col gap-5 tv:gap-8'
// A block's title in the body (697): `label`, 500, `ink-muted`.
export const QM_BLOCK_TITLE =
  'm-0 text-(length:--d-label-fs) leading-(--d-label-lh) font-medium text-ink-muted'
