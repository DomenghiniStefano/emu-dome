// The phone's shell (Trello #29): the tab bar upright, the rail as a column on the camera's edge
// on its side (both ways round: `orientation` sets `screen.orientation.type`), the quick menu on
// its side, and E13's warning. Device «phone», a touch screen, in Italian. Named
// `phone-<screen>-<size>`: `p412` 412 × 892 (Galaxy S23), `p390` 390 × 844, `p360` 360 × 740 and
// `p780` 360 × 780 (the S23 with its display zoomed, #105), `p915` 412 × 915 (the Galaxy A71)
// upright, `l892` 892 × 412, `l915` 915 × 412, `l844`
// 844 × 390, `l780` 780 × 360 and `l740` 740 × 360 on the side, camera left (`-left`) or right (`-right`).

import {
  openPage,
  shellSection,
  toControls,
  rail as toSettings,
} from "./settings-pages.mjs";

// The tab bar's or side column's sections by their words: Controls is Settings' «Controller e
// tastiera» page (toControls), with the real catalogue (the mock's schema has no such page).
const toSaves = shellSection("saves");
const toCloud = shellSection("cloud");
const CTL = { fullCatalog: true };
const escape = `window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true }))`;
/** Android's back button: Rust sends it as B (`emu://nav` back) outside a game. */
const back = `window.__emit('emu://nav', { action: 'back' })`;
const click = (re) =>
  `(() => { const b = [...document.querySelectorAll('button')].find(b => /${re}/.test(b.textContent.trim())); b && b.click(); return !!b })()`;

/** Any control (a button, a chip, a checkbox…) whose words match `re`. */
const clickAny = (re) =>
  `(() => { const b = [...document.querySelectorAll('button, [role=button], [role=checkbox], [role=switch], [role=option], [role=radio]')].find(b => /${re}/.test(b.textContent.trim())); b && b.click(); return !!b })()`;
/** Settings › Libreria's «Giochi nascosti» row, its own jump to the library. */
const hiddenRow = `(() => { const r = document.querySelector('[data-setting-key="library.hidden"]'); const b = r && (r.matches('button, [role=button]') ? r : r.querySelector('button, [role=button]')); b && b.click(); return !!b })()`;
/** A button of the page (not the tab bar's or the side column's) whose words match `re`. */
const clickMain = (re) =>
  `(() => { const b = [...document.querySelectorAll('main button')].find(b => /${re}/.test(b.textContent.trim())); b && b.click(); return !!b })()`;
/** The page's scrolling box to its end. */
/** Settings › Video's FPS row scrolled into view. */
const fpsRow = `(() => { const r = document.querySelector('[data-setting-key="video.fps"]'); r && r.scrollIntoView({ block: 'center' }); return !!r })()`;
/** A toast through the app's own toasts (App.vue provides them: found on the root component's
 * provides by their `notify`); `error` through `fail`. The Snackbar shows one at a time. */
const toast = (text, kind) =>
  `(() => { const p = document.querySelector('#app').__vue_app__._instance.provides; const t = Object.getOwnPropertySymbols(p).map(k => p[k]).find(v => v && typeof v.notify === 'function'); if (!t) return false; ${kind === 'error' ? 't.fail' : 't.notify'}(${JSON.stringify(text)}); return true })()`;
/** The page's scrolling box down by `px`. */
const scrollBy = (px) =>
  `(() => { for (const el of document.querySelectorAll('main, [data-slot=section-page], *')) if (el.scrollHeight > el.clientHeight + 4 && /(auto|scroll)/.test(getComputedStyle(el).overflowY)) el.scrollTop += ${px}; return true })()`;
const scrollEnd = `(() => { for (const el of document.querySelectorAll('main, [data-slot=section-page], *')) if (el.scrollHeight > el.clientHeight + 4 && /(auto|scroll)/.test(getComputedStyle(el).overflowY)) el.scrollTop = el.scrollHeight; return true })()`;

