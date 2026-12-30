import type { VariantProps } from 'class-variance-authority'
import { cva } from 'class-variance-authority'

// Kit «AppShell» (`.ed-shell`, bundle.css 1162-1187, 1365-1374, 1491-1493, 1816-1817, 1859,
// 1884-1885): the app's frame outside the game. It does not scroll: the page does. The bars
// carry no edge and no ground of their own (v2): they lie on the shell's `bg`.

/** Which side of the phone on its side the frame keeps clear of the notch itself (no column). */
export const ShellNotch = { None: 'none', Start: 'start', End: 'end' } as const
export type ShellNotch = (typeof ShellNotch)[keyof typeof ShellNotch]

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
      // Ridisegno 2 · 05: on its side with the camera on the right, the column at the end (the
      // package's left column mirrored). Only with `rail`.
      end: { true: 'touch:grid-cols-shell-end', false: '' },
      // Ridisegno 2 · 05: on its side with no column drawn (an inner page, a game's details), the
      // notch's side kept clear by the frame, the column's inset (`safe-*-touch`).
      notch: {
        [ShellNotch.None]: '',
        [ShellNotch.Start]: 'touch:pl-safe-left-touch',
        [ShellNotch.End]: 'touch:pr-safe-right-touch',
      },
    },
    defaultVariants: { rail: false, end: false, notch: ShellNotch.None },
  },
)
export type AppShellVariants = VariantProps<typeof appShellVariants>

// The Navigation's place: down the whole height (the desktop, the phone on its side), the last row
// (the phone upright), the head's middle column (TV).
export const shellNavVariants = cva('flex tv:col-start-2 tv:row-auto', {
  variants: {
    rail: { true: 'row-span-full', false: 'row-span-full touch:row-auto' },
    // Ridisegno 2 · 05: the column at the end (`end` of the frame): the second column.
    end: { true: 'touch:col-start-2', false: '' },
  },
  defaultVariants: { rail: false, end: false },
})

// The top bar (`ed-shell__bar`): desktop the search in the middle and the bell at the end (with an
// end, three columns, the middle one centred); phone 60 tall (title, a page action, the lens, the
// bell), 8 above, the margin on the left, the system's top inset its own padding (its ground runs
// under the status bar, `--d-shell-bar-pt`); TV the head, 60 from the top on the TV margins, the tabs
// in the middle and the controller at the end.
export const shellBarVariants = cva(
  'min-w-0 items-center justify-center gap-(--d-shell-bar-gap) px-3 touch:min-h-(--d-shell-bar-min-h) touch:justify-between touch:motion-ok:transition-colors touch:motion-ok:duration-panel touch:motion-ok:ease-out touch:pt-(--d-shell-bar-pt) touch:pr-1 touch:pl-layout-margin-touch tv:grid tv:grid-cols-shell-bar tv:px-layout-margin-tv tv:pt-layout-margin-y-tv',
  {
    variants: {
      end: { true: 'grid grid-cols-shell-bar touch:flex', false: 'flex' },
      // `ed-shell__bar--game` (the phone, under DetailsHero's Scene): the game's colour at a fixed
      // lightness; in Chiaro the plain `surface`. Ridisegno 2 · 05: that bar holds the «Libreria»
      // pill, so 12 from the left on the phone (bundle.css 1937, `:has(> .ed-btn--back)`); through
      // `cn()`, it re-sets the bar's margin. The pill keeps its own width at the start, in the
      // desktop's grid at the page's margin, 32 with the bar's 12 (bundle.css 1936, 2263). Its
      // ground fades in and out (the base's `transition-colors`) while the details' page moves in
      // or out under it, so the band does not jump to the game's colour over the page before.
      game: {
        true: 'touch:bg-game-card touch:in-data-[theme=light]:bg-surface touch:pl-3 [&>button]:mr-auto [&>button]:ml-5 [&>button]:justify-self-start touch:[&>button]:ml-0',
        false: '',
      },
      // Ridisegno 2 · 02: an inner page on the phone (`ed-shell__bar ed-appbar`, bundle.css 1902-1903):
      // one row from the left, the way back, the title, the actions at the end; 12 from the left,
      // 8 from the right, 12 between. Passed through `cn()`: it re-sets the bar's own values.
      appbar: {
        true: 'touch:flex touch:justify-start touch:gap-3 touch:pr-2 touch:pl-3',
        false: '',
      },
    },
    defaultVariants: { end: false, game: false, appbar: false },
  },
)

