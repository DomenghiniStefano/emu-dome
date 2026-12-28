import type { VariantProps } from 'class-variance-authority'
import { cva } from 'class-variance-authority'

// How many tools share a row (Kit «ToolTiles», «Colonne»).
export const ToolTilesColumns = {
  // As many as fit, columns of at least 120 · 72 · 200 (bundle.css 1068).
  Auto: 'auto',
  // Nintendo DS and 3DS: six tools in two rows (`ed-tools--3`).
  Three: '3',
  // Game Boy and Game Boy Advance: four tools (`ed-tools--4`).
  Four: '4',
  // A row of five: the phone's first level with «Riavvolgi», the TV's low row (`ed-tools--5`).
  Five: '5',
  // Ridisegno 2 · 10: the quick menu's one row of equal tiles, 3 to 5 (bundle-aggiunte 720, 724).
  Row: 'row',
} as const
export type ToolTilesColumns = (typeof ToolTilesColumns)[keyof typeof ToolTilesColumns]

// The grid, 8 apart, 16 in TV (1035). `low` (`ed-tools--low`, the TV quick menu): the tiles two
// thirds as tall with the icon on the left (1262).
export const toolTilesVariants = cva('group/tools grid gap-(--d-tools-gap)', {
  variants: {
    columns: {
      [ToolTilesColumns.Auto]: 'grid-cols-tools',
      [ToolTilesColumns.Three]: 'grid-cols-3',
      [ToolTilesColumns.Four]: 'grid-cols-4',
      [ToolTilesColumns.Five]: 'grid-cols-5',
      [ToolTilesColumns.Row]:
        'grid-flow-col auto-cols-fr tv:has-[>:nth-child(5)]:grid-flow-row tv:has-[>:nth-child(5)]:grid-cols-3',
    },
  },
  defaultVariants: { columns: ToolTilesColumns.Auto },
})
export type ToolTilesVariants = VariantProps<typeof toolTilesVariants>

// A tool: icon over the name, the caption's size at the label's weight, centred, on the tonal veil
// with radius 20 (1070, 1567), 64 · 72 · 120 tall. Under a pointer the ink veil, never while on or
// unavailable (1072); a press gives `scale-press` (1073). On (`aria-pressed`): `selected` and the
// status dot in `selected-mark` top right, never colour alone (1611, 1620). Unavailable: faded, no
// press (1077).
// In the quick menu's row (`Row`, bundle.css 2602-2606, 3063-3064, 3076, 3087-3091): 56 tall on the
// computer, 72 on the phone (as the page cards beside them); in TV the icon beside the name, as tall
// as a control, three per row from five tools. On, the tile keeps its neutral veil and the dot is
// the accent, 10 at 8 (12 in TV), with a thin `accent-text` ring in the light theme.
const ROW =
  'group-data-row/tools:min-h-14 group-data-row/tools:touch:min-h-qm-page-card group-data-row/tools:touch:py-2 group-data-row/tools:tv:min-h-(--d-ctl) group-data-row/tools:tv:flex-row group-data-row/tools:tv:gap-3 group-data-row/tools:tv:px-4 group-data-row/tools:tv:whitespace-nowrap group-data-row/tools:aria-pressed:bg-tonal group-data-row/tools:aria-pressed:text-ink group-data-row/tools:aria-pressed:before:top-2 group-data-row/tools:aria-pressed:before:right-2 group-data-row/tools:aria-pressed:before:size-2.5 group-data-row/tools:aria-pressed:before:bg-accent group-data-row/tools:aria-pressed:light:before:inset-ring-(length:--border-width-check) group-data-row/tools:aria-pressed:light:before:inset-ring-accent-text group-data-row/tools:aria-pressed:tv:before:size-3'
export const TOOL_TILE = `relative flex min-h-(--d-tool-h) cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-0 bg-tonal p-2 text-center font-sans text-(length:--d-caption-fs) leading-(--d-caption-lh) font-medium text-ink motion-ok:transition-button motion-ok:not-aria-disabled:active:scale-(--scale-press) not-aria-disabled:not-aria-pressed:pointer-hover:bg-veil aria-pressed:bg-selected aria-pressed:text-on-selected aria-pressed:before:absolute aria-pressed:before:top-1.5 aria-pressed:before:right-1.5 aria-pressed:before:size-4 aria-pressed:before:rounded-full aria-pressed:before:bg-selected-mark aria-disabled:cursor-not-allowed aria-disabled:opacity-disabled group-data-low/tools:min-h-(--d-tool-low-h) group-data-low/tools:flex-row group-data-low/tools:justify-start group-data-low/tools:gap-3 group-data-low/tools:px-4 group-data-low/tools:text-left ${ROW}`
export const TOOL_ICON = 'icon size-(--d-icon-solo)'
// Why a tool is unavailable, under the grid (`ed-qm__note`, 1003): caption, `ink-muted`.
export const TOOL_NOTE =
  'm-0 text-(length:--d-caption-fs) leading-(--d-caption-lh) font-normal text-ink-muted'