const SHELL = {
  // The library (#29): the list by default, the compact grid when `library.view` says so (three
  // columns upright, more on the side), with more games than fit and quick saves (`gameSaves`:
  // the game played last carries «Riprendi»); the regional versions' tags.
  library: { mock: {}, steps: [] },
  "library-list": { mock: { manyGames: 12, gameSaves: true }, steps: [] },
  "library-grid": {
    mock: { manyGames: 12, gameSaves: true, libraryView: "grid" },
    steps: [],
  },
  "library-versions": { mock: { versions: true }, steps: [] },
  "library-versions-grid": {
    mock: { versions: true, libraryView: "grid" },
    steps: [],
  },
  // The switch: from the list to the grid with «Griglia», in the order's panel (L03) since the
  // redesign (the toolbar has no switch of its own).
  "library-switch": {
    mock: { manyGames: 12 },
    steps: [
      `document.querySelector('main [aria-haspopup=dialog]').click()`,
      clickAny("^Griglia$"),
    ],
  },
  // The order's panel (L03) from the phone's toolbar.
  "library-filters": {
    mock: {},
    steps: [`document.querySelector('main [aria-haspopup=dialog]').click()`],
  },
  // The same, walked down to its last «Mostra» row with the controller (#106): the panel's body
  // scrolls it into view, «Ripristina» stays in view under it.
  "library-filters-end": {
    mock: {},
    steps: [
      `document.querySelector('main [aria-haspopup=dialog]').click()`,
      ...Array.from(
        { length: 7 },
        () => `window.__emit('emu://nav', { action: 'down' }); true`,
      ),
    ],
    focus: true,
  },
  saves: { mock: {}, steps: [toSaves] },
  // A game's saves (#147): its quick-save tiles in a grid sized for the window, upright and on
  // its side (three quick saves, then a game with one).
  "saves-game": {
    mock: { saves: true },
    steps: [toSaves, clickMain("Pocket Quest Advance")],
  },
  "saves-game-one": {
    mock: { saves: true },
    steps: [toSaves, clickMain("Star Pilot")],
  },
  // Controls with no keyboard (#118): E05 offers the touch controls, a controller's overview has
  // no keyboard card; once a physical key was pressed the keyboard shows again.
  controls: { mock: CTL, steps: toControls },
  "controls-pad": { mock: { ...CTL, pads: true }, steps: toControls },
  "controls-pad-keyboard": {
    mock: { ...CTL, pads: true },
    steps: [{ key: "ShiftLeft" }, ...toControls],
  },
  // With no controller on a touch device (#132): E05 one card over «Controlli touch» (the
  // editor's row, `touch.tedit` of the real catalogue).
  "controls-touch": { mock: CTL, steps: toControls },
  // «Controlli touch» leads to Settings' C06; leaving the console's question (B) or the editor
  // (B, «Annulla») comes back to Controls, not Settings (#144).
  "controls-touch-cancel": {
    mock: CTL,
    steps: [...toControls, clickMain("^Controlli touch"), back],
  },
  "controls-touch-editor-back": {
    mock: CTL,
    steps: [
      ...toControls,
      clickMain("^Controlli touch"),
      click("^Game Boy Advance"),
      back,
    ],
  },
  // Settings › Libreria (#132): «Copertine generate» locked, its list faded with the row; its
  // «Giochi nascosti» (the row itself is its jump, Ridisegno 25) opens the library with the hidden
  // game and L03's chip on; a tap on the chip turns it off.
  "settings-library": {
    mock: { richSettings: true, hiddenGame: true },
    steps: [toSettings, openPage("library"), scrollEnd],
  },
  "library-hidden": {
    mock: { richSettings: true, hiddenGame: true },
    steps: [toSettings, openPage("library"), hiddenRow],
  },
  "library-hidden-off": {
    mock: { richSettings: true, hiddenGame: true },
    steps: [
      toSettings,
      openPage("library"),
      hiddenRow,
      clickAny("^Anche i giochi nascosti$"),
    ],
  },
  cloud: { mock: {}, steps: [toCloud] },
  // Signed in (#31, #190): the page from its top, then scrolled by a screen, then to its end.
  "cloud-in": { mock: { cloud: "in" }, steps: [toCloud] },
  "cloud-in-mid": { mock: { cloud: "in" }, steps: [toCloud, scrollBy(600)] },
  "cloud-in-end": { mock: { cloud: "in" }, steps: [toCloud, scrollEnd] },
  // «Come funziona» opened with a tap.
  "cloud-in-how": {
    mock: { cloud: "in" },
    steps: [toCloud, clickMain("^Come funziona$")],
  },
  // Every row kind of the test schema (#124): still the phone's one column and its tab bar.
  "settings-rich": { mock: { richSettings: true }, steps: [toSettings] },
  "settings-rich-page": {
    mock: { richSettings: true },
    steps: [toSettings, openPage("video")],
  },
  settings: { mock: {}, steps: [toSettings] },
  // «Mostra i fotogrammi al secondo» names no key on a touch-only phone, the controller's with
  // one connected (#148).
  "settings-keys": {
    mock: { richSettings: true },
    steps: [toSettings, openPage("video"), fpsRow],
  },
  "settings-keys-pad": {
    mock: { richSettings: true, pads: true },
    steps: [toSettings, openPage("video"), fpsRow],
  },
  // Upright: a page over the list, and a search's results under the field (#29).
  "settings-page": {
    mock: {},
    steps: [toSettings, openPage("general")],
  },
  "settings-search": {
    mock: {},
    steps: [
      toSettings,
      `(() => { const i = document.querySelector('main input[type=search], input[type=search]'); i.value = 'tema'; i.dispatchEvent(new Event('input', { bubbles: true })); return true })()`,
    ],
  },
  storage: { mock: { storage: "low" }, steps: [] },
  // A game closing whose saves could not be written (#161): the failure card inside the system's
  // bars (the step gives the shell a 48 px navigation bar, 24 on each side; headless has none),
  // the closing scene's bar not moving behind it.
  "closing-failed": {
    mock: { game: true },
    steps: [
      `(() => { const s = document.documentElement.style; s.setProperty('--safe-b', '48px'); s.setProperty('--spacing-safe-bottom-touch', '48px'); s.setProperty('--safe-l', '24px'); s.setProperty('--spacing-safe-left-touch', '24px'); s.setProperty('--safe-r', '24px'); s.setProperty('--spacing-safe-right-touch', '24px'); return true })()`,
      `import('/src/components/game/gameFlow.ts').then(m => { m.flow.closing = { title: 'Pocket Quest Advance', autosave: true }; return true })`,
      `window.__emit('emu://closing', { phase: 'failed', purpose: 'game', error: null }); true`,
    ],
  },
  // The toasts (#142): centred inside the side gutters, above the tab bar upright, beside the
  // side column on its side; a short one and an error that wraps.
  toasts: {
    mock: {},
    steps: [
      toast("Controller collegato", "info"),
      toast(
        "Non riesco a raggiungere la cartella di questo gioco. Controlla che esista ancora.",
        "error",
      ),
    ],
  },
  // The status bar's room (#29): headless Chrome has no safe area, so the step gives the shell a
  // 32 px one (the S23's status bar) and the top bar and the side column must reach under it;
  // the empty library on a touch screen offers no dragging.
  "safe-empty": {
    mock: { emptyLibrary: true },
    steps: [
      `(() => { const s = document.documentElement.style; s.setProperty('--safe-t', '32px'); s.setProperty('--spacing-safe-top-touch', '32px'); return true })()`,
    ],
  },
  // Android's back at the shell's root: Cloud, back to Saves, back to the Library, then the app
  // to the background (the mock's calls list `leave_to_background`). Settings › Generale, back
  // returns to the list first.
  "back-trail": {
    mock: {},
    steps: [toSaves, toCloud, back, back, back],
  },
  "back-settings": {
    mock: {},
    steps: [toSettings, openPage("general"), back],
  },
};
const GAME = {
  qm: { mock: { game: "gba", slots: "full" }, steps: [escape] },
  "qm-nds": { mock: { game: "nds", slots: "full" }, steps: [escape] },
  "qm-slots": {
    mock: { game: "gba", slots: "full" },
    steps: [escape, click("^(More slots|Altri slot)")],
  },
  "qm-screens": {
    mock: { game: "nds", slots: "full" },
    steps: [escape, click("^(Screens and picture|Schermi e immagine)$")],
  },
};