// The phone's title of the page (`ed-page__title` in the bar): the page's `title`, cut with dots
// when it does not fit, 8 short of the first icon after it (bundle.css 1943); shown on the phone only.
export const SHELL_TITLE =
  'm-0 hidden min-w-0 flex-1 truncate touch:mr-2 text-(length:--d-title-fs) leading-(--d-title-lh) font-semibold tracking-title touch:block'
// The bell and what goes with it (the Cloud's state first), at the far right, 4 apart (bundle.css
// 2313); in TV the Cloud's label then the controller's name, 24 apart (`ed-shell__status`, 2314).
export const SHELL_END = 'col-start-3 flex items-center justify-self-end gap-(--d-shell-end-gap)'
// TV: the controller connected, its icon and name (`ed-shell__device`, caption at 500).
export const SHELL_DEVICE =
  'hidden items-center gap-(--d-shell-device-gap) text-(length:--d-caption-fs) leading-(--d-caption-lh) font-medium whitespace-nowrap text-ink-muted tv:inline-flex'
export const SHELL_DEVICE_ICON = 'icon size-(--d-icon)'

// The content (`ed-shell__main`): it scrolls the page; the stacking context of the haze on the
// desktop (in TV the frame is).
export const shellMainVariants = cva(
  'relative isolate flex min-h-0 min-w-0 flex-col overflow-auto tv:static tv:isolation-auto',
  {
    variants: {
      // Ridisegno 2 · 02: the phone with no section bar (a subpage, bundle.css 2218-2220): the page
      // scrolls to the screen's edge, the safe area is room at its end and its last 24 fade out.
      bare: { true: 'touch:shell-main-bare', false: '' },
    },
    defaultVariants: { bare: false },
  },
)
// The haze (`ed-haze`, Kit README «L'idea»): two or three soft spots of the cover in front at
// `haze-opacity`, behind the page, changing in `duration-ambient`; none in Nero and with «Riduci la
// trasparenza» (tokens/opacity.css), none on the phone (graphite there).
export const SHELL_HAZE =
  'pointer-events-none absolute inset-0 z-haze haze touch:hidden motion-ok:haze-ambient'
// TV: the keys' bar 60 from the bottom.
export const SHELL_HINTS = 'tv:mb-layout-margin-y-tv'

// Ridisegno 2 · 02: the bar of an inner page (`ed-appbar`, bundle.css 1898-1922).
/** The row: the way back, the title, the actions; 8 apart. */
export const APPBAR = 'flex min-w-0 items-center gap-2 font-sans'
/** The title on the back's row, cut with dots: the heading at 600 (the phone 20/26); TV the
 * title's size at 500 (bundle.css 1921). */
export const APPBAR_TITLE =
  'm-0 min-w-0 flex-1 truncate text-(length:--d-heading-fs) leading-(--d-heading-lh) font-semibold text-ink tv:text-(length:--d-title-fs) tv:leading-(--d-title-lh) tv:font-medium'
/** The page's actions at the end of the row, 4 apart. */
export const APPBAR_ACTIONS = 'ml-auto flex flex-none items-center gap-1'
/** The way back: a circle 36 · 44, none in TV, its fills in their cascade (`appbar-back`,
 * utilities.css); on the phone a touch area of 48. */
export const APPBAR_BACK =
  'touch-target inline-grid size-(--d-appbar-back) flex-none cursor-pointer place-items-center rounded-full border-0 p-0 text-ink no-underline appbar-back transition-press motion-ok:active:scale-(--scale-press) tv:hidden'
export const APPBAR_BACK_ICON = 'icon size-(--d-appbar-back-icon)'
