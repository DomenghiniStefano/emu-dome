// The quick menu's screens: the main one and the pages it opens (G07–G11, G16), and what each
// page shows from the settings at the Session level («in prova»).
import type { MessageKey } from '@/i18n/typed'
import type { SettingKey } from '@/emu'

export const QuickMenuView = {
  /** The main screen: quick saves, speed, tools, the rows to the other pages. */
  Home: 'home',
  /** G08: every quick-save slot (the phone: «Altro › Salvataggi»). */
  Slots: 'slots',
  /** The phone's second level, «Altro» (owner, 2026-11-22): the pages and the rarer actions. */
  More: 'more',
  /** G09: screens and picture (the «Immagine» tab on desktop, #381). */
  Screens: 'screens',
  /** The «Audio» tab on desktop (#381): the game's volume, the sound at other speeds, the
   * device's output and delay. */
  Audio: 'audio',
  /** G10: controls. */
  Controls: 'controls',
  /** G10: the controller shortcuts, read-only. */
  Shortcuts: 'shortcuts',
  /** G16: the speeds of fast forward and slow motion. */
  Speed: 'speed',
  /** The game's cheats: a switch each, add, import (the shared details panel). */
  Cheats: 'cheats',
  /** «Riavvolgi» (#381, D1): the time bar over what the rewind keeps («Torna indietro»). */
  Rewind: 'rewind',
  /** G11: the confirmation of «Riavvia», in place of the menu. */
  Restart: 'restart',
  /** C09 from G09 «Personalizza gli schermi»: the screens editor over the game, in place of the
   * menu (`screen-editor/ScreenEditor.vue`). */
  ScreenEditor: 'screenEditor',
  /** C06 from G10 «Modifica la disposizione» (Trello #29): the touch controls editor over
   * the game, in place of the menu (`touch/TouchEditor.vue`). */
  TouchEditor: 'touchEditor',
} as const
export type QuickMenuView = (typeof QuickMenuView)[keyof typeof QuickMenuView]

/** A page with a title under the back button. */
export type SubPage = Exclude<
  QuickMenuView,
  | typeof QuickMenuView.Home
  | typeof QuickMenuView.Restart
  | typeof QuickMenuView.ScreenEditor
  | typeof QuickMenuView.TouchEditor
>

/** The title (message key) of each page. */
export const SUB_PAGE_TITLE: Record<SubPage, MessageKey> = {
  [QuickMenuView.Slots]: 'qm.allSlots',
  [QuickMenuView.More]: 'qm.moreLabel',
  [QuickMenuView.Screens]: 'qm.row.screens.name',
  [QuickMenuView.Audio]: 'qm.tab.audio',
  [QuickMenuView.Controls]: 'qm.row.controls.name',
  [QuickMenuView.Shortcuts]: 'qm.shortcuts',
  [QuickMenuView.Speed]: 'qm.speedPage',
  [QuickMenuView.Cheats]: 'qm.cheats',
  [QuickMenuView.Rewind]: 'qm.verb.rewind',
}

export function isSubPage(view: QuickMenuView): view is SubPage {
  return (
    view !== QuickMenuView.Home &&
    view !== QuickMenuView.Restart &&
    view !== QuickMenuView.ScreenEditor &&
    view !== QuickMenuView.TouchEditor
  )
}

/** The phone's levels (owner, 2026-11-22): «Altro» goes back to the main screen, the pages it
 * opens (and «Riavvia»'s confirmation) back to «Altro»; the editors and the shortcuts keep their
 * own way back (useQuickMenuNavigation). */
export function phoneParent(view: QuickMenuView): QuickMenuView {
  return view === QuickMenuView.Home || view === QuickMenuView.More
    ? QuickMenuView.Home
    : QuickMenuView.More
}

/** The settings pages whose Session rows the quick menu reads (`screens`: the layout card). */
export const SESSION_PAGES = ['video', 'fx', 'screens', 'audio', 'speed', 'saves', 'touch']

/**
 * The setting rows each page shows at the Session level, in the catalogue's order (those the
 * schema shows for the open game: `touch.topac` is phone only, `screens.*` DS / 3DS only, a
 * `show_if` row with its condition). Every everyday setting the game reads live is here (#475);
 * `video.surroundImg` is a file picked in Settings (its «Immagine tua» waits for it).
 */