const PORTRAIT = {
  p412: [412, 892],
  p915: [412, 915],
  p390: [390, 844],
  p360: [360, 740],
  p780: [360, 780],
};
const LANDSCAPE = {
  l892: [892, 412],
  l915: [915, 412],
  l844: [844, 390],
  l780: [780, 360],
  l740: [740, 360],
};
const SIDES = {
  left: { type: "landscapePrimary", angle: 90 },
  right: { type: "landscapeSecondary", angle: 270 },
};

export const phoneShellScenarios = {};
const add = (name, s, [width, height], orientation) =>
  (phoneShellScenarios[name] = {
    ...s,
    mock: { ...s.mock, lang: "it", device: "phone" },
    touch: true,
    width,
    height,
    orientation,
  });
for (const [screen, s] of Object.entries(SHELL)) {
  for (const [size, wh] of Object.entries(PORTRAIT))
    add(`phone-${screen}-${size}`, s, wh, {
      type: "portraitPrimary",
      angle: 0,
    });
  for (const [size, wh] of Object.entries(LANDSCAPE))
    for (const [side, o] of Object.entries(SIDES))
      add(`phone-${screen}-${size}-${side}`, s, wh, o);
}
for (const [screen, s] of Object.entries(GAME))
  for (const [size, wh] of Object.entries(LANDSCAPE))
    add(`phone-${screen}-${size}`, s, wh, SIDES.left);
