// The design system's components with the app's navigation (nav.ts), for their tests: the
// controller's steps (`dispatchNav`, what `emu://nav` calls) and the keyboard (a window listener
// doing what App.vue's does). Layout is stubbed: happy-dom computes none and nav.ts moves by
// bounding rects, so each test places the elements it moves between. A test file calls
// `useNavHarness()` once at its top.
import { config, flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeAll, beforeEach, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import { dispatchNav, keyToNav, useNavScope } from '@/nav'
import { DS_TEXTS, type DsTexts } from '@/design-system/lib/texts'

const rects = new WeakMap<Element, DOMRect>()

/** Puts `el` at (x, y), 10 × 10, for nav.ts's spatial steps. */
export const place = (el: Element, x: number, y: number) => rects.set(el, new DOMRect(x, y, 10, 10))

const appKeys = (e: KeyboardEvent) => {
  const nav = keyToNav(e)
  if (!nav) return
  e.preventDefault()
  dispatchNav(nav)
}

const mounted: VueWrapper[] = []

/** Registers `w` to be unmounted after the test. */
export function track<W extends VueWrapper>(w: W): W {
  mounted.push(w)
  return w
}

/** The design system's own texts in the tests (main.ts provides the app's, from i18n). */
export const TEST_TEXTS: DsTexts = {
  inputClear: 'Clear',
  inputPrevious: 'Previous value',
  inputNext: 'Next value',
  captureEmpty: 'No key',
  captureListening: 'Press a key',
  captureListeningPad: 'Press a button',
  captureChange: 'Change',
  captureCancelKeyboard: 'Esc to cancel',
  captureCancelController: '{key} to cancel',
  // Ridisegno 05: the overlays.
  close: 'Close',
  bannersMore: (n: number) => `${n} more notices`,
  // Ridisegno 08
  settingModified: 'Changed',
  settingReset: 'Reset',
  settingResetName: 'Reset: {name}',
  bindHeadGame: 'In the game',
  bindHeadController: 'On the controller',
  bindHeadKeyboard: 'On the keyboard',
  bindHeadAction: 'Action',
  bindHeadKey: 'Key',
  bindListening: 'Listening. Press a button or a key',
  bindMove: 'Move here',
  bindSwap: 'Swap keys',
  bindCancel: 'Cancel',
  bindSoon: 'Coming soon',
  bindDsOnly: 'DS and 3DS only',
  bindKeyboardOnly: 'keyboard only',
  testerTitle: 'Try the buttons',
  testerIdle: 'No button pressed',
  testerLast: 'Last button pressed: {button} · in the game: {action}',
  testerNothing: 'nothing',
  testerExit: 'Press {key} to stop trying',
  padMenu: 'Quick menu',
  // Ridisegno 07
  settingInherited: 'As in «{level}»',
  settingUseLevel: 'Use the value of «{level}»',
  settingUseLevelName: 'Use the value of «{level}»: {name}',
  orderEdit: 'Edit the list',
  orderHint: 'They take turns in this order. To move one, use «…».',
  orderMore: 'More actions: {name}',
  orderUp: 'Move up',
  orderDown: 'Move down',
  scopeAppWide: 'They apply to the whole app.',
  scopeConsole: 'Console: {name}',
  // Ridisegno 11
  hudPaused: 'Paused',
  hudHint: '{keys} for the quick menu',
  hudOr: 'or',
  paletteLabel: 'Search',
  palettePlaceholder: 'Search games, actions and settings',
  paletteResults: 'Results',
  paletteGames: 'Games',
  paletteActions: 'Actions',
  paletteSettings: 'Settings',
  paletteCloseSearch: 'Close the search',
  paletteKeys: 'Keys',
  paletteEnter: 'Enter',
  paletteOpen: 'Open',
  paletteEmpty: 'No results for «{query}»',
  paletteCount: (n: number) => (n === 0 ? 'No results' : `${n} results`),
  // Ridisegno 10
  slotEmpty: 'Empty',
  // Ridisegno 2 · 04
  slotOpen: 'Open {name}, {when}',
  slotPlayHere: 'Play from here: {name}',
  slotShowMore: (n: number) => (n === 1 ? 'Show one more' : `Show ${n} more`),
  slotShowLess: 'Show less',
  slotFree: 'Free',
  carouselBack: 'Scroll back',
  carouselForward: 'Scroll forward',
  qsetPrevious: 'Previous value: {name}',
  qsetNext: 'Next value: {name}',
  qsetTrial: 'On trial',
  conflictNewest: 'Newer',
  conflictKeep: 'Keep this one',
  conflictKeepName: 'Keep this one: {name}',
  qmResume: 'Resume',
  qmResumeName: 'Resume the game',
  // Ridisegno 09
  gamePlay: 'Play',
  gameResume: 'Resume',
  gamePlayName: 'Play: {name}',
  gameResumeName: 'Resume: {name}',
  gameOpen: 'Open the details of {name}',
  gameActions: 'Actions on the game',
  gameVersions: (n: number) => `${n} versions`,
  gameRemote: 'On Google Drive · {size}',
  gameRemoteBadge: 'On Google Drive',
  gameFolderMissing: 'Folder not reachable',
  gameFileMissing: 'The game file is gone.',
  continueOpen: "{name}: open the game's details",
  continueFrom: 'Resumes from: {from}',
  heroFavAdd: 'Add to favourites',
  heroFavRemove: 'Remove from favourites',
  heroMore: 'More actions',
  savesSetAside: 'Set aside',
  // Ridisegno 27
  paletteSuggestions: 'Did you mean',
  paletteEmptyHint: 'Search for the name of a game, a setting or an action.',
  // UX stream 4
  bindNdsOnly: 'DS only',
  // Ridisegno 2 · 02
  appbarBack: 'Back',
  cloudName: 'Cloud: {state}',
  cloudState: { ok: 'synced', sync: 'syncing', offline: 'not reachable', attention: 'to check' },
  cloudLabel: {
    ok: 'Synced',
    sync: 'Syncing',
    offline: 'Cloud not reachable',
    attention: 'Cloud to check',
  },
  navBadgeName: '{name}: {n} unread',
  dialogCancel: 'Cancel',
  bannerClose: 'Close the notice',
  // Ridisegno 2 · 03
  settingGo: 'Change in {page}',
  settingGoName: '{name}: change in {page}',
  noticeUnread: 'Unread · ',
  noticeRead: 'Mark as read',
  noticeReadName: 'Mark as read: {name}',
  noticeDelete: 'Delete',
  noticeDeleteName: 'Delete the notification: {name}',
  scopeFor: 'Apply to',
  scopeAll: 'All games',
  scopeGame: 'One game',
  scopeGameName: 'Game: {name}',
  scopeConsoleAgain: 'Press again to choose another console.',
  scopeGameOpens: 'Opens the list of the games in the Library.',
  scopeGameAgain: 'Press again to choose another game.',
  scopeShowChanged: 'Show only the changed ones',
  scopeConsoles: 'Console',
  scopeGamePick: 'Choose a game',
  scopeGamePickText: 'The rows show the values of the game you choose.',
  speedLabel: 'Speed',
  speedSlow: 'Slow',
  speedNormal: 'Normal',
  speedFast: 'Fast',
  speedOf: '{mode} speed',
  modCount: (n: number) => `${n} changed`,
  modCountName: (n: number) => (n === 1 ? '1 setting changed' : `${n} settings changed`),
  // Ridisegno 2 · 14
  palettePlaceholderTouch: 'Search games and settings',
  qmExpand: 'Expand the menu',
  qmCollapse: 'Shrink the menu',
  qmPullUp: 'Pull up to see everything',
  qmMoreBelow: 'More below',
  qmOpen: 'Open the quick menu',
}

/** The stubbed layout, the app's keyboard listener, the texts, and the cleanup after each test. */
export function useNavHarness() {
  beforeAll(() => {
    config.global.provide = { ...config.global.provide, [DS_TEXTS]: () => TEST_TEXTS }
    HTMLElement.prototype.getBoundingClientRect = function () {
      return rects.get(this) ?? new DOMRect(0, 0, 10, 10)
    }
    HTMLElement.prototype.getClientRects = function () {
      return [this.getBoundingClientRect()] as unknown as DOMRectList
    }
    HTMLElement.prototype.scrollIntoView = () => {}
  })
  beforeEach(() => window.addEventListener('keydown', appKeys))
  afterEach(() => {
    window.removeEventListener('keydown', appKeys)
    for (const w of mounted.splice(0)) w.unmount()
    document.body.innerHTML = ''
  })
}

/** A nav scope holding `render()`'s nodes, mounted in the page; its first element focused. */
export async function scope(render: () => ReturnType<typeof h>[]): Promise<HTMLElement> {
  const w = track(
    mount(
      defineComponent({
        setup() {
          const root = ref<HTMLElement | null>(null)
          useNavScope(root, { autofocus: true })
          return () => h('div', { ref: root }, render())
        },
      }),
      { attachTo: document.body },
    ),
  )
  await nextTick()
  nextMillisecond()
  return w.element as HTMLElement
}

/** A key pressed on the focused element, as the keyboard sends it. */
export const key = (code: string) =>
  document.activeElement?.dispatchEvent(
    new KeyboardEvent('keydown', { code, key: code, bubbles: true, cancelable: true }),
  )

/** Waits for the clock's next millisecond (under one, spinning). Vue drops an event whose
 * timestamp is not later than the moment its handler was attached (`e._vts <= invoker.attached`),
 * the timestamp being set by the first Vue listener that sees it (Button's capture guard): a click,
 * key or input on a part rendered in the same millisecond is ignored without a word, so a test that
 * presses right after a render fails now and then. A real press cannot be that fast. Gives up
 * after 2 ms: a faked `Date` does not move. */
export function nextMillisecond() {
  const now = Date.now()
  const until = vi.getRealSystemTime() + 2
  while (Date.now() === now && vi.getRealSystemTime() < until) {
    // spin
  }
}

/** What a test awaits before it presses something: the mocks' promises and the renders they cause,
 * then `nextMillisecond`, so what has just appeared takes the press. */
export async function settle() {
  for (let round = 0; round < 3; round++) {
    await flushPromises()
    await nextTick()
    await nextTick()
  }
  nextMillisecond()
}
