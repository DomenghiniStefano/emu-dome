import type { VariantProps } from 'class-variance-authority'
import { cva } from 'class-variance-authority'

// Kit «GameCover» (DS v2, v2.1): a game's cover, 4:5, everywhere a game is shown. The picture
// fills it; without one, the generated cover (as the Kit's preview renders it, UX item 46): the
// game's colour at a fixed lightness, its name at the foot and its console's Badge at the top; under
// 80 px, where name and badge do not fit, its initial in Geist Pixel at a whole cell (from 45 px).
// Decorative (`aria-hidden`): the name is always beside it too, or in the link that holds it.

// Its width (Kit «Misure»): a size of its own, or the column it sits in.
export const CoverSize = {
  // The column of its container (the CoverTile's, an image choice's).
  Fill: 'fill',
  // The game's details (`--hero`): 192 · 112 · 280.
  Hero: 'hero',
  // The Library's head in TV (`--hero-compact`): 200, the «Continua a giocare» row under it.
  HeroCompact: 'hero-compact',
  // Small (`--small`): 96 · 80 · 168.
  Small: 'small',
  // A row (`--row`) and a list's row (`--list`, a GameRow): 48.
  Row: 'row',
  List: 'list',
  // A thumbnail (`--thumb`, the Saves' list): 32 · 32 · 56.
  Thumb: 'thumb',
} as const
export type CoverSize = (typeof CoverSize)[keyof typeof CoverSize]

// Why a game cannot be played now (Kit «Non disponibile»): the cover dims, the component that
// holds it says why, after the warning triangle.
export const GameMissing = {
  // The folder is not reachable (a disk or a card not there): «Cartella non raggiungibile».
  Folder: 'folder',
  // The game's file is gone from its folder (the details): what to do.
  File: 'file',
} as const
export type GameMissing = (typeof GameMissing)[keyof typeof GameMissing]

// A small cover's mark keeps to the cell that fits it in every density.
const MONO_ROW = '[--d-cover-mono:var(--d-cover-mono-row)]'

// The game's colour in the field (`--cover-field`) and the mark (`--cover-mark`), set by the cover
// (gameCover.ts). Not reachable (`is-missing`) or only on Google Drive (`is-remote`): at
// `opacity-muted`, still read; in Chiaro a missing one goes grey and opaque instead, so the light
// ground does not wash it out. Inside a list row it casts no shadow (it never does in v2).
export const coverVariants = cva(
  'relative @container block flex-none aspect-4/5 overflow-hidden bg-(--cover-field) font-sans text-on-cover cover-edge',
  {
    variants: {
      size: {
        [CoverSize.Fill]: 'w-full rounded-(--d-cover-r)',
        [CoverSize.Hero]: 'w-(--d-cover-hero) rounded-lg',
        [CoverSize.HeroCompact]: 'w-(--d-cover-hero-compact) rounded-lg',
        [CoverSize.Small]: 'w-(--d-cover-small) rounded-(--d-cover-r)',
        [CoverSize.Row]: `w-12 rounded-(--d-cover-r-row) ${MONO_ROW}`,
        [CoverSize.List]: `w-12 rounded-(--d-cover-r-row) ${MONO_ROW}`,
        [CoverSize.Thumb]: `w-(--d-cover-thumb) rounded-(--d-cover-r-thumb) ${MONO_ROW}`,
      },
      faded: {
        none: '',
        missing: 'opacity-muted light:opacity-muted-light light:grayscale',
        remote: 'opacity-muted',
      },
    },
    defaultVariants: { size: CoverSize.Fill, faded: 'none' },
  },
)
export type CoverVariants = VariantProps<typeof coverVariants>

/** The user's picture: it fills the cover. */
export const COVER_IMAGE = 'absolute inset-0 size-full object-cover'
/** A ROM's icon: whole pixels, a little above the middle. */
export const COVER_ICON = 'cover-icon'
/** The name (a generated cover's, or an icon's where no name is beside it); gone under 80 px, and
 * while a CoverTile shows its actions over the cover (bundle.css `.ed-tile:is(:hover,
 * :focus-within) .ed-cover__title{opacity:0}`). */
export const COVER_TITLE =
  'cover-title cover-tiny:hidden group-hover/tile:opacity-0 group-focus-within/tile:opacity-0'
/** The console's and the state badges at the top, on the glass; gone under 80 px. */
export const COVER_BADGES = 'cover-badges cover-tiny:hidden'

/** The mark, tone on tone (`--cover-mark`): the initial at a whole cell of Geist Pixel, only from 45
 * to 79 px (`.ed-cover__mono--one`), where the name does not fit. */
export const COVER_MONO =
  'pointer-events-none absolute inset-0 hidden place-items-center font-pixel text-(length:--d-cover-mono) leading-none font-normal text-(--cover-mark) select-none cover-tiny:cover-one:grid'