// The toasts after a turn from one side to the other (#142's A71 retest): Android's navigation
// bar moves from the right edge to the left one and no size changes. The shell is measured with
// the bar's 48 px on the right, then the bar goes to the left and only the screen's orientation
// event says so: the stack must be centred in the sections' room again.
const inset = (left, right) =>
  `(() => { const s = document.documentElement.style; s.setProperty('--safe-l', '${left}px'); s.setProperty('--spacing-safe-left-touch', '${left}px'); s.setProperty('--safe-r', '${right}px'); s.setProperty('--spacing-safe-right-touch', '${right}px'); return true })()`;
const flipped = {
  mock: {},
  steps: [
    inset(0, 48),
    `window.dispatchEvent(new Event('resize')); true`,
    toast("Controller collegato", "info"),
    inset(48, 0),
    `screen.orientation.dispatchEvent(new Event('change')); true`,
  ],
};
for (const size of ["l915", "l780"])
  add(`phone-toasts-flipped-${size}`, flipped, LANDSCAPE[size], SIDES.right);

// «Sfondo ai lati del gioco» under the native video (#105): a built-in background with one hole
// per screen where Rust places it (the mock's `screens_placements`), the room between two screens
// apart painted. Headless has no native surface: the holes show the page's black. The core's
// `started` event gives the frame's size.
const started = (w, h) =>
  `window.__emit('emu://session', { type: 'started', width: ${w}, height: ${h} }); true`;
const SURROUND = {
  nds: { w: 256, h: 384 },
  "3ds": { w: 400, h: 480 },
  gba: { w: 240, h: 160 },
};
for (const [game, { w, h }] of Object.entries(SURROUND)) {
  const s = {
    mock: { game, frame: true, nativeVideo: true, surround: "builtin" },
    steps: [started(w, h)],
  };
  for (const size of ["p412", "p780"])
    add(`phone-surround-${game}-${size}`, s, PORTRAIT[size], {
      type: "portraitPrimary",
      angle: 0,
    });
  for (const size of ["l892", "l780"])
    add(`phone-surround-${game}-${size}`, s, LANDSCAPE[size], SIDES.left);
}
