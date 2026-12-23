// The sizes the screens not redone yet ask a game's cover (GameCover.vue) at; GameCover.vue maps
// each to the Kit's GameCover size.
export const CoverSize = {
  // As wide as its cell (the library's grid, the cover picker's choices).
  Fill: 'fill',
  // One of the cover picker's choices: the name written on it.
  Choice: 'choice',
  // As wide as its cell in the phone's compact grid (#29).
  Compact: 'compact',
  // A list row's thumbnail (Saves, a game in the list).
  Thumb: 'thumb',
  // A row of the library's list (#29).
  ListRow: 'listRow',
  // A thumbnail beside a title (Saves, the game's panel; the game details' looks).
  Row: 'row',
  // A small cover in a row of a few (first run S06 «Pronto»).
  Small: 'small',
  // The game details' big cover.
  Hero: 'hero',
  // TV mode (#30): a shelf's cover; the focused game's big cover on top.
  Shelf: 'shelf',
  TvHero: 'tvHero',
} as const
export type CoverSize = (typeof CoverSize)[keyof typeof CoverSize]
