import type { VariantProps } from 'class-variance-authority'
import { cva } from 'class-variance-authority'

// Kit «AppShell» (`.ed-shell`, bundle.css 1162-1187, 1365-1374, 1491-1493, 1816-1817, 1859,
// 1884-1885): the app's frame outside the game. It does not scroll: the page does. The bars
// carry no edge and no ground of their own (v2): they lie on the shell's `bg`.

// The frame: on the desktop the side bar down the whole height beside the top bar (52) and the
// page; on the phone the bar, the page and the section bar in rows (on its side `rail`: the
// section column on the left beside the bar and the page); in TV the head, the page and the keys'
// bar in rows. In TV the haze lies under all of it, so the frame is its stacking context.
export const appShellVariants = cva(
  'grid min-h-0 overflow-hidden bg-bg font-sans text-ink grid-cols-shell grid-rows-shell tv:relative tv:isolate tv:grid-cols-shell-one tv:grid-rows-shell-stack',
  {
    variants: {
      // `ed-shell--rail`: the phone on its side.
      rail: {
        true: 'touch:grid-rows-shell-rail',
        false: 'touch:grid-cols-shell-one touch:grid-rows-shell-stack',
      },
    },
    defaultVariants: { rail: false },
  },
)
export type AppShellVariants = VariantProps<typeof appShellVariants>

// The Navigation's place: down the whole height (the desktop, the phone on its side), the last row
// (the phone upright), the head's middle column (TV).
export const shellNavVariants = cva('flex tv:col-start-2 tv:row-auto', {
  variants: {
    rail: { true: 'row-span-full', false: 'row-span-full touch:row-auto' },
  },
  defaultVariants: { rail: false },
})

// The top bar (`ed-shell__bar`): desktop the search in the middle and the bell at the end (with an
// end, three columns, the middle one centred); phone 60 tall (title, a page action, the lens, the
// bell), 8 above, the margin on the left; TV the head, 60 from the top on the TV margins, the tabs
// in the middle and the controller at the end.
export const shellBarVariants = cva(
  'min-w-0 items-center justify-center gap-(--d-shell-bar-gap) px-3 touch:min-h-shell-bar-touch touch:justify-between touch:pt-2 touch:pr-1 touch:pl-layout-margin-touch tv:grid tv:grid-cols-shell-bar tv:px-layout-margin-tv tv:pt-layout-margin-y-tv',
  {
    variants: {
      end: { true: 'grid grid-cols-shell-bar touch:flex', false: 'flex' },
      // `ed-shell__bar--game` (the phone, under DetailsHero's Scene): the game's colour at a fixed
      // lightness; in Chiaro the plain `surface`.
      game: {
        true: 'touch:bg-game-card touch:in-data-[theme=light]:bg-surface',
        false: '',
      },
    },
    defaultVariants: { end: false, game: false },
  },
)

// The phone's title of the page (`ed-page__title` in the bar): the page's `title`, cut with dots
// when it does not fit; shown on the phone only.
export const SHELL_TITLE =
  'm-0 hidden min-w-0 flex-1 truncate text-(length:--d-title-fs) leading-(--d-title-lh) font-semibold tracking-title touch:block'
// The phone's back on its side (`ed-shell__back`), pulled to 4 from the edge.
export const SHELL_BACK = 'flex-none touch:-ml-3'
// The bell and what goes with it, at the far right; in TV the controller's name before the bell.
export const SHELL_END = 'col-start-3 flex items-center justify-self-end tv:gap-(--d-shell-bar-gap)'
// TV: the controller connected, its icon and name (`ed-shell__device`, caption at 500).
export const SHELL_DEVICE =
  'hidden items-center gap-(--d-shell-device-gap) text-(length:--d-caption-fs) leading-(--d-caption-lh) font-medium whitespace-nowrap text-ink-muted tv:inline-flex'
export const SHELL_DEVICE_ICON = 'icon size-(--d-icon)'

// The content (`ed-shell__main`): it scrolls the page; the stacking context of the haze on the
// desktop (in TV the frame is).
export const SHELL_MAIN =
  'relative isolate flex min-h-0 min-w-0 flex-col overflow-auto tv:static tv:isolation-auto'
// The haze (`ed-haze`, Kit README «L'idea»): two or three soft spots of the cover in front at
// `haze-opacity`, behind the page, changing in `duration-ambient`; none in Nero and with «Riduci la
// trasparenza» (tokens/opacity.css), none on the phone (graphite there).
export const SHELL_HAZE =
  'pointer-events-none absolute inset-0 z-haze haze touch:hidden motion-ok:haze-ambient'
// TV: the keys' bar 60 from the bottom.
export const SHELL_HINTS = 'tv:mb-layout-margin-y-tv'
