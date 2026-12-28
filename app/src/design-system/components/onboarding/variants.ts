// The first run (DS.md §4 «Onboarding», riferimento/ds/Onboarding.md): its layouts, acts and
// scenes, under the package's words; onboarding.css draws and moves them.
import { WAKE_MS } from '@/design-system/brand/domiWake'

/** The layout: `p` phone upright (scene on top, text under it, the foot fixed), `l` on its side
 * (scene on the left), `d` computer (text on the left, scene on the right); the splash has `t` (TV)
 * too. */
export const OnbForm = { Phone: 'p', Landscape: 'l', Desktop: 'd' } as const
export type OnbForm = (typeof OnbForm)[keyof typeof OnbForm]
export const SplashForm = { ...OnbForm, Tv: 't' } as const
export type SplashForm = (typeof SplashForm)[keyof typeof SplashForm]

/** The presentation: the welcome and three scenes of the app at work (`ed-onb--show`). */
export const ShowScene = {
  Welcome: 'welcome',
  Find: 'find',
  Resume: 'resume',
  Play: 'play',
} as const
export type ShowScene = (typeof ShowScene)[keyof typeof ShowScene]

/** The setup (`ed-onb--setup`): folders, controller, saves, then «Tutto pronto». `Search` is the
 * games search's stage (Scan). */
export const SetupScene = {
  Empty: 'empty',
  Search: 'search',
  Found: 'found',
  None: 'none',
  PadWaiting: 'padWaiting',
  PadConnected: 'padConnected',
  PadTest: 'padTest',
  Saves: 'saves',
  SavesImported: 'savesImported',
  Ready: 'ready',
  ReadyNoGames: 'readyNoGames',
} as const
export type SetupScene = (typeof SetupScene)[keyof typeof SetupScene]
export type OnbScene = ShowScene | SetupScene

/** The setup page each scene belongs to: the root's `cs-pag cs-pag--<page>` (the package's names). */
export const SETUP_PAGE: Record<SetupScene, string> = {
  empty: 'vuota',
  search: 'ricerca',
  found: 'trovati',
  none: 'nessuno',
  padWaiting: 'pad',
  padConnected: 'pad',
  padTest: 'pad',
  saves: 'salva',
  savesImported: 'salva',
  ready: 'pronto',
  readyNoGames: 'pronto',
}

/** The interface's words the presentation's scenes show (the settings' and the library's own,
 * given by the screen from i18n): the library's title, the resume card, the quick menu's rows. */
export interface OnbWords {
  library: string
  resumeFrom: string
  resume: string
  auto: string
  every: string
  sharp: string
  lcd: string
  crt: string
  speed: string
  normal: string
  fast: string
}

/** The splash lasts as long as Domì takes to wake, then the first run (or the library) takes its
 * place; with reduced motion he is already awake and the splash only shows him. */
export const SPLASH_MS = WAKE_MS
export const SPLASH_STILL_MS = 1800
export const BRAND = 'EmuDome'

export const ED_ONB = 'ed-onb'
export const ED_ONB_SCENE = 'ed-onb__scene'
export const ED_ONB_BAR = 'ed-onb__bar'
export const ED_ONB_DOTS = 'ed-onb__dots'
export const ED_ONB_SEGS = 'ed-onb__segs'
export const ED_ONB_CORNER = 'ed-onb__corner'
export const ED_ONB_MAIN = 'ed-onb__main'
export const ED_ONB_BODY = 'ed-onb__body ed-enter-page'
export const ED_ONB_COL = 'ed-onb__col'
export const ED_ONB_FOOT = 'ed-onb__foot'
export const ED_ONB_ACTS = 'ed-onb__acts'
export const ED_SPLASH = 'ed-splash'
export const ED_SCAN_IN_ONB = 'cs-scan'
// The computer's haze behind the first run (`ed-haze`, recoloured by onboarding.css).
export const ONB_HAZE = 'ed-haze pointer-events-none absolute inset-0 z-haze haze'
export const ON = 'is-on'
export const DONE = 'is-done'