export const SESSION_ROWS: Partial<Record<QuickMenuView, SettingKey[]>> = {
  [QuickMenuView.Screens]: [
    'video.scale',
    'video.aspect',
    'video.filter',
    'video.surround',
    'video.surroundSet',
    'video.surroundDim',
    'fx.fxpick',
    'fx.fxint',
    'fx.fxbright',
    'screens.ratio',
    'screens.gap',
    'screens.rot',
  ],
  [QuickMenuView.Controls]: ['pad.rumble', 'pad.gyro', 'pad.pointer', 'touch.topac'],
  // «Audio in “Veloce”» sits with the speeds (frame r06-g16-velocita).
  [QuickMenuView.Speed]: ['speed.ffval', 'speed.slow', 'speed.rew', 'audio.ff'],
}

/**
 * The rows a page sets for this device at once, not «in prova» (useDeviceSettings): entries kept
 * on the device at «Tutti i giochi» only. On a phone the touch controls' style, «Vibrazione»
 * (Trello #114) and their hiding (#475).
 */
export const DEVICE_ROWS: Partial<Record<QuickMenuView, SettingKey[]>> = {
  [QuickMenuView.Controls]: ['touch.tskin', 'touch.tvib', 'touch.thide'],
  [QuickMenuView.Audio]: ['audio.out', 'audio.lat'],
}

/**
 * The rows a page sets for the open game at once, at its Game level, not «in prova»
 * (useGameSettings): the game's volume on the «Audio» page, the automatic save's period with the
 * slots (#475: the open game follows at once, `Command::SetAutosave`), the Game Boy palette
 * among the picture's cards (#475: a core option applied when the game opens again).
 */
export const GAME_ROWS: Partial<Record<QuickMenuView, SettingKey[]>> = {
  [QuickMenuView.Audio]: ['audio.vol'],
  [QuickMenuView.Slots]: ['saves.autoq'],
  [QuickMenuView.Screens]: ['consoles.gbpal'],
}

/**
 * The rows whose change the open game takes only when it opens again, which their line says:
 * the Game Boy palette (a core option), and `pad.gyro` (a core asks for the motion sensors once,
 * while it loads: from «Spento» to a source, or back, needs the game opened again; between two
 * sources it follows at once).
 */
export const APPLIES_ON_REOPEN: readonly SettingKey[] = ['consoles.gbpal', 'pad.gyro']

/** The page that sets the setting `key` for the game (the search opens it), or null. */
export function gameViewOf(key: SettingKey): QuickMenuView | null {
  return GAME_VIEWS.find(v => GAME_ROWS[v]?.includes(key)) ?? null
}

/** The pages that set settings for the game at once. */
export const GAME_VIEWS = Object.keys(GAME_ROWS) as QuickMenuView[]

/** The pages that show settings «in prova». */
export const SESSION_VIEWS = Object.keys(SESSION_ROWS) as QuickMenuView[]

/** The page that shows the setting `key` «in prova» (the search opens it), or null. */
export function sessionViewOf(key: SettingKey): QuickMenuView | null {
  return SESSION_VIEWS.find(v => SESSION_ROWS[v]?.includes(key)) ?? null
}

/**
 * The attributes the menu moves the focus by. `data-sub-initial` marks a page's first control
 * (or a block holding it); the others name the controls the focus comes back to.
 */
export const FocusMark = {
  SubInitial: 'data-sub-initial',
  Back: 'data-qm-back',
  Shortcuts: 'data-shortcuts',
  ChosenSlot: 'data-qm-chosen',
  /** «Riprendi»: the focus starts there when the menu opens (#381, B1). */
  Resume: 'data-qm-resume',
  MoreSlots: 'data-qm-more',
  /** G09's «Personalizza gli schermi»: the focus comes back to it from the editor. */
  Customise: 'data-qm-customise',
  /** G10's «Modifica la disposizione»: the focus comes back to it from the C06 editor. */
  TouchEdit: 'data-qm-touch-edit',
  /**
   * A main-screen control that can open a page, by an identity that survives the main screen
   * being unmounted while the page shows: the focus comes back to the control with that value.
   */
  Opener: 'data-qm-opener',
} as const

/** The attribute naming a main-screen control the focus can come back to (`id` unique on it). */
export function openerMark(id: string): Record<string, string> {
  return { [FocusMark.Opener]: id }
}
