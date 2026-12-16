import type { VariantProps } from 'class-variance-authority'
import { cva } from 'class-variance-authority'

// Kit «GameCover» (DS v2, v2.1): a game's cover, 4:5, everywhere a game is shown. The picture
// fills it; without one, the generated cover: the game's colour at a fixed lightness and its mark
// in Geist Pixel at a whole cell (one letter from 45 px, two initials from 140 px, none under).
// Decorative (`aria-hidden`): the name is always beside it, or in the link that holds it.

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
        [CoverSize.Row]: 'w-12 rounded-(--d-cover-r-row)',
        [CoverSize.List]: 'w-12 rounded-(--d-cover-r-row)',
        [CoverSize.Thumb]: 'w-(--d-cover-thumb) rounded-(--d-cover-r-thumb)',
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
/** The name, only where no name is beside the cover; gone under 80 px. */
export const COVER_TITLE = 'cover-title cover-tiny:hidden'
/** The state badges at the top, on the glass; gone under 80 px. */
export const COVER_BADGES = 'cover-badges cover-tiny:hidden'

// The mark, tone on tone (`--cover-mark`), at a whole cell of Geist Pixel; TV's details a cell
// larger. One letter (`--one`) from 45 to 139 px, two initials (`--two`) from 140.
export const CoverMono = { One: 'one', Two: 'two' } as const
export type CoverMono = (typeof CoverMono)[keyof typeof CoverMono]
export const coverMonoVariants = cva(
  'pointer-events-none absolute inset-0 hidden place-items-center font-pixel leading-none font-normal text-(--cover-mark) select-none',
  {
    variants: {
      mono: { [CoverMono.One]: 'cover-one:grid', [CoverMono.Two]: 'cover-two:grid' },
      hero: {
        true: 'text-(length:--d-cover-mono-hero)',
        false: 'text-(length:--d-cover-mono)',
      },
    },
    defaultVariants: { mono: CoverMono.One, hero: false },
  },
)
