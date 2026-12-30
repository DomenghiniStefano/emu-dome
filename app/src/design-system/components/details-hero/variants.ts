import { cva } from 'class-variance-authority'

// Kit «DetailsHero» (DS v2, v2.1): the head of a game's details (what it is, how long you played,
// the way back in), the Library's head in TV, and the scenes that open and close a game. It is the
// Scene: the haze of the cover's colours behind it (not on the phone, nor in Nero or with less
// transparency: `haze-opacity`), its Medium buttons on the plain tonal veil (`Surface.Hero`).

// Its form (Kit `ed-hero--game`, `ed-hero--center`).
export const HeroForm = {
  // The details' head: back link, cover, console, name, time, actions.
  Plain: 'plain',
  // The phone's band in the game's light (`--game`): the game's colour at a fixed lightness from
  // the top bar down, closed at the foot with radius 28; the actions after it, outside. In Chiaro
  // `surface`. On the desktop and in TV it changes nothing but where the actions go: the phone's.
  Game: 'game',
  // The scenes that open and close a game (`--center`): the content in the middle, 16 apart, no
  // way back and no actions; the state and a Progress in the default slot.
  Center: 'center',
} as const
export type HeroForm = (typeof HeroForm)[keyof typeof HeroForm]

// Never shrunk by a column that scrolls (the TV Library: a shelf made the page scroll and the head
// fell to 108, cutting the cover and hiding the name). On the computer 32 between the bar and the
// head (DS.md «DetailsHero», bundle.css `.ed-hero:not([data-density=touch] *, …)`).
export const heroVariants = cva(
  'relative isolate flex shrink-0 flex-col overflow-hidden bg-bg px-layout-margin pt-8 pb-6 font-sans text-ink touch:px-layout-margin-touch tv:px-layout-margin-tv tv:pt-layout-margin-y-tv tv:pb-(--d-hero-pb)',
  {
    // cva does not merge: a property a form changes is written in each form, never in the base
    // (two classes of one variant and one property both apply, the stylesheet's order decides).
    variants: {
      form: {
        [HeroForm.Plain]: 'gap-(--d-hero-gap) touch:pt-2 touch:pb-4',
        // The phone's band: 20 above (the frames' own, a03-000 …), 24 below (bundle.css `.ed-hero--game`).
        [HeroForm.Game]:
          'gap-(--d-hero-gap) touch:rounded-b-2xl touch:bg-(--game-card) touch:pt-5 touch:pb-6 light:touch:bg-surface',
        // 16 apart in every density (README «Al centro»).
        [HeroForm.Center]: 'items-center justify-center gap-4 text-center touch:pt-2 touch:pb-4',
      },
    },
    defaultVariants: { form: HeroForm.Plain },
  },
)

/** `compact` in TV, the Library's head: the frame draws it as a plain section (a02-007), no page
 * margins of its own (the page has them), no ground, nothing clipping the buttons' focus ring. */
export const HERO_BARE = 'tv:overflow-visible tv:bg-transparent tv:p-0'
export const HERO_BARE_HAZE = 'tv:hidden'
/** The haze behind the head (`.ed-hero::before`): none on the phone. */
export const HERO_HAZE = 'haze-hero touch:hidden'
/** Cover and text side by side, at their foot; on the phone the cover at the top beside the name,
 * the actions under both. */
export const HERO_MAIN =
  'flex items-end gap-(--d-hero-main-gap) touch:grid touch:grid-cols-(--media-cols) touch:content-start touch:items-start touch:gap-x-4 touch:gap-y-1'
export const HERO_COVER = 'touch:row-span-3'
export const HERO_TEXT = 'flex min-w-0 flex-1 flex-col gap-1 touch:contents'
/** The console's full name, `subhead` 500 in `ink-muted` (`ink` in Chiaro). */
export const HERO_CONSOLE =
  'm-0 text-(length:--d-subhead-fs) leading-(--d-subhead-lh) font-medium text-ink-muted light:text-ink touch:col-start-2'
/** The name, never cut (the one place it is read whole): `display` 500, balanced, about 28
 * characters a line; the phone's `title` size. */
export const heroTitleVariants = cva(
  'm-0 max-w-(--hero-title-max) text-display text-balance touch:col-start-2 touch:text-(length:--text-title-touch) touch:leading-(--text-title-touch--line-height) touch:tracking-hero-touch tv:text-display-tv',
  {
    variants: { missing: { true: 'text-ink-muted', false: '' } },
    defaultVariants: { missing: false },
  },
)
/** The time played, `body` in `ink-muted` (`ink` in Chiaro). */
export const HERO_META =
  'm-0 text-(length:--d-body-fs) leading-(--d-body-lh) font-normal text-ink-muted light:text-ink tv:font-book touch:col-start-2'
export const HeroActionsPlace = {
  /** In the head, at every density. */
  Head: 'head',
  /** In the head, except on the phone (the Game form). */
  HeadWide: 'head-wide',
  /** After the phone's band, on the phone only (the Game form). */
  Band: 'band',
} as const
export type HeroActionsPlace = (typeof HeroActionsPlace)[keyof typeof HeroActionsPlace]
/** «Riprendi», the favourites, «…», all Large; on the phone «Riprendi» wide and the two icons. */
export const heroActionsVariants = cva(
  'flex-wrap items-center gap-(--d-hero-actions-gap) touch:col-span-full touch:grid-cols-(--hero-actions)',
  {
    variants: {
      // Where the row is drawn. The Game form draws it twice, in the head and after the phone's
      // band, and CSS shows one per density (`display: none` keeps the other out of the focus
      // order): a screen that grows past the phone, or TV coming on, keeps its actions in the head.
      place: {
        [HeroActionsPlace.Head]: 'mt-(--d-hero-actions-mt) flex touch:grid',
        [HeroActionsPlace.HeadWide]: 'mt-(--d-hero-actions-mt) flex touch:hidden',
        // After the band, at the page's margins (bundle.css `.ed-hero--game + .ed-hero__actions`).
        [HeroActionsPlace.Band]: 'hidden touch:grid touch:px-layout-margin-touch touch:pt-4',
      },
    },
    defaultVariants: { place: HeroActionsPlace.Head },
  },
)
/** The favourites: on the phone the heart alone, its words kept for a screen reader. */
export const HERO_FAV = 'touch:w-(--d-ctl) touch:justify-center touch:px-0'
export const HERO_FAV_TEXT = 'touch:sr-only'
export const HERO_WARNING = 'mt-1 touch:col-span-full'
