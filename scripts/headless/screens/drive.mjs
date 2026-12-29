// Headless screenshots over CDP. Usage:
//   node drive.mjs <cdpPort> <baseUrl> <outDir> [scenario names, `*` for any text...]
// Chrome must already run headless with --remote-debugging-port=<cdpPort>.
import fs from "node:fs";
import path from "node:path";
import { layoutEditorScenarios } from "./layout-editors.mjs";
import { phoneShellScenarios } from "./phone-shell.mjs";
import { quickMenuScenarios } from "./quick-menu.mjs";
import {
  fullCatalog,
  openPage,
  rail as toSettings,
  settingsPageScenarios,
  shellSection,
  toControls,
} from "./settings-pages.mjs";
import { storageScenarios } from "./storage.mjs";
import { foldersScenarios } from "./folders.mjs";
import { startFailedStep, touchScenarios } from "./touch.mjs";

const [cdpPort, baseUrl, outDir, ...only] = process.argv.slice(2);
const here = path.dirname(
  new URL(import.meta.url).pathname.replace(/^\/([A-Z]:)/, "$1"),
);
const mockSource = fs.readFileSync(path.join(here, "mock.js"), "utf8");
fs.mkdirSync(outDir, { recursive: true });

// The shell's sections by their words (settings-pages.mjs), never by position: Controls left the
// rail for Settings › «Controller e tastiera» (toControls).
const toLibrary = shellSection("library");
const toSaves = shellSection("saves");
// Settings › Salvataggi: the SideNav's category, by its words in English or Italian (Ridisegno 25f).
const openSaves = openPage("saves");

// Library and shell (stream A of #62): every state in the three themes, at the smallest and the
// largest window. A step is a script, `{ key }` (a trusted key press, so nav.ts shows its focus
// ring) or `{ hover }` (the pointer over the first element matching a selector).
const SIZES = { small: [1024, 640], large: [1920, 1080] };
const THEMES = ["dark", "black", "light"];
const firstCover = "[data-game] button";
// L12 «Scegli la copertina» from the first game's details (#85), a choice in it, its main button.
const openCoverPicker = [
  `document.querySelector('${firstCover}').click()`,
  `document.querySelector('main [aria-haspopup=menu]').click()`,
  `document.querySelector('[role=menuitem]').click()`,
];
const coverRadio = (n) =>
  `document.querySelectorAll('[role=dialog] [role=radio]')[${n}].click()`;
const coverPrimary = `[...document.querySelectorAll('[role=dialog] button')].at(-1).click()`;
const LIBRARY = {
  lib: { mock: {}, steps: [] },
  "lib-empty": { mock: { emptyLibrary: true }, steps: [] },
  "lib-filters": {
    mock: {},
    steps: [`document.querySelector('main [aria-haspopup=dialog]').click()`],
  },
  "lib-cover-menu": {
    mock: {},
    steps: [
      `document.querySelector('[data-game] [aria-haspopup=menu]').click()`,
    ],
  },
  "lib-cover-hover": { mock: {}, steps: [{ hover: firstCover }] },
  "lib-cover-focus": {
    mock: {},
    steps: [{ key: "ArrowDown" }, { key: "ArrowDown" }, { key: "ArrowDown" }],
  },
  "lib-rail-focus": {
    mock: {},
    steps: [{ key: "ArrowLeft" }, { key: "ArrowDown" }],
  },
  "lib-unreachable": { mock: { unreachableFolder: true }, steps: [] },
  // The sweep is paused at a fixed point, so two runs draw the same frame.
  "lib-scanning": {
    mock: { scanning: true },
    steps: [
      `__mockEmit('library://scan', { phase: 'progress', checked: 40, found: 12 })`,
      `document.getAnimations().forEach((a) => { a.pause(); a.currentTime = 700 })`,
    ],
  },
  "lib-added": {
    mock: { withheld: 2 },
    steps: [
      `__mockEmit('library://scan', { phase: 'started' }); __mockLibrary.games = __mockAllGames; __mockEmit('library://scan', { phase: 'done', found: 5, added: 2, unreachable: [] })`,
    ],
  },
  "lib-no-match": {
    mock: {},
    steps: [
      `document.querySelector('main [aria-haspopup=dialog]').click()`,
      `document.querySelectorAll('[role=checkbox]')[0].click(); document.querySelectorAll('[role=checkbox]')[1].click()`,
      `document.querySelector('main [aria-haspopup=dialog]').click()`,
    ],
  },
  "lib-cover-picker": {
    mock: {},
    steps: [
      `document.querySelector('${firstCover}').click()`,
      `document.querySelector('main [aria-haspopup=menu]').click()`,
      `document.querySelector('[role=menuitem]').click()`,
    ],
  },
  // #85: «Da uno screenshot» (disabled with none, with two), «Scegli uno screenshot», «Adatta la
  // copertina» (whole on its blurred backdrop; filled and zoomed; the DS one; the user's image).
  "lib-cover-shots-choice": {
    mock: { screenshots: true },
    steps: openCoverPicker,
  },
  "lib-cover-shots-grid": {
    mock: { screenshots: true },
    steps: [...openCoverPicker, coverRadio(1), coverPrimary],
  },
  "lib-cover-crop": {
    mock: { screenshots: true },
    steps: [...openCoverPicker, coverRadio(1), coverPrimary, coverPrimary],
  },
  "lib-cover-crop-fill": {
    mock: { screenshots: true },
    steps: [
      ...openCoverPicker,
      coverRadio(1),
      coverPrimary,
      coverPrimary,
      `document.querySelectorAll('[role=dialog] [data-slot=segmented-item]')[1].click()`,
      { key: "Equal" },
      { key: "Equal" },
      { key: "Equal" },
      { key: "ArrowRight" },
    ],
  },
  "lib-cover-crop-ds": {
    mock: { screenshots: true },
    steps: [
      ...openCoverPicker,
      coverRadio(1),
      coverPrimary,
      coverRadio(1),
      coverPrimary,
    ],
  },
  // With the controller: R1 three times (zoom 130%), X (Riempi), the d-pad left; its hints.
  "lib-cover-crop-pad": {
    mock: { screenshots: true },
    steps: [
      ...openCoverPicker,
      coverRadio(1),
      coverPrimary,
      coverPrimary,
      ...["next", "next", "next", "more", "left"].map(
        (action) => `__emit('emu://nav', { action: '${action}' })`,
      ),
    ],
  },
  "lib-cover-crop-image": {
    mock: { screenshots: true },
    steps: [...openCoverPicker, coverRadio(2), coverPrimary],
  },
  placeholder: { mock: {}, steps: [toSettings] },
  // A library of thousands (Trello #91: the grid renders only the rows near the screen).
  "lib-many": { mock: { manyGames: 3000 }, steps: [] },
  "lib-many-focus": {
    mock: { manyGames: 3000 },
    steps: [{ key: "ArrowDown" }, { key: "ArrowDown" }, { key: "ArrowDown" }],
  },
};
const LIBRARY_SHOTS = Object.fromEntries(
  Object.entries(LIBRARY).flatMap(([name, s]) =>
    THEMES.flatMap((theme) =>
      Object.entries(SIZES).map(([size, [width, height]]) => [
        `${name}-${theme}-${size}`,
        { ...s, mock: { ...s.mock, theme }, width, height },
      ]),
    ),
  ),
);
let catalog = null;
const catalogOnce = () => (catalog ??= fullCatalog());
const SCENARIOS = {
  ...LIBRARY_SHOTS,
  "library-dark": { mock: {}, steps: [] },
  "library-light": { mock: { theme: "light" }, steps: [] },
  "library-black": { mock: { theme: "black" }, steps: [] },
  "library-empty": { mock: { emptyLibrary: true }, steps: [] },
  saves: { mock: {}, steps: [toSaves] },
  controls: { mock: { fullCatalog: true }, steps: toControls },
  cloud: { mock: {}, steps: [shellSection("cloud")] },
  settings: { mock: {}, steps: [toSettings] },
  "settings-page": {
    mock: {},
    steps: [toSettings, openPage("general")],
  },
  "settings-light": { mock: { theme: "light" }, steps: [toSettings] },
  // The game clock's rows (#102): «Shifted» with its sliders, «Fixed» with its date and time,
  // the date field opened by the keyboard (Enter), in light too, and at the small window. The
  // mock's fixed clock stops Vue's second handler of one event (its timestamp check), so a key
  // that two handlers share (Reka's left / right between segments) does not move here.
  "settings-rtc-offset": {
    mock: { rtc: "offset" },
    steps: [toSettings, openSaves],
  },
  "settings-rtc-fixed": { mock: { rtc: "fixed" }, steps: [toSettings, openSaves] },
  "settings-rtc-fixed-open": {
    mock: { rtc: "fixed" },
    steps: [
      toSettings,
      openSaves,
      `document.querySelector('[data-slot=date-time-field]').focus()`,
      { key: "Enter" },
      { key: "ArrowUp" },
    ],
  },
  "settings-rtc-fixed-open-light": {
    mock: { rtc: "fixed", theme: "light" },
    steps: [
      toSettings,
      openSaves,
      `document.querySelector('[data-slot=date-time-field]').click()`,
    ],
  },
  "settings-rtc-fixed-small": {
    mock: { rtc: "fixed" },
    steps: [toSettings, openSaves],
    width: 1024,
    height: 640,
  },
  // Regional versions (#102): the grid with a family's tile (a deck behind it, «3 versioni»), its
  // details' «Versioni» block (dark and light, the small window), the Library settings' switch.
  "lib-versions": { mock: { versions: true }, steps: [] },
  "lib-versions-light": { mock: { versions: true, theme: "light" }, steps: [] },
  "lib-versions-small": {
    mock: { versions: true },
    steps: [],
    width: 1024,
    height: 640,
  },
  // The library's view on the desktop (#29): the grid by default, unchanged; the list when the
  // user picks it in Settings (`library.view`), «Continua a giocare» kept above it.
  "lib-desk-grid": {
    mock: { manyGames: 12, gameSaves: true },
    steps: [],
    width: 1280,
    height: 800,
  },
  "lib-desk-list": {
    mock: { manyGames: 12, gameSaves: true, libraryView: "list" },
    steps: [],
    width: 1280,
    height: 800,
  },
  // L03 on the desktop (#106): the whole panel, no scrolling, as before; and at 120 % interface
  // scale (CSS zoom, `richSettings` serves `a11y.textsize`) in a short window, where it scrolls
  // and still ends inside the window.
  "lib-desk-filters": {
    mock: {},
    steps: [`document.querySelector('main [aria-haspopup=dialog]').click()`],
    width: 1280,
    height: 800,
  },
  "lib-desk-filters-zoom120": {
    mock: { richSettings: true, textsize: 120 },
    steps: [`document.querySelector('main [aria-haspopup=dialog]').click()`],
    width: 1280,
    height: 600,
  },
  "details-versions": {
    mock: { versions: true },
    // «Versioni» is in «Informazioni», the last tab (#120).
    steps: [
      `document.querySelector('[data-game="nds:02"] button').click()`,
      `[...document.querySelectorAll('[role=tab]')].at(-1).dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 }))`,
    ],
  },
  "details-versions-light": {
    mock: { versions: true, theme: "light" },
    // «Versioni» is in «Informazioni», the last tab (#120).
    steps: [
      `document.querySelector('[data-game="nds:02"] button').click()`,
      `[...document.querySelectorAll('[role=tab]')].at(-1).dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 }))`,
    ],
  },
  "details-versions-small": {
    mock: { versions: true },
    // «Versioni» is in «Informazioni», the last tab (#120).
    steps: [
      `document.querySelector('[data-game="nds:02"] button').click()`,
      `[...document.querySelectorAll('[role=tab]')].at(-1).dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 }))`,
    ],
    width: 1024,
    height: 640,
  },
  "first-run": { mock: { firstRun: true }, steps: [] },
  // The Kit page (`#kit`) in each theme, and one other accent; the page reads them from the query.
  "kit-dark": { mock: {}, steps: [], hash: "#kit", height: 1500 },
  "kit-black": { mock: {}, steps: [], hash: "?theme=black#kit", height: 1500 },
  "kit-light": { mock: {}, steps: [], hash: "?theme=light#kit", height: 1500 },
  "kit-light-accent": {
    mock: {},
    steps: [],
    hash: "?theme=light&accent=cobalt#kit",
    height: 1500,
  },
  ...quickMenuScenarios,
  ...touchScenarios,
  ...phoneShellScenarios,
  ...layoutEditorScenarios,
  ...storageScenarios,
  ...foldersScenarios,
  ...settingsPageScenarios,
};

// Saves (V01–V06, and the slot tile in Game details): every state in Scuro / Nero / Chiaro, at
// the smallest (1024×640) and the largest (1920×1080) window. Steps find controls by their text
// or label in English or Italian (headless Chrome follows the system language), so they work on
// the code before and after a refactor. `#conflict` needs ConflictTwoUp mounted by hand for the
// run (no screen shows it yet).
const T = {
  // A slot's «…» (Ridisegno 21): named «Altre azioni: <slot>», found by that start (`pressMore`).
  more: ["More actions: ", "Altre azioni: "],
  // The list's button, and the empty screen's.
  import: ["Import a save…", "Importa un salvataggio…"],
  delete: ["Delete the slot…", "Elimina lo slot…"],
  pick: ["Choose a file…", "Scegli un file…"],
  other: ["Choose another game…", "Scegli un altro gioco…"],
};
const press = (texts, nth = 0) =>
  `[...document.querySelectorAll('button')].filter(b => ${JSON.stringify(texts)}.some(t => b.textContent.trim() === t || b.getAttribute('aria-label') === t))[${nth}].click()`;
const focusOn = (selector) =>
  `(() => { document.documentElement.setAttribute('data-nav', ''); document.querySelector(${JSON.stringify(selector)}).focus() })()`;
const pressMore = (nth = 0) =>
  `[...document.querySelectorAll('button')].filter(b => ${JSON.stringify(T.more)}.some(t => b.getAttribute('aria-label')?.startsWith(t)))[${nth}].click()`;
const slotMore = T.more.map((t) => `[aria-label^="${t}"]`).join(", ");
const SAVES_STATES = {
  empty: { mock: { saves: false }, steps: [toSaves] },
  filled: { steps: [toSaves] },
  "search-none": {
    steps: [
      toSaves,
      `(() => { const i = document.querySelector('input[type=search]'); i.value = 'zzz'; i.dispatchEvent(new Event('input')) })()`,
    ],
  },
  "focus-slot": { steps: [toSaves, focusOn(slotMore)], focus: true },
  "focus-game": {
    // The chosen game of the list (no `aside` since Ridisegno 21).
    steps: [toSaves, focusOn("main button[aria-current]")],
    focus: true,
  },
  quick: { steps: [toSaves, pressMore()] },
  // Ridisegno 25f: Slot 1's «…», a Menu (the Automatico slot's opens a Dialog), under its trigger.
  "slot-menu": {
    steps: [
      `(window.addEventListener('unhandledrejection', (e) => (window.__rejected ??= []).push(String(e.reason?.stack ?? e.reason))), true)`,
      toSaves,
      pressMore(1),
    ],
  },
  "quick-delete": {
    // Slot 1: the Automatico slot (the first) cannot be deleted. X04 asks first.
    mock: { confirmDelete: true },
    steps: [toSaves, pressMore(1), press(T.delete)],
  },
  import: { steps: [toSaves, press(T.import)] },
  "import-picked": {
    steps: [toSaves, press(T.import), press(T.pick)],
  },
  "import-choose": {
    steps: [toSaves, press(T.import), press(T.pick), press(T.other)],
  },
  conflict: { steps: [toSaves], hash: "#conflict" },
  details: { steps: [`document.querySelector('[data-game] button').click()`] },
  // The in-game save's backups list (#228: «Ripristina» keeps its words).
  "details-backups": {
    steps: [
      `document.querySelector('[data-game] button').click()`,
      `(() => { const b = [...document.querySelectorAll('button')].find(b => /^(Show backups|Mostra i backup)/.test(b.textContent.trim())); b && b.click(); return !!b })()`,
    ],
  },
  "details-quick": {
    steps: [
      `document.querySelector('[data-game] button').click()`,
      pressMore(),
    ],
  },
};
for (const [state, s] of Object.entries(SAVES_STATES)) {
  for (const theme of ["dark", "black", "light"]) {
    for (const [size, width, height] of [
      ["s", 1024, 640],
      ["l", 1920, 1080],
    ]) {
      SCENARIOS[`saves-${state}-${theme}-${size}`] = {
        mock: { saves: true, ...s.mock, theme },
        steps: s.steps,
        hash: s.hash,
        focus: s.focus,
        width,
        height,
      };
    }
  }
}

// The shell (App.vue, first run, flow dialogs, toasts, overlays, touch): each screen in the three
// themes at the smallest and the largest window, named `shell-<screen>-<theme>-<size>`.
// Steps reach the running app through the dev server's own modules (`import('/src/…')`, the same
// instances the app uses), the mock's `__emit` (a backend event) and the app's toast list (the one
// the toast stack injects, composables/useToasts.ts). `freeze` stops CSS animations at their first
// frame, so a moving bar shoots the same.
const flowSet = (state) =>
  `import('/src/components/game/gameFlow.ts').then(m => Object.assign(m.flow, ${state}))`;
const firstRunNext = `document.querySelector('footer [data-nav-initial]').click()`;
const toast = (text, kind, opts) =>
  `(() => { const l = document.querySelector('[aria-live=polite]').__vueParentComponent.setupState.toasts.list; l.value = [...l.value, { id: 1e6 + l.value.length, text: ${JSON.stringify(text)}, kind: '${kind}', ms: 600000, ...${opts ?? "{}"} }] })()`;
const FIXED = 1795000000000;
const SHELL = {
  "first-run-welcome": { mock: { firstRun: true }, steps: [] },
  "first-run-games": { mock: { firstRun: true }, steps: [firstRunNext] },
  "first-run-controller": {
    mock: { firstRun: true, pad: true },
    steps: [firstRunNext, firstRunNext],
  },
  "first-run-ready": {
    mock: { firstRun: true },
    steps: [firstRunNext, firstRunNext],
  },
  "flow-crash": {
    mock: {},
    steps: [
      flowSet(
        `{ crashed: { console: 'gba', at: ${FIXED - 120000}, detail: 'x' } }`,
      ),
    ],
  },
  "flow-crash-nosave": {
    mock: {},
    steps: [flowSet(`{ crashed: { console: 'nds', at: null, detail: 'x' } }`)],
  },
  "flow-slow": {
    mock: { game: true },
    steps: [flowSet(`{ slow: { fps: 41.2, target: 59.7 } }`)],
  },
  "flow-start-error": {
    mock: {},
    steps: [
      flowSet(
        `{ startError: { title: 'Pocket Quest Advance', reason: 'The file could not be read.', file: null, path: null } }`,
      ),
    ],
  },
  // G02 for a game file that is gone (#128): its name, the cause's text, a deep desktop path.
  "flow-start-error-file": {
    mock: {},
    steps: [
      startFailedStep(
        "Pocket Quest Advance (Europe) (En,Fr,De,Es,It).gba",
        "E:\\Giochi\\Emulazione\\Nintendo\\Game Boy Advance\\Collezione completa (No-Intro 2026-11)\\Pocket Quest Advance (Europe) (En,Fr,De,Es,It).gba",
        "notFound",
      ),
    ],
  },
  "flow-broken": {
    mock: {},
    steps: [
      flowSet(
        `{ saveBroken: { title: 'Pocket Quest Advance', backupAt: ${FIXED - 86400000} } }`,
      ),
    ],
  },
  "flow-broken-nobackup": {
    mock: {},
    steps: [
      flowSet(
        `{ saveBroken: { title: 'Pocket Quest Advance', backupAt: null } }`,
      ),
    ],
  },
  "flow-resume": {
    mock: { game: true },
    steps: [flowSet(`{ resumeAsk: true }`)],
  },
  "flow-launching": {
    mock: {},
    freeze: true,
    steps: [
      flowSet(
        `{ launching: { title: 'Pocket Quest Advance', colour: '#2f5d8a' } }`,
      ),
    ],
  },
  "flow-closing": {
    mock: {},
    freeze: true,
    steps: [
      flowSet(`{ closing: { title: 'Pocket Quest Advance', autosave: true } }`),
    ],
  },
  // «Riduci le animazioni»: the bars stand still and full.
  "flow-closing-still": {
    mock: {},
    reducedMotion: true,
    steps: [
      flowSet(`{ closing: { title: 'Pocket Quest Advance', autosave: true } }`),
    ],
  },
  "flow-hint": { mock: { game: true }, steps: [flowSet(`{ hint: true }`)] },
  "toasts-shell": {
    mock: {},
    steps: [
      toast("Xbox Wireless Controller connected", "info"),
      toast(
        "The folder could not be read. Check that it still exists.",
        "error",
      ),
    ],
  },
  "toasts-game": {
    mock: { game: true },
    steps: [
      toast("Loaded slot 2", "info", `{ action: { label: 'Undo', run() {} } }`),
      toast("Loaded slot 3", "info", `{ note: 'Undo from the quick menu' }`),
      toast("Slot 4", "info"),
    ],
  },
  "game-hud": {
    mock: { game: true },
    steps: [
      `__emit('emu://hotkey', { kind: 'speed', speed: { kind: 'factor', value: 2 } })`,
      `__emit('emu://hotkey', { kind: 'paused', paused: true })`,
      `__emit('emu://hotkey', { kind: 'fps' })`,
    ],
  },
  drop: {
    mock: {},
    steps: [`__emit('tauri://drag-over', { position: { x: 10, y: 10 } })`],
  },
};
for (const [screen, s] of Object.entries(SHELL))
  for (const theme of THEMES)
    for (const [size, [width, height]] of Object.entries(SIZES))
      SCENARIOS[`shell-${screen}-${theme}-${size}`] = {
        ...s,
        mock: { ...s.mock, theme },
        width,
        height,
      };
// Phone: the touch overlay in game, and the first run's phone layout (portrait only).
const PHONE = {
  touch: { mock: { game: true }, steps: [], touch: true },
  "first-run-phone-welcome": {
    mock: { firstRun: true, device: "phone" },
    steps: [],
    touch: true,
  },
  "first-run-phone-ready": {
    mock: { firstRun: true, device: "phone" },
    steps: [firstRunNext, firstRunNext],
    touch: true,
  },
};
const PHONE_SIZES = { portrait: [390, 844], landscape: [844, 390] };
for (const [screen, s] of Object.entries(PHONE))
  for (const theme of THEMES)
    for (const [size, [width, height]] of Object.entries(PHONE_SIZES)) {
      if (screen.startsWith("first-run") && size === "landscape") continue;
      SCENARIOS[`shell-${screen}-${theme}-${size}`] = {
        ...s,
        mock: { ...s.mock, theme },
        width,
        height,
      };
    }

// Controls (C01–C04, E05), stream E of #62: every view and state, in the three themes, at the
// smallest (1024×640) and a large (1920×1080) window. Steps find elements by role, ARIA label or
// English text, never by a scoped class, so the same steps drive the code before and after.
const pointerPress = (expr) => `__press(${expr})`;
const button = (text) =>
  `[...document.querySelectorAll('button, [role=radio]')].find(b => b.textContent.includes(${JSON.stringify(text)}))`;
const tab = (n) =>
  pointerPress(`document.querySelectorAll('[role=tab]')[${n}]`);
const padState = (held, axes = [0, 0, 0, 0, 0, 0]) =>
  `__mockEmit('emu://gamepad-state',{ pads: [{ id: 1, held: ${JSON.stringify(held)}, axes: ${JSON.stringify(axes)} }] })`;
// The Kit's capture field (`ed-capture`): a remap row's, or a shortcut's on «Scorciatoie».
const capture = (n) =>
  pointerPress(`document.querySelectorAll('main [data-slot="ed-capture"]')[${n}]`);
const remapChip = capture;
const shortcutChange = capture;
const keyboard = pointerPress(button("Keyboard"));
const CONTROLS = {
  e05: { pads: false, steps: [] },
  overview: { steps: [] },
  "overview-held": { steps: [padState(["south", "r1"])] },
  "overview-keyboard": { steps: [keyboard] },
  remap: { steps: [pointerPress(button("Remap buttons"))] },
  "remap-capture": {
    steps: [pointerPress(button("Remap buttons")), remapChip(1)],
  },
  "remap-conflict": {
    steps: [
      pointerPress(button("Remap buttons")),
      remapChip(1),
      padState(["east"]),
    ],
  },
  "remap-held": {
    steps: [pointerPress(button("Remap buttons")), padState(["west", "l2"])],
  },
  "remap-keyboard": {
    steps: [keyboard, pointerPress(button("Remap keys"))],
  },
  shortcuts: { steps: [pointerPress(button("Edit shortcuts"))] },
  "shortcuts-capture": {
    steps: [pointerPress(button("Edit shortcuts")), shortcutChange(1)],
  },
  "shortcuts-conflict": {
    steps: [
      pointerPress(button("Edit shortcuts")),
      shortcutChange(1),
      padState(["l1"]),
    ],
  },
  "shortcuts-keyboard": {
    steps: [keyboard, pointerPress(button("Edit shortcuts"))],
  },
  sticks: {
    steps: [
      pointerPress(button("Sticks and triggers")),
      padState([], [16000, -8000, 0, 0, 0, 0]),
    ],
  },
  "sticks-live": {
    steps: [
      pointerPress(button("Sticks and triggers")),
      padState([], [-32767, 32767, 0, 0, 0, 0]),
      `document.querySelectorAll('main').forEach(m => (m.scrollTop = 99999))`,
    ],
  },
  "sticks-tab": { steps: [pointerPress(button("Remap buttons")), tab(2)] },
};
for (const [view, c] of Object.entries(CONTROLS)) {
  for (const theme of ["dark", "black", "light"]) {
    for (const [size, [width, height]] of Object.entries(SIZES)) {
      SCENARIOS[`controls-${view}-${theme}-${size}`] = {
        // The desktop's layout fixed: with a controller connected, Automatica would ask the TV
        // question (#30) over the section.
        // The real catalogue: the mock's own schema has no «Controller e tastiera» page.
        mock: {
          theme,
          pads: c.pads ?? true,
          lang: "en",
          ui: "desktop",
          fullCatalog: true,
        },
        steps: [...toControls, ...c.steps],
        width,
        height,
      };
    }
  }
}

// Game details (L04, #120), opened from a Library cover (its label in English or Italian, the
// browser's language): the three tabs («Impostazioni» only with settings of the game's own), the
// Cloud row's states (#190), the «…» menu, the focus ring, the sticky tab row, in each theme at
// the smallest and the largest window; plus the phone upright (360 × 780) and on its side
// (780 × 360). Named `details-<state>-<theme>-<size>` and `details-phone-<state>-<p780|l780>`.
const openDetails = (title) =>
  `[...document.querySelectorAll('[aria-label]')].find(b => ['Open the details of ${title}', 'Apri i dettagli di ${title}'].includes(b.getAttribute('aria-label'))).click()`;
// A tab by position (negative: from the end): mousedown for Reka's trigger, click for a plain button.
const detailsTab = (n) =>
  `(() => { const all = [...document.querySelectorAll('[role=tab]')]; const t = all.at(${n}); if (!t) return false; t.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 })); t.click(); return true })()`;
const showFocus = `document.documentElement.setAttribute('data-nav', '')`;
// The details page's own scroller (the tab row's nearest scrolling ancestor) scrolled to `top`.
const detailsScroll = (top) =>
  `(() => { let el = document.querySelector('[role=tablist]')?.parentElement; while (el && getComputedStyle(el).overflowY !== 'auto') el = el.parentElement; el?.scrollTo(0, ${top}); return !!el })()`;
// #191: the tab row's place on screen kept before a change of tab, then checked after it.
const keepTabRow = `(() => { const r = document.querySelector('[role=tablist]'); window.__tabTop = r.getBoundingClientRect().top; return true })()`;
const tabRowKept = `Math.abs(document.querySelector('[role=tablist]').getBoundingClientRect().top - window.__tabTop) < 1`;
const filled = { gameSaves: true, gameOverrides: true };
const tabState = (title, tab, mock = {}) => ({
  mock,
  steps: [openDetails(title), ...(tab === null ? [] : [detailsTab(tab)])],
});
// The page scrolled down past the hero, then another tab: the tab row stays where it stuck.
const switchScrolled = (title, tab, mock) => ({
  mock,
  steps: [
    openDetails(title),
    detailsScroll("1e6"),
    keepTabRow,
    detailsTab(tab),
    tabRowKept,
  ],
});
const DETAILS_STATES = {
  saves: { mock: filled, steps: [openDetails("Pocket Quest Advance")] },
  "saves-empty": tabState("Tiny Blocks", null),
  "saves-cloud-in": tabState("Pocket Quest Advance", null, {
    ...filled,
    cloud: "in",
  }),
  "saves-cloud-pending": tabState("Pocket Quest Advance", null, {
    ...filled,
    cloud: "in",
    gameCloud: "pending",
  }),
  "saves-cloud-conflict": tabState("Pocket Quest Advance", null, {
    ...filled,
    cloud: "conflict",
    gameCloud: "conflict",
  }),
  "saves-cloud-never": tabState("Pocket Quest Advance", null, {
    ...filled,
    cloud: "in",
    gameCloud: "never",
  }),
  settings: tabState("Pocket Quest Advance", 1, filled),
  "settings-reset-all": {
    mock: filled,
    steps: [
      openDetails("Pocket Quest Advance"),
      detailsTab(1),
      `(() => { const b = [...document.querySelectorAll('button')].find(e => /^(Reset all|Ripristina tutte)$/.test(e.textContent.trim())); b?.click(); return !!b })()`,
    ],
  },
  "no-settings-tab": tabState("Tiny Blocks", null),
  info: tabState("Pocket Quest Advance", -1, filled),
  "info-cloud-in": tabState("Pocket Quest Advance", -1, {
    ...filled,
    cloud: "in",
  }),
  "info-versions": tabState("Dual Screen Tales", -1, { versions: true }),
  menu: {
    mock: {},
    steps: [
      openDetails("Pocket Quest Advance"),
      `document.querySelector('[aria-haspopup=menu]').click()`,
    ],
  },
  // The details page scrolled by 300 px and to the bottom: the tab row keeps its height
  // (Trello #64) and stays at the top (sticky).
  "scroll-300": {
    mock: filled,
    steps: [openDetails("Pocket Quest Advance"), detailsScroll("300")],
  },
  "scroll-end": {
    mock: filled,
    steps: [openDetails("Pocket Quest Advance"), detailsScroll("1e6")],
  },
  // #191: a change of tab never moves the page.
  "switch-scrolled": switchScrolled("Pocket Quest Advance", -1, filled),
  // The focus ring on «Riprendi» (focused on opening), then on a tab.
  focus: {
    mock: filled,
    steps: [openDetails("Pocket Quest Advance"), showFocus],
    focus: true,
  },
  "focus-tab": {
    mock: filled,
    steps: [
      openDetails("Pocket Quest Advance"),
      detailsTab(1),
      showFocus,
      `document.querySelectorAll('[role=tab]')[2].focus()`,
    ],
    focus: true,
  },
};
const DETAILS_THEMES = { dark: undefined, black: "black", light: "light" };
for (const [state, s] of Object.entries(DETAILS_STATES)) {
  for (const [themeName, theme] of Object.entries(DETAILS_THEMES)) {
    for (const [sizeName, [width, height]] of Object.entries(SIZES)) {
      SCENARIOS[`details-${state}-${themeName}-${sizeName}`] = {
        ...s,
        mock: { ...s.mock, theme },
        width,
        height,
      };
    }
  }
}
// The phone, upright and on its side, in Italian (the owner's language), dark.
const DETAILS_PHONE = {
  p780: {
    width: 360,
    height: 780,
    orientation: { type: "portraitPrimary", angle: 0 },
  },
  l780: {
    width: 780,
    height: 360,
    orientation: { type: "landscapePrimary", angle: 90 },
  },
};
for (const [state, s] of Object.entries(DETAILS_STATES)) {
  if (state.startsWith("focus")) continue;
  for (const [size, frame] of Object.entries(DETAILS_PHONE)) {
    SCENARIOS[`details-phone-${state}-${size}`] = {
      ...s,
      mock: { ...s.mock, device: "phone", lang: "it" },
      touch: true,
      ...frame,
    };
  }
}

// Details at the windows #224 is measured at: 1280 × 800 and 640 × 480 (desktop), 360 × 780 (phone).
for (const [sizeName, [width, height]] of Object.entries({
  w1280: [1280, 800],
  w640: [640, 480],
})) {
  for (const [state, s] of Object.entries({
    saves: DETAILS_STATES.saves,
    info: tabState("Pocket Quest Advance", 2, {
      ...filled,
      cloud: "in",
      gameCloud: "synced",
    }),
  }))
    SCENARIOS[`details-rules-${state}-${sizeName}`] = { ...s, width, height };
}
SCENARIOS["details-rules-saves-phone"] = {
  ...DETAILS_STATES.saves,
  mock: { ...filled, device: "phone", lang: "it" },
  touch: true,
  ...DETAILS_PHONE.p780,
};
SCENARIOS["details-rules-saves-empty-w1280"] = {
  ...tabState("Tiny Blocks", null),
  width: 1280,
  height: 800,
};
SCENARIOS["details-rules-saves-page-w1280"] = {
  mock: { saves: true },
  steps: [toSaves],
  width: 1280,
  height: 800,
};

// Settings (T01-T19, SettingRow, SettingSelect), on the rich mock schema (every kind of row), in
// the three themes at the smallest and the largest window. Names are the Italian ones: headless
// Chrome on the owner's machine reports an Italian locale. The helpers work on the old and the
// new markup alike: they find things by text, aria and role, never by a screen's class names.
const SETTINGS_HELPERS = `(() => {
  const byText = (sel, text) =>
    [...document.querySelectorAll(sel)].find((b) => b.textContent.trim().startsWith(text));
  window.__clickText = (sel, text) => { const b = byText(sel, text); b && b.click(); return !!b };
  // A select field by its accessible name: Reka's trigger opens on pointerdown, the old one on click.
  window.__openSelect = (label) => {
    const f = document.querySelector('[aria-label="' + label + '"][aria-expanded]');
    if (!f) return false;
    if (f.dataset.slot === 'select-trigger')
      f.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, pointerType: 'mouse' }));
    else f.click();
    return true;
  };
  window.__search = (q) => {
    const i = document.querySelector('input[type=search]');
    i.value = q;
    i.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  };
  // The row's own button with no text and no role (a multi row's «edit the list»).
  window.__rowBareButton = (name) => {
    let el = [...document.querySelectorAll('main span, main div')].find((e) => e.textContent.trim() === name);
    while (el) {
      const b = [...el.querySelectorAll('button')].find(
        (x) => !x.textContent.trim() && !x.getAttribute('role') && !x.getAttribute('aria-label'),
      );
      if (b) { b.click(); return true }
      el = el.parentElement;
    }
    return false;
  };
  return true;
})()`;
const page_ = (name) => `__clickText('nav button', ${JSON.stringify(name)})`;
const consoleLevel = `(() => { const r = document.querySelectorAll('[data-slot="ed-scope__hit"]')[1]; r && r.click(); return !!r })()`;
// «Solo questo gioco»: back to the library, a game's details, «…» › «Impostazioni solo per questo
// gioco» (#120).
const gameLevel = [
  toLibrary,
  `(() => { const b = document.querySelector('[aria-label^="Apri i dettagli di"]'); b && b.click(); return !!b })()`,
  `(() => { const b = document.querySelector('main [aria-haspopup=menu]'); b?.click(); return !!b })()`,
  `__clickText('[role=menuitem] button, [role=menuitem]', "Impostazioni solo per questo gioco")`,
];
const SETTINGS_SCENES = {
  overview: [],
  "game-overview": gameLevel,
  "video-game": [...gameLevel, page_("Video")],
  "general-game": [...gameLevel, page_("Generale")],
  general: [page_("Generale")],
  video: [page_("Video")],
  "video-console": [page_("Video"), consoleLevel],
  "video-select-open": [page_("Video"), `__openSelect("Proporzioni")`],
  "scope-select-open": [
    page_("Video"),
    consoleLevel,
    `__openSelect("Scegli la console")`,
  ],
  "only-changed": [
    page_("Video"),
    `document.querySelector('[role=region] [role=switch]').click()`,
  ],
  fx: [page_("Effetti schermo")],
  "fx-console": [page_("Effetti schermo"), consoleLevel],
  a11y: [page_("Accessibilità")],
  "a11y-chips-edit": [
    page_("Accessibilità"),
    `__rowBareButton("Filtro per il daltonismo sul gioco")`,
  ],
  library: [page_("Libreria")],
  presets: [page_("Preimpostazioni")],
  pad: [page_("Controller e tastiera")],
  bios: [page_("BIOS e firmware")],
  online: [page_("Online e integrazioni")],
  "search-hits": [`__search("sync")`],
  "search-none": [`__search("zzzz")`],
};
// The same at 110% interface scale (CSS zoom): the select lists are placed through Floating UI.
for (const scene of ["video-select-open", "scope-select-open", "a11y"])
  SCENARIOS[`set-${scene}-zoom110`] = {
    mock: { richSettings: true, textsize: 110 },
    steps: [SETTINGS_HELPERS, toSettings, ...SETTINGS_SCENES[scene]],
    width: 1280,
    height: 800,
    stepMs: 600,
  };
const SET_SIZES = { s: [1024, 640], l: [1920, 1080] };
for (const theme of ["dark", "black", "light"])
  for (const [size, [width, height]] of Object.entries(SET_SIZES))
    for (const [scene, steps] of Object.entries(SETTINGS_SCENES))
      SCENARIOS[`set-${scene}-${theme}-${size}`] = {
        mock: { theme, richSettings: true },
        steps: [SETTINGS_HELPERS, toSettings, ...steps],
        width,
        height,
        stepMs: 600,
      };
// The other screens that render a setting row or a select field: the Controls tabs (C03, C04),
// the quick menu's speeds (G16) and the first run's language.
// A controller connected, then the overview's way into that tab.
const padTab = (button) => [
  ...toControls,
  `__clickText('button', ${JSON.stringify(button)})`,
];
const esc = `window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true }))`;
const ROW_HOSTS = {
  // `ui: "desktop"`: with a controller, Automatica would ask the TV question (#30) over them.
  "ctl-shortcuts": {
    pad: true,
    ui: "desktop",
    fullCatalog: true,
    steps: padTab("Modifica le scorciatoie"),
  },
  "ctl-sticks": {
    pad: true,
    ui: "desktop",
    fullCatalog: true,
    steps: padTab("Stick e grilletti"),
  },
  "qm-home": { inGame: true, steps: [esc] },
  "qm-speed": {
    inGame: true,
    steps: [esc, `__clickText('button', "Imposta le velocità")`],
  },
  "first-run": { firstRun: true, steps: [] },
  "first-run-lang-open": {
    firstRun: true,
    steps: [`__openSelect(${JSON.stringify("Lingua")})`],
  },
};
for (const theme of ["dark", "light"])
  for (const [name, { steps, ...mock }] of Object.entries(ROW_HOSTS))
    SCENARIOS[`set-host-${name}-${theme}`] = {
      mock: { theme, richSettings: true, ...mock },
      steps: [SETTINGS_HELPERS, ...steps],
      stepMs: 600,
    };

// TV mode (#30): fixed with a controller (`ui: "tv"`, `pads`: the Xbox glyphs) or without one
// (`ui: "tv"` alone: the Nintendo letters). At Automatica a controller asks first (the `ask-*`
// scenarios: the question at startup, then the last controller gone in TV). Steps play the
// controller (`emu://nav`, `emu://menu`). At 1280 × 720, 1920 × 1080 (the mockup's) and
// 3840 × 2160, for the «no empty space» rule; `focus` shows the TV focus ring.
const nav = (action) => `window.__emit('emu://nav', { action: '${action}' })`;
const TV_AUTO = { ui: "tv", pads: true };
const padGone = `window.__emit('emu://gamepad-disconnected', { id: 1, name: 'Xbox Wireless Controller', family: 'xbox', vendor: 1118, product: 2835, battery: 80 })`;
const TV = {
  "ask-connect": { mock: { pads: true }, steps: [], focus: true },
  "ask-disconnect": {
    mock: { pads: true },
    steps: [nav("confirm"), padGone],
    focus: true,
  },
  "ask-game": { mock: { pads: true, game: "gba" }, steps: [], focus: true },
  lib: { mock: TV_AUTO, steps: [] },
  "lib-nopad": { mock: { ui: "tv" }, steps: [] },
  "lib-shelf": {
    mock: TV_AUTO,
    steps: [nav("down"), nav("right"), nav("right")],
    focus: true,
  },
  "lib-shelf2": {
    mock: TV_AUTO,
    steps: [nav("down"), nav("down"), nav("right")],
    focus: true,
  },
  // A library of thousands loads later: the steps wait for it.
  "lib-many": {
    mock: { ...TV_AUTO, manyGames: 3000 },
    steps: [
      `new Promise((r) => setTimeout(r, 3000))`,
      nav("down"),
      nav("down"),
      nav("right"),
      `document.activeElement?.getAttribute('aria-label') ?? 'none'`,
    ],
    focus: true,
  },
  // #102: «Dual Screen Tales» in three versions, one tile on its console's shelf.
  "lib-versions": {
    mock: { ...TV_AUTO, versions: true },
    // Hero, «Continua a giocare», «Preferiti», Game Boy, Game Boy Color, GBA, then DS.
    steps: [
      nav("down"),
      nav("down"),
      nav("down"),
      nav("down"),
      nav("down"),
      nav("down"),
    ],
    focus: true,
  },
  saves: { mock: TV_AUTO, steps: [nav("next")] },
  settings: { mock: TV_AUTO, steps: [nav("prev")] },
  // Settings in TV (#30, option B: the pages on the left, large rows on the right): every kind
  // of row (`richSettings`, `wiredSettings`), a row's value stepped with ◀ ▶, the full-screen
  // sheet of a long choice (the screen effects' six), and the scope's sheet.
  "settings-rows": {
    mock: { ...TV_AUTO, richSettings: true, wiredSettings: true },
    steps: [
      nav("prev"),
      nav("right"),
      nav("down"),
      nav("down"),
      nav("down"),
      nav("right"),
    ],
    focus: true,
  },
  "settings-sheet": {
    mock: { ...TV_AUTO, richSettings: true, wiredSettings: true },
    steps: [
      nav("prev"),
      nav("down"),
      nav("confirm"),
      nav("right"),
      nav("down"),
      nav("confirm"),
    ],
    focus: true,
  },
  "settings-scope": {
    mock: { ...TV_AUTO, richSettings: true, wiredSettings: true },
    steps: [nav("prev"), nav("right"), nav("confirm")],
    focus: true,
  },
  qm: {
    mock: { ...TV_AUTO, game: "nds", slots: "full" },
    steps: [`window.__emit('emu://menu')`],
  },
  desktop: { mock: { pads: true }, steps: [] },
};
const TV_SIZES = {
  "720p": [1280, 720],
  "1080p": [1920, 1080],
  "4k": [3840, 2160],
};
for (const [name, s] of Object.entries(TV))
  for (const theme of ["dark", "light"])
    for (const [size, [width, height]] of Object.entries(TV_SIZES))
      SCENARIOS[`tv-${name}-${theme}-${size}`] = {
        mock: { ...s.mock, theme },
        steps: s.steps,
        focus: s.focus,
        width,
        height,
      };

// The desktop interface's size (#240, `general.uiscale`): Automatica grows it with the window, the
// library, Settings (its first page, where the setting is) and a game's details at the sizes the
// card names, then a fixed 150 % in the smallest, and the phone, which keeps its own density.
const UISCALE = {
  library: { mock: {}, steps: [] },
  settings: { mock: {}, steps: [toSettings] },
  details: {
    mock: {},
    steps: [`document.querySelector('[data-game] button').click()`],
  },
};
for (const [name, s] of Object.entries(UISCALE))
  for (const [width, height] of [
    [1280, 800],
    [1920, 1080],
    [2560, 1440],
    [640, 480],
  ])
    SCENARIOS[`uiscale-${name}-${width}x${height}`] = {
      ...s,
      mock: { ...s.mock, lang: "it" },
      width,
      height,
    };
for (const name of ["library", "settings"])
  SCENARIOS[`uiscale-${name}-150-1280x800`] = {
    ...UISCALE[name],
    mock: { ...UISCALE[name].mock, lang: "it", uiscale: "150" },
  };
SCENARIOS["uiscale-library-100-2560x1440"] = {
  mock: { lang: "it", uiscale: "100" },
  steps: [],
  width: 2560,
  height: 1440,
};
SCENARIOS["uiscale-library-phone-360x780"] = {
  mock: { lang: "it", device: "phone" },
  steps: [],
  touch: true,
  width: 360,
  height: 780,
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// `visible`: a page in a window of its own (headless: no window on screen, no focus taken). A tab
// opened by /json/new is a background one, hidden: it draws no frame, so a real touch event
// (`Input.dispatchTouchEvent`, which waits for the next frame) never comes back (the swipe steps).
async function newTarget(visible) {
  if (!visible) {
    const res = await fetch(`http://127.0.0.1:${cdpPort}/json/new?about:blank`, {
      method: "PUT",
    });
    return res.json();
  }
  const version = await (
    await fetch(`http://127.0.0.1:${cdpPort}/json/version`)
  ).json();
  const browser = new WebSocket(version.webSocketDebuggerUrl);
  await new Promise((ok, ko) => {
    browser.onopen = ok;
    browser.onerror = ko;
  });
  const created = await new Promise((ok) => {
    browser.onmessage = (m) => ok(JSON.parse(m.data).result);
    browser.send(
      JSON.stringify({
        id: 1,
        method: "Target.createTarget",
        params: { url: "about:blank", newWindow: true },
      }),
    );
  });
  browser.close();
  const list = await (
    await fetch(`http://127.0.0.1:${cdpPort}/json/list`)
  ).json();
  return list.find((t) => t.id === created.targetId);
}

async function page(visible = false) {
  const target = await newTarget(visible);
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((ok, ko) => {
    ws.onopen = ok;
    ws.onerror = ko;
  });
  let id = 0;
  const pending = new Map();
  // The page's errors and warnings (`console.error` / `console.warn`, uncaught exceptions): a
  // stale mock shows here first (an unexpected error reaches the user only as the generic toast).
  const problems = [];
  const text = (args) =>
    args
      .map((a) => a.value ?? a.description ?? a.type)
      .join(" ")
      .slice(0, 300);
  ws.onmessage = (m) => {
    const msg = JSON.parse(m.data);
    if (msg.id && pending.has(msg.id)) {
      pending.get(msg.id)(msg);
      pending.delete(msg.id);
    }
    if (
      msg.method === "Runtime.consoleAPICalled" &&
      ["error", "warning"].includes(msg.params.type)
    )
      problems.push(`${msg.params.type}: ${text(msg.params.args)}`);
    if (msg.method === "Runtime.exceptionThrown")
      problems.push(
        `exception: ${msg.params.exceptionDetails.exception?.description ?? msg.params.exceptionDetails.text}`.slice(
          0,
          300,
        ),
      );
  };
  const send = (method, params = {}) =>
    new Promise((ok) => {
      const n = ++id;
      pending.set(n, ok);
      ws.send(JSON.stringify({ id: n, method, params }));
    });
  const close = async () => {
    ws.close();
    await fetch(`http://127.0.0.1:${cdpPort}/json/close/${target.id}`);
  };
  return { send, close, problems };
}

// Search everywhere and notifications (X01–X03, #32), in Italian as the mockup: the top bar, the
// palette before typing, with results, with none (X02), a setting opened from it (its row lit,
// animations frozen on the lit frame), the bell's panel; dark at both sizes, light at the small
// one, and the phone (magnifier, full-width palette).
// Ridisegno 27: the desk's field (Ctrl K) or the phone's lens in the shell's bar.
const openSearch = `(document.querySelector('[aria-keyshortcuts="Control+K"]') ?? [...document.querySelectorAll('button[aria-haspopup=dialog]')].find(b => /^(Cerca|Search)$/.test(b.getAttribute('aria-label') ?? ''))).click()`;
const typeQuery = (q) =>
  `(() => { const i = document.querySelector('[role=dialog] input'); if (!i) return false; i.value = ${JSON.stringify(q)}; i.dispatchEvent(new Event('input', { bubbles: true })) })()`;
// Taken by the field (cancelled), so `dispatchEvent` answers false: the step answers true.
const enterInQuery = `(document.querySelector('[role=dialog] input').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true, cancelable: true })), true)`;
const openBell = `document.querySelector('button[aria-label*="otifich"]').click()`;
const SEARCH = {
  topbar: { steps: [] },
  open: { steps: [openSearch] },
  results: { steps: [openSearch, typeQuery("schermi")] },
  none: { steps: [openSearch, typeQuery("tearing")] },
  lit: {
    steps: [openSearch, typeQuery("sincron"), enterInQuery],
    freeze: true,
  },
  bell: { steps: [openBell] },
};
for (const [screen, s] of Object.entries(SEARCH))
  for (const [variant, theme, size] of [
    ["dark-small", "dark", "small"],
    ["dark-large", "dark", "large"],
    ["light-small", "light", "small"],
  ]) {
    const [width, height] = SIZES[size];
    SCENARIOS[`search-${screen}-${variant}`] = {
      ...s,
      mock: { theme, lang: "it", search: true, notifications: true },
      width,
      height,
    };
  }
for (const screen of ["topbar", "results", "bell"])
  SCENARIOS[`search-${screen}-phone`] = {
    ...SEARCH[screen],
    mock: { lang: "it", search: true, notifications: true, device: "phone" },
    touch: true,
    width: 390,
    height: 844,
  };

// Real notifications (#386, mockup A): the bell's panel on the computer, its filter «Da fare»,
// the phone's page, and a notification arriving (a banner on the computer and on the phone).
const arriving = `window.__emit('notifications://changed', [{ id: 9, at: Date.now(), read: false, notice: { kind: 'savesNotUploaded', game: 'gba:05', title: 'Star Pilot' } }])`;
const NOTICE_DESK = { mock: { theme: "dark", lang: "it", notifications: true }, width: 1280, height: 800 };
const NOTICE_PHONE = {
  mock: { lang: "it", notifications: true, device: "phone" },
  touch: true,
  width: 360,
  height: 780,
};
SCENARIOS["notice-bell"] = { ...NOTICE_DESK, steps: [openBell] };
SCENARIOS["notice-bell-todo"] = {
  ...NOTICE_DESK,
  steps: [openBell, `[...document.querySelectorAll('button')].find(b => /^Da fare/.test(b.textContent.trim())).click()`],
};
SCENARIOS["notice-phone"] = { ...NOTICE_PHONE, steps: [openBell] };
// The filters' spacing at the edges (frame a13-012, the filter «Non lette» chosen), upright and on its side.
const unreadFilter = `[...document.querySelectorAll('button')].find(b => /^Non lette/.test(b.textContent.trim())).click()`;
SCENARIOS["notice-phone-unread"] = { ...NOTICE_PHONE, steps: [openBell, unreadFilter] };
SCENARIOS["notice-phone-unread-empty"] = {
  ...NOTICE_PHONE,
  steps: [openBell, `window.__emit('notifications://changed', [{ id: 3, at: Date.now() - 60000, read: true, notice: { kind: 'gamesFound', count: 3 } }])`, unreadFilter],
};
SCENARIOS["notice-side-unread"] = { ...NOTICE_PHONE, width: 780, height: 360, steps: [openBell, unreadFilter] };
// #386: «Elimina tutte» and its confirm, on the computer and the phone (upright and on its side);
// TV's head with the bell, and its panel.
const toClearAll = `([...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Elimina tutte').scrollIntoView(), true)`;
const askClearAll = `[...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Elimina tutte').click()`;
SCENARIOS["notice-clear-all"] = { ...NOTICE_DESK, steps: [openBell, toClearAll] };
SCENARIOS["notice-clear-all-ask"] = { ...NOTICE_DESK, steps: [openBell, askClearAll] };
// Confirmed: `notifications_clear_all` among the calls printed (the mock keeps its list).
SCENARIOS["notice-clear-all-done"] = {
  ...NOTICE_DESK,
  steps: [openBell, askClearAll, `[...document.querySelectorAll('button')].filter(b => b.textContent.trim() === 'Elimina tutte').at(-1).click()`],
};
SCENARIOS["notice-clear-all-phone"] = { ...NOTICE_PHONE, steps: [openBell, toClearAll] };
SCENARIOS["notice-clear-all-ask-phone"] = { ...NOTICE_PHONE, steps: [openBell, askClearAll] };
SCENARIOS["notice-clear-all-ask-side"] = { ...NOTICE_PHONE, width: 780, height: 360, steps: [openBell, askClearAll] };
SCENARIOS["notice-clear-all-side"] = { ...NOTICE_PHONE, width: 780, height: 360, steps: [openBell, toClearAll] };
const NOTICE_TV = { mock: { lang: "it", notifications: true, ui: "tv", pads: true, theme: "dark" }, tv: true, width: 1920, height: 1080 };
SCENARIOS["notice-tv-head"] = { ...NOTICE_TV, steps: [] };
// #470 fix round: real pointer presses. `-press-ask`: the question over the panel, still open;
// `-press-done`: confirmed, the list empty and the focus on the filters (PROBE the focus).
const byText = (t, last) =>
  `[...document.querySelectorAll('button')].filter(b => b.textContent.trim() === '${t}')${last ? '.at(-1)' : '[0]'}`;
const pressAsk = [openBell, toClearAll, { press: byText("Elimina tutte") }];
for (const [name, base] of [["desk", NOTICE_DESK], ["phone", NOTICE_PHONE], ["side", { ...NOTICE_PHONE, width: 780, height: 360 }]]) {
  SCENARIOS[`notice-press-ask-${name}`] = { ...base, steps: pressAsk };
  SCENARIOS[`notice-press-done-${name}`] = { ...base, steps: [...pressAsk, { press: byText("Elimina tutte", true) }] };
  SCENARIOS[`notice-press-cancel-${name}`] = { ...base, steps: [...pressAsk, { press: byText("Annulla", true) }] };
}
SCENARIOS["notice-tv-open"] = { ...NOTICE_TV, steps: [openBell] };
SCENARIOS["notice-banner"] = { ...NOTICE_DESK, steps: [arriving] };
SCENARIOS["notice-banner-phone"] = { ...NOTICE_PHONE, steps: [arriving] };
// Ridisegno 27: X06 on the phone, its Dialog (the desk's Banner is `desk-update`, TV `tv-update`).
SCENARIOS["phone-update"] = {
  ...NOTICE_PHONE,
  mock: { lang: "it", update: true, device: "phone" },
  steps: [],
};
// Ridisegno 27: the phone's swipe to remove, with a finger's real touch events: the bell's sheet,
// then the first row dragged 200 px to the left in 20 moves. The mock answers the removal without
// changing its list: the proof is `notifications_remove` among the calls printed. `-up`: the same
// drag upwards (a scroll, no removal).
SCENARIOS["r27-swipe-phone"] = {
  ...NOTICE_PHONE,
  steps: [openBell, { swipe: "[role=dialog] [data-slot=ed-item]", dx: -200 }],
};
// The control: the same drag with the rows' `touch-pan-y` taken away (the browser takes the drag).
SCENARIOS["r27-swipe-nopan-phone"] = {
  ...NOTICE_PHONE,
  steps: [
    openBell,
    `(document.querySelectorAll('[role=dialog] [data-slot=ed-item]').forEach(e => e.classList.remove('touch-pan-y')), true)`,
    { swipe: "[role=dialog] [data-slot=ed-item]", dx: -200 },
  ],
};
// In game: a notice arriving and a toast (a controller gone) at the same moment: one host, one
// after the other, never drawn on each other.
SCENARIOS["r27-game-notice"] = {
  mock: { game: true, notifications: true, lang: "it" },
  steps: [arriving, padGone],
  stepMs: 200,
};
SCENARIOS["r27-game-notice-alone"] = {
  mock: { game: true, notifications: true, lang: "it" },
  steps: [arriving],
  stepMs: 200,
  width: 1280,
  height: 800,
};
// The sheet with a long one-line text (written into the first row's title and line): it stays
// 360 wide, the texts ellipsed. PROBE the dialog's and the page's widths.
SCENARIOS["r27-long-phone"] = {
  ...NOTICE_PHONE,
  steps: [
    openBell,
    `(document.querySelector('[role=dialog] [data-slot=ed-item]').querySelectorAll('span, p').forEach(e => { if (!e.children.length && e.textContent.trim().length > 8) e.textContent = 'Salvataggi non caricati per Pocket Quest Advance Deluxe Edition: Drive non ha risposto in tempo, riprova più tardi da questa schermata' }), true)`,
  ],
};
SCENARIOS["r27-swipe-up-phone"] = {
  ...NOTICE_PHONE,
  steps: [openBell, { swipe: "[role=dialog] [data-slot=ed-item]", dy: -200 }],
};
// Ridisegno 27: every frame of the card (X01, X02, X03, X06) in the three themes, desk and phone:
// `r27-<screen>-<theme>-<desk|phone>`; TV: `r27-<screen>-tv` (the search opened by Y, its nav
// action; the bell at the head's end, #386).
const R27 = {
  results: { mock: { search: true }, steps: [openSearch, typeQuery("schermi")] },
  none: { mock: { search: true }, steps: [openSearch, typeQuery("qwxz")] },
  bell: { mock: { notifications: true }, steps: [openBell] },
  banner: { mock: { notifications: true }, steps: [arriving] },
  update: { mock: { update: true }, steps: [] },
};
for (const [screen, s] of Object.entries(R27)) {
  for (const theme of THEMES) {
    SCENARIOS[`r27-${screen}-${theme}-desk`] = {
      steps: s.steps,
      mock: { ...s.mock, theme, lang: "it" },
      width: 1280,
      height: 800,
    };
    SCENARIOS[`r27-${screen}-${theme}-phone`] = {
      steps: s.steps,
      mock: { ...s.mock, theme, lang: "it", device: "phone" },
      touch: true,
      width: 360,
      height: 780,
    };
  }
  SCENARIOS[`r27-${screen}-tv`] = {
    steps: s.steps.map((step) => (step === openSearch ? nav("search") : step)),
    mock: { ...s.mock, ui: "tv", pads: true, theme: "dark", lang: "it" },
    tv: true,
    width: 1920,
    height: 1080,
  };
}

// Google Drive sync (#31, #190): the Cloud section signed out / not configured / signed in (the
// games «Questo dispositivo» and «Su cloud», filtered), a conflict and G04, offline (E07), G05,
// G03 in the starting scene, G14's strip, a sync (game 2 of 3) and a game file moving with their
// «Annulla», «Gestisci» and «Cambia cartella», «Come funziona», Settings › Cloud; at the smallest
// and the largest window, a light one and the phone. The mock's `cloud` option sets the status.
// Ridisegno 23: the rail by its words (Controlli left it, so the Cloud's place moved).
const toCloud = shellSection("cloud");
const MIN = 60000;
const clickText = (re) =>
  `[...document.querySelectorAll('main button')].find(b => ${re}.test(b.textContent)).click()`;
// A button of the dialog open, by its text.
const clickDialog = (re) =>
  `[...document.querySelectorAll('[role=dialog] button')].find(b => ${re}.test(b.textContent)).click()`;
const progress = (p) =>
  `__emit('cloud://progress', ${JSON.stringify({ title: null, cancellable: false, step: null, steps: null, ...p })})`;
// Ridisegno 23 (r10 frames): the signed-in page has five tabs; a tab by its words, pressed as the
// mouse presses it (`__press`, as `tab(n)`).
const cloudTab = (re) =>
  pointerPress(
    `[...document.querySelectorAll('main [role=tab]')].find(b => ${re}.test(b.textContent))`,
  );
// A game row's icon action by the start of its accessible name («Carica su Google Drive: …»).
const rowAction = (name) =>
  `document.querySelector('main [aria-label^="${name}"]').click()`;
const CLOUD = {
  out: { mock: { cloud: "out" }, steps: [toCloud] },
  "not-configured": { mock: { cloud: "notConfigured" }, steps: [toCloud] },
  in: { mock: { cloud: "in" }, steps: [toCloud] },
  how: {
    mock: { cloud: "in" },
    steps: [toCloud, cloudTab("/Come funziona/")],
  },
  what: {
    mock: { cloud: "in" },
    steps: [toCloud, cloudTab("/Cosa sincronizzare/")],
  },
  devices: {
    mock: { cloud: "in" },
    steps: [toCloud, cloudTab("/Dispositivi/")],
  },
  activity: {
    mock: { cloud: "in", notifications: true },
    steps: [toCloud, cloudTab("/Attivit/")],
  },
  "activity-empty": {
    mock: { cloud: "in" },
    steps: [toCloud, cloudTab("/Attivit/")],
  },
  "change-folder": {
    mock: { cloud: "in" },
    steps: [toCloud, cloudTab("/Cosa sincronizzare/"), clickText("/^\\s*Cambia\\s*$/")],
  },
  // A game's «Altre azioni» (in both places, two versions): «Scegli la versione», «Rimuovi da Google Drive».
  "row-menu": {
    mock: { cloud: "conflict" },
    steps: [toCloud, rowAction("Altre azioni: Dual Screen Tales")],
  },
  expired: { mock: { cloud: "expired" }, steps: [toCloud] },
  full: { mock: { cloud: "full" }, steps: [toCloud] },
  // A game file going up, 45 % (the row's X and the status line's), and «Sincronizza ora» on a
  // game with its X; neither command answers (`pending`), the progress is the backend's event.
  "upload-progress": {
    mock: { cloud: "in", pending: ["cloud_game_upload"] },
    steps: [
      toCloud,
      rowAction("Carica su Google Drive"),
      progress({
        phase: "uploading",
        game: "gb:03",
        title: "Tiny Blocks",
        cancellable: true,
        done: 471859,
        total: 1048576,
      }),
    ],
  },
  "sync-progress": {
    mock: { cloud: "in", pending: ["cloud_sync_now"] },
    steps: [
      toCloud,
      clickText("/Sincronizza ora/"),
      progress({
        phase: "syncing",
        game: "nds:02",
        title: "Dual Screen Tales",
        cancellable: true,
        done: 262144,
        total: 1048576,
        step: 2,
        steps: 3,
      }),
    ],
  },
  conflict: { mock: { cloud: "conflict" }, steps: [toCloud] },
  g04: {
    mock: { cloud: "conflict" },
    steps: [toCloud, clickText("/Scegli la versione/")],
  },
  offline: { mock: { cloud: "offline" }, steps: [toCloud] },
  // Review round: «Tieni entrambe» pressed, Drive never answering: the panel keeps its look (its
  // × stays), the pressed action turns, the sides wait.
  "g04-both": {
    mock: { cloud: "conflict", pending: ["cloud_resolve"] },
    steps: [toCloud, clickText("/Scegli la versione/"), clickDialog("/Tieni entrambe/")],
  },
  // Review round: the games' search with a word typed, and a console Chip turned on.
  "games-search": {
    mock: { cloud: "in" },
    steps: [
      toCloud,
      `(() => { const i = document.querySelector('main [data-slot="ed-input"] input'); i.value = 'tales'; i.dispatchEvent(new Event('input', { bubbles: true })) })()`,
    ],
  },
  "games-chip": {
    mock: { cloud: "in" },
    steps: [toCloud, `document.querySelector('main [data-slot="ed-chip"]').click()`],
  },
  g05: {
    mock: { cloud: "in" },
    steps: [
      `__emit('cloud://in-use', { id: 'nds:02', inUse: { kind: 'elsewhere', name: 'Galaxy A71', since: Date.now() - 12 * ${MIN}, beat: Date.now() } })`,
    ],
  },
  g03: {
    mock: { cloud: "in" },
    steps: [
      `import('/src/components/game/gameFlow.ts').then(m => { m.flow.launching = { title: 'Dual Screen Tales', colour: '#7a3b8c' } })`,
      progress({
        phase: "pulling",
        game: "nds:02",
        done: 300000,
        total: 1000000,
      }),
    ],
  },
  g14: {
    mock: { cloud: "in" },
    steps: [progress({ phase: "pushing", game: "gba:01", done: 0, total: 0 })],
    freeze: true,
  },
  // The user's own Drive actions still running (`pending`: never answered): the list read for the
  // first time, a game's «Carica», «Sincronizza ora».
  "games-loading": {
    mock: { cloud: "in", pending: ["cloud_games"] },
    steps: [toCloud],
  },
  "games-busy": {
    mock: { cloud: "in", pending: ["cloud_game_upload"] },
    steps: [toCloud, rowAction("Carica su Google Drive")],
  },
  "sync-busy": {
    mock: { cloud: "in", pending: ["cloud_sync_now"] },
    steps: [
      toCloud,
      `[...document.querySelectorAll('main button')].find(b => /Sincronizza ora/.test(b.textContent)).click()`,
    ],
  },
  // The Drive folder question after a sign-in (two folders found), and «Rinomina la cartella».
  folder: { mock: { cloud: "folder" }, steps: [toCloud] },
  "folder-rename": {
    mock: { cloud: "in" },
    steps: [toCloud, cloudTab("/Cosa sincronizzare/"), clickText("/^\\s*Rinomina\\s*$/")],
  },
  // G14 on the phone: the top bar's cloud tapped while saves go up opens the status sheet.
  sheet: {
    // The sign is a button on touch only (the desktop's is a status).
    mock: { cloud: "in", device: "phone" },
    steps: [
      progress({ phase: "pushing", game: "gba:01", done: 0, total: 0 }),
      `document.querySelector('[aria-haspopup=dialog][aria-label*="Google Drive"]').click()`,
    ],
  },
};
for (const [screen, s] of Object.entries(CLOUD))
  for (const [size, [width, height]] of Object.entries(SIZES))
    SCENARIOS[`cloud-${screen}-dark-${size}`] = {
      ...s,
      mock: { ...s.mock, lang: "it" },
      width,
      height,
    };
// Ridisegno 23: every r10 frame in the other two themes too, at the large window, and in TV.
const CLOUD_FRAMES = [
  "out",
  "not-configured",
  "in",
  "conflict",
  "offline",
  "expired",
  "full",
  "what",
  "devices",
  "activity",
  "how",
  "g04",
];
for (const screen of CLOUD_FRAMES)
  for (const theme of ["black", "light"])
    SCENARIOS[`cloud-${screen}-${theme}-large`] = {
      ...CLOUD[screen],
      mock: { ...CLOUD[screen].mock, lang: "it", theme },
      width: SIZES.large[0],
      height: SIZES.large[1],
    };
for (const screen of ["in", "conflict", "what", "g04", "g04-both", "change-folder", "expired"])
  SCENARIOS[`cloud-${screen}-tv`] = {
    ...CLOUD[screen],
    mock: { ...CLOUD[screen].mock, lang: "it", ui: "tv", pads: true },
    width: 1920,
    height: 1080,
  };
// Ridisegno 23: the controller's walk through the signed-in page, in every density. Each step
// sends one nav action and records where the focus is; `PROBE='JSON.stringify(window.__walk)'`
// prints the path (the screenshot is the last step).
const walkStep = (a) =>
  `(async () => { window.__emit('emu://nav', { action: '${a}' }); await new Promise(r => setTimeout(r, 300)); const e = document.activeElement; (window.__walk ??= []).push('${a}>' + (e?.getAttribute('aria-label') || e?.textContent?.trim().replace(/\\s+/g, ' ').slice(0, 32) || e?.tagName)); })()`;
const WALK = ["down", "down", "down", "right", "next", "down", "down", "next", "next", "down", "prev", "prev", "prev", "prev", "down", "down", "more", "back", "up", "up", "up"];
for (const [density, mock, width, height] of [
  // `ui: "desktop"`: a controller at Automatica would ask the TV question first.
  ["desk", { ui: "desktop", pads: true }, 1280, 800],
  ["phone", { device: "phone", pads: true }, 360, 780],
  ["side", { device: "phone", pads: true }, 780, 360],
  ["tv", { ui: "tv", pads: true }, 1920, 1080],
])
{
  SCENARIOS[`cloud-walk-${density}`] = {
    mock: { cloud: "conflict", lang: "it", ...mock },
    steps: [toCloud, ...WALK.map(walkStep)],
    stepMs: 200,
    width,
    height,
  };
  // Review round: every tab in turn, four steps down into each, then R1 to the next.
  const TABS5 = [...Array(5)].flatMap((_, i) => [
    "down",
    "down",
    "down",
    "down",
    ...(i < 4 ? ["next"] : []),
  ]);
  SCENARIOS[`cloud-walk5-${density}`] = {
    mock: { cloud: "in", lang: "it", ...mock },
    steps: [toCloud, ...TABS5.map(walkStep)],
    stepMs: 200,
    width,
    height,
  };
  // Ridisegno 27: the controller through the search (opened by its nav action, Y; in TV the
  // on-screen keyboard first) and through the bell's panel (the phone's sheet).
  const touch = density === "phone" || density === "side";
  // As walkStep, with the row's title before the control's name (the rows' «×» share one name).
  const rowStep = (a) =>
    `(async () => { window.__emit('emu://nav', { action: '${a}' }); await new Promise(r => setTimeout(r, 300)); const e = document.activeElement; const row = e?.closest('[data-slot=ed-item]')?.querySelector('[data-slot=ed-item__title]')?.textContent?.trim().slice(0, 24); (window.__walk ??= []).push('${a}>' + (row ? row + ' / ' : '') + (e?.getAttribute('aria-label') || e?.textContent?.trim().replace(/\\s+/g, ' ').slice(0, 32) || e?.tagName)); })()`;
  SCENARIOS[`r27-walk-search-${density}`] = {
    mock: { search: true, lang: "it", ...mock },
    steps: [nav("search"), ...["down", "down", "right", "confirm", "down", "down", "down", "up", "back", "back"].map(walkStep)],
    stepMs: 200,
    touch,
    width,
    height,
  };
  SCENARIOS[`r27-walk-bell-${density}`] = {
    mock: { notifications: true, lang: "it", ...mock },
    steps: [openBell, ...["down", "down", "right", "right", "down", "down", "down", "down", "up", "back"].map(rowStep)],
    stepMs: 200,
    touch,
    width,
    height,
  };
}
// #386: TV, the bell reached with the d-pad from the page (up to the head, right to its end), opened
// with A, a step into the list, B back to the bell.
SCENARIOS["notice-tv-walk"] = {
  mock: { lang: "it", notifications: true, ui: "tv", pads: true, theme: "dark" },
  steps: ["up", "up", "right", "right", "right", "right", "right", "confirm", "down", "back"].map(walkStep),
  stepMs: 200,
  tv: true,
  width: 1920,
  height: 1080,
};
// #470 fix round: TV, the bell walked to and opened, «Elimina tutte» reached by focus and asked with
// A, B in the question: only the question closes, the sheet stays (`__walk` says where the focus is).
SCENARIOS["notice-tv-ask-back"] = {
  mock: { lang: "it", notifications: true, ui: "tv", pads: true, theme: "dark" },
  steps: [
    ...["up", "up", "right", "right", "right", "right", "right", "confirm"].map(walkStep),
    `([...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Elimina tutte').focus(), true)`,
    ...["confirm", "back"].map(walkStep),
  ],
  stepMs: 200,
  tv: true,
  width: 1920,
  height: 1080,
};
// Streamer mode (#243): Cloud, its «Cosa sincronizzare» (the Drive folder) and details › Informazioni,
// off and on, on the desktop and on the phone (360 × 780). The details' file path and the Drive
// folder are what show.
{
  const STREAMER_VIEWS = {
    cloud: { mock: { cloud: "in" }, steps: [toCloud] },
    "cloud-what": CLOUD.what,
    info: tabState("Pocket Quest Advance", -1, { ...filled, cloud: "in" }),
  };
  const STREAMER_SIZES = {
    desk: { width: 1280, height: 800 },
    phone: { width: 360, height: 780, touch: true, device: "phone" },
  };
  for (const [view, v] of Object.entries(STREAMER_VIEWS))
    for (const [size, { device, ...win }] of Object.entries(STREAMER_SIZES))
      for (const on of [false, true])
        SCENARIOS[`streamer-${view}-${on ? "on" : "off"}-${size}`] = {
          ...v,
          ...win,
          mock: {
            ...v.mock,
            lang: "it",
            ...(device ? { device } : {}),
            ...(on ? { streamer: true } : {}),
          },
        };
}
for (const screen of ["out", "in", "g04", "what", "folder", "offline"])
  SCENARIOS[`cloud-${screen}-phone`] = {
    ...CLOUD[screen],
    mock: { ...CLOUD[screen].mock, lang: "it", device: "phone" },
    touch: true,
    width: 390,
    height: 844,
  };

// The Galaxy S23 upright and on its side (360 × 780): the sync's sign in the top bar while saves go
// up (never over the tab bar), and the loaders of the user's own Drive actions.
for (const screen of [
  "g14",
  "games-loading",
  "games-busy",
  "sync-busy",
  "in",
  "offline",
  "upload-progress",
  "sync-progress",
  "change-folder",
  "out",
  "not-configured",
  "expired",
  "full",
  "what",
  "devices",
  "activity",
  "how",
  "conflict",
  "row-menu",
  "g04",
  "g04-both",
  "games-search",
  "games-chip",
  "folder",
  "sheet",
])
  for (const [size, [width, height]] of Object.entries({
    p780: [360, 780],
    l780: [780, 360],
  }))
    SCENARIOS[`cloud-${screen}-phone-${size}`] = {
      ...CLOUD[screen],
      mock: { ...CLOUD[screen].mock, lang: "it", device: "phone" },
      touch: true,
      width,
      height,
    };

// Computer graphic fixes (pc-components: #233 TV dialogs / search / update card / empty library,
// #231 first run, #226 Controls): `pcc-<what>-<size>`; sizes 1280x800, 1920x1080, 2560x1440.
const PCC_SIZES = { 1280: [1280, 800], 1920: [1920, 1080], 2560: [2560, 1440] };
const PCC_TV = { ui: "tv", pads: true, lang: "it", theme: "dark" };
const PCC = {
  "tv-search": {
    mock: { ...PCC_TV, search: true },
    steps: [nav("search")],
    tv: true,
  },
  "tv-update": { mock: { ...PCC_TV, update: true }, steps: [], tv: true },
  "tv-empty": { mock: { ...PCC_TV, emptyLibrary: true }, steps: [], tv: true },
  "desk-empty": { mock: { lang: "it", emptyLibrary: true }, steps: [] },
  "desk-update": { mock: { lang: "it", update: true }, steps: [] },
  "fr-welcome": { mock: { firstRun: true, lang: "it" }, steps: [] },
  "fr-games": { mock: { firstRun: true, lang: "it" }, steps: [firstRunNext] },
  "fr-controller": {
    mock: { firstRun: true, pad: true, lang: "it" },
    steps: [firstRunNext, firstRunNext],
  },
  "fr-ready": {
    mock: { firstRun: true, pad: true, lang: "it" },
    steps: [firstRunNext, firstRunNext, firstRunNext],
  },
  "controls-pad": {
    mock: { pads: true, lang: "it", ui: "desktop", fullCatalog: true },
    steps: toControls,
  },
  "controls-nopad": {
    mock: { lang: "it", fullCatalog: true },
    steps: toControls,
  },
};
for (const [name, s] of Object.entries(PCC))
  for (const [size, [width, height]] of Object.entries(PCC_SIZES))
    if (!s.tv || size === "1920")
      SCENARIOS[`pcc-${name}-${size}`] = { ...s, width, height };

// pc-round-2 (#227 Cloud, #233 TV leftovers, #226 first run): `pcr2-<what>-<size>`.
const PCR2_SIZES = { 1280: [1280, 800], 1920: [1920, 1080] };
const PCR2 = {
  "cloud-out": { mock: { lang: "it", cloud: "out" }, steps: [toCloud] },
  "cloud-in": { mock: { lang: "it", cloud: "in" }, steps: [toCloud] },
  "fr-controller": {
    mock: { firstRun: true, pad: true, lang: "it" },
    steps: [firstRunNext, firstRunNext],
    only: "1280",
  },
  "tv-controls": {
    mock: { ...PCC_TV, fullCatalog: true },
    steps: toControls,
    only: "1920",
  },
  "tv-saves": {
    mock: { ...PCC_TV, saves: true },
    steps: [toSaves],
    only: "1920",
  },
  "tv-lib": { mock: PCC_TV, steps: [], only: "1920" },
  "tv-lib-focus": {
    mock: PCC_TV,
    steps: [nav("down")],
    focus: true,
    only: "1920",
  },
  "tv-settings": {
    mock: { ...PCC_TV, richSettings: true, wiredSettings: true },
    steps: [nav("prev"), nav("right")],
    only: "1920",
  },
};
for (const [name, s] of Object.entries(PCR2))
  for (const [size, [width, height]] of Object.entries(PCR2_SIZES))
    if (!s.only || s.only === size)
      SCENARIOS[`pcr2-${name}-${size}`] = { ...s, width, height };

// Details round (#224 computer, #239 phone): `dr-overview-<played|new>-<1280|1920|640>` the hero of a
// game played and one never played; `dr-info-<p780|l780>` Informazioni of a document game with
// its versions («Dual Screen Tales»), `dr-infofile-<p780|l780>` of one added as a file.
{
  const DR_SIZES = { 1280: [1280, 800], 1920: [1920, 1080], 640: [640, 480] };
  for (const [size, [width, height]] of Object.entries(DR_SIZES))
    for (const [state, title, mock] of [
      ["played", "Pocket Quest Advance", filled],
      ["new", "Colour Runner", {}],
    ])
      SCENARIOS[`dr-overview-${state}-${size}`] = {
        mock: { ...mock, lang: "it" },
        steps: [openDetails(title)],
        width,
        height,
      };
  for (const [size, frame] of Object.entries(DETAILS_PHONE)) {
    SCENARIOS[`dr-info-${size}`] = {
      ...tabState("Dual Screen Tales", -1, { versions: true, android: true }),
      mock: { versions: true, android: true, device: "phone", lang: "it" },
      touch: true,
      ...frame,
    };
    SCENARIOS[`dr-info-streamer-${size}`] = {
      ...tabState("Dual Screen Tales", -1, {}),
      mock: {
        versions: true,
        android: true,
        streamer: true,
        device: "phone",
        lang: "it",
      },
      touch: true,
      ...frame,
    };
    SCENARIOS[`dr-versions-${size}`] = {
      mock: { versions: true, android: true, device: "phone", lang: "it" },
      steps: [
        openDetails("Dual Screen Tales"),
        detailsTab(-1),
        `(() => { const e = [...document.querySelectorAll('main *')].find(e => e.children.length === 0 && /^versioni$/i.test(e.textContent.trim())); e?.scrollIntoView(); return !!e })()`,
      ],
      touch: true,
      ...frame,
    };
    SCENARIOS[`dr-infofile-${size}`] = {
      ...tabState("Tiny Blocks", -1, { android: true }),
      mock: { android: true, device: "phone", lang: "it" },
      touch: true,
      ...frame,
    };
  }
}

// Ridisegno 27, TV: X06's Banner and a Snackbar (a second controller connecting) at the same
// moment (here, where PCC_TV exists).
SCENARIOS["r27-update-toast-tv"] = {
  mock: { ...PCC_TV, update: true },
  tv: true,
  steps: [
    `window.__emit('emu://gamepad-connected', { id: 2, name: '8BitDo Pro 2', family: 'generic', vendor: 11720, product: 24577, battery: null })`,
  ],
  stepMs: 300,
};
// The desktop's X06 Banner and a Snackbar together.
SCENARIOS["r27-update-toast-desk"] = {
  mock: { lang: "it", update: true },
  steps: [padGone],
  stepMs: 300,
};

/** A trusted key press, the pointer moved over an element, or the phone turned (`resize`:
 * [width, height], the way round following it). */
async function act(p, step) {
  if (step.resize) {
    const [width, height] = step.resize;
    await p.send("Emulation.setDeviceMetricsOverride", {
      width,
      height,
      deviceScaleFactor: 1,
      mobile: true,
      screenOrientation:
        width > height
          ? { type: "landscapePrimary", angle: 90 }
          : { type: "portraitPrimary", angle: 0 },
    });
    return;
  }
  if (step.move) {
    const [x, y] = step.move;
    await p.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
    return;
  }
  // Ridisegno 27: a finger's drag over an element (real touch events, many moves), from its
  // middle by `dx` / `dy` CSS px: the phone's swipe on a notification row.
  if (step.swipe) {
    const r = await p.send("Runtime.evaluate", {
      expression: `(() => { const r = document.querySelector(${JSON.stringify(step.swipe)}).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2] })()`,
      returnByValue: true,
    });
    const [x, y] = r.result.result.value;
    const [dx, dy, moves] = [step.dx ?? 0, step.dy ?? 0, step.moves ?? 20];
    const at = (i) => [{ x: x + (dx * i) / moves, y: y + (dy * i) / moves, id: 1 }];
    await p.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: at(0) });
    for (let i = 1; i <= moves; i++) {
      await p.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: at(i) });
      await sleep(16);
    }
    await p.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    return;
  }
  // #470: a real pointer press (down and up at its middle, so the focus moves as a mouse moves it)
  // on the element `press` (an expression) gives.
  if (step.press) {
    const r = await p.send("Runtime.evaluate", {
      expression: `(() => { const r = (${step.press}).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2] })()`,
      returnByValue: true,
    });
    const [x, y] = r.result.result.value;
    await p.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
    for (const type of ["mousePressed", "mouseReleased"])
      await p.send("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });
    return;
  }
  if (step.key) {
    for (const type of ["keyDown", "keyUp"]) {
      await p.send("Input.dispatchKeyEvent", {
        type,
        key: step.key,
        code: step.key,
        windowsVirtualKeyCode:
          { ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40 }[
            step.key
          ] ?? 0,
      });
    }
    return;
  }
  const r = await p.send("Runtime.evaluate", {
    expression: `(() => { const r = document.querySelector(${JSON.stringify(step.hover)}).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2] })()`,
    returnByValue: true,
  });
  const [x, y] = r.result.result.value;
  await p.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
}

// The input display (#242) over each console's game, some buttons held, at the sizes of the shots
// the card asks for. `lang: "en"` (headless Chrome takes the system's language otherwise).
const NO_STICKS = { left: { x: 0, y: 0 }, right: { x: 0, y: 0 } };
const INPUT_DISPLAY = {
  gba: { buttons: ["right", "a", "l"], ...NO_STICKS },
  gb: { buttons: ["up", "b", "start"], ...NO_STICKS },
  nds: { buttons: ["down", "left", "x", "r"], ...NO_STICKS },
  "3ds": {
    buttons: ["up", "a", "b", "l", "r2"],
    left: { x: 70, y: -40 },
    right: { x: -20, y: 85 },
  },
};
for (const [console, inputDisplay] of Object.entries(INPUT_DISPLAY))
  for (const [width, height] of [
    [1280, 800],
    [1920, 1080],
  ])
    SCENARIOS[`input-display-${console}-${width}x${height}`] = {
      mock: { game: console, frame: true, lang: "en", inputDisplay },
      steps: [],
      width,
      height,
    };
SCENARIOS["input-display-3ds-idle-1280x800"] = {
  mock: {
    game: "3ds",
    frame: true,
    lang: "en",
    inputDisplay: { buttons: [], ...NO_STICKS },
  },
  steps: [],
};
SCENARIOS["input-display-gba-hover-1280x800"] = {
  mock: {
    game: "gba",
    frame: true,
    lang: "en",
    inputDisplay: INPUT_DISPLAY.gba,
  },
  steps: [{ hover: "[data-input-display]" }],
};
for (const [name, buttons] of Object.entries({
  up: ["up"],
  down: ["down"],
  left: ["left"],
  right: ["right"],
  "up-right": ["up", "right"],
  "down-left": ["down", "left"],
}))
  SCENARIOS[`input-display-dpad-${name}-1280x800`] = {
    mock: {
      game: "nds",
      frame: true,
      lang: "en",
      inputDisplay: { buttons, ...NO_STICKS },
    },
    steps: [],
  };
SCENARIOS["input-display-gba-left-1280x800"] = {
  mock: {
    game: "gba",
    frame: true,
    lang: "it",
    inputDisplay: INPUT_DISPLAY.gba,
    inputDisplayPlace: { x: 0.03, y: 0.12, w: 0.2, h: 0.2, collapsed: false },
  },
  steps: [],
};

// The key table (#382) at three sizes: low and narrow, low and wide, roomy. The list is shrunk to
// fit the low ones, never scrolled.
for (const [name, place] of Object.entries({
  low: { x: 0.3, y: 0.1, w: 0.25, h: 0.2 },
  "wide-low": { x: 0.1, y: 0.1, w: 0.6, h: 0.18 },
  roomy: { x: 0.1, y: 0.1, w: 0.45, h: 0.8 },
}))
  SCENARIOS[`key-table-${name}-1280x800`] = {
    mock: {
      game: "gba",
      frame: true,
      lang: "it",
      keyTablePlace: { ...place, collapsed: false },
    },
    steps: [],
  };

// The in-game toolbar (#245) over a GBA / DS game: the bar at the top and at the left, the tools at
// two sizes, the right-click menu, «Altro», the two panels, and hover mode before and after the
// pointer comes near. `always` keeps it up for the shot.
const rightClick = (selector) =>
  `(() => { const r = document.querySelector('${selector}').getBoundingClientRect(); document.querySelector('${selector}').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.x + 6, clientY: r.y + 6, button: 2 })) })()`;
const clickTool = (id) => `document.querySelector('[data-tool=${id}]').click()`;
const tbMock = (game, toolbar) => ({ game, frame: true, lang: "en", toolbar });
for (const [width, height] of [
  [1280, 800],
  [1920, 1080],
])
  SCENARIOS[`toolbar-top-gba-${width}x${height}`] = {
    mock: tbMock("gba", { mode: "always" }),
    steps: [],
    width,
    height,
  };
SCENARIOS["toolbar-left-gba-1280x800"] = {
  mock: tbMock("gba", { mode: "always", edge: "left" }),
  steps: [],
};
SCENARIOS["toolbar-bottom-it-1920x1080"] = {
  mock: { ...tbMock("gba", { mode: "always", edge: "bottom" }), lang: "it" },
  steps: [],
  width: 1920,
  height: 1080,
};
SCENARIOS["toolbar-menu-gba-1280x800"] = {
  mock: tbMock("gba", { mode: "always" }),
  steps: [rightClick("[data-toolbar]")],
};
// Ridisegno 29: the options are one Popover; «Strumenti sulla barra» is its body scrolled down.
SCENARIOS["toolbar-menu-tools-gba-1280x800"] = {
  mock: tbMock("gba", { mode: "always" }),
  steps: [
    rightClick("[data-toolbar]"),
    `document.querySelector('[data-slot=ed-popover__body]').scrollTop = 9999`,
  ],
};
SCENARIOS["toolbar-more-nds-1920x1080"] = {
  mock: tbMock("nds", { mode: "always" }),
  steps: [clickTool("more")],
  width: 1920,
  height: 1080,
};
SCENARIOS["toolbar-saves-gba-1280x800"] = {
  mock: tbMock("gba", { mode: "always" }),
  steps: [clickTool("slots")],
};
SCENARIOS["toolbar-speed-gba-1280x800"] = {
  mock: tbMock("gba", { mode: "always" }),
  steps: [clickTool("speed")],
};
SCENARIOS["toolbar-hover-before-gba-1280x800"] = {
  mock: tbMock("gba", { mode: "hover" }),
  steps: [{ move: [640, 300] }],
};
SCENARIOS["toolbar-hover-after-gba-1280x800"] = {
  mock: tbMock("gba", { mode: "hover" }),
  steps: [{ move: [640, 300] }, { move: [640, 2] }],
};
// Ridisegno 29 (stream A): the toolbar on the new design system, a small regression set, one shot
// per part where it once went wrong (`tb29-<part>-<edge>-<w>x<h>-z<zoom>`): the bar, «Altro» at the
// right edge at interface zoom 150 (it ran above the window) with «Muto» on (its mark), the options (right-click), the saves
// panel at zoom 150, the speed panel at 1920. PROBE `window.__tbInside()`: every open panel and menu
// inside the window. The walks (`tb29-walk-*`) play the controller in the options, the saves panel
// and «Altro» and keep the steps in `window.__walk` (PROBE `JSON.stringify(window.__walk)`).
const tbInside = `window.__tbInside = () => JSON.stringify([...document.querySelectorAll('[data-slot=ed-popover], [role=menu]')].map(e => { const r = e.getBoundingClientRect(); return { slot: e.dataset.slot ?? e.getAttribute('role'), inside: r.left >= 0 && r.top >= 0 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1, r: [r.left, r.top, r.right, r.bottom].map(Math.round) } }))`;
for (const [part, steps, edge, width, height, zoom] of [
  ["bar", [], "bottom", 1280, 800, ""],
  ["more", [clickTool("more"), clickTool("mute"), clickTool("more")], "right", 1280, 800, "150"],
  ["options", [rightClick("[data-toolbar]")], "bottom", 1280, 800, ""],
  ["saves", [clickTool("slots")], "bottom", 1280, 800, "150"],
  ["speed", [clickTool("speed")], "top", 1920, 1080, ""],
])
  SCENARIOS[`tb29-${part}-${edge}-${width}x${height}-z${zoom || "auto"}`] = {
    mock: {
      ...tbMock("gba", { mode: "always", edge, tools: part === "more" ? ["pause", "save", "load", "speed", "menu"] : undefined }),
      lang: "it",
      ...(zoom ? { uiscale: zoom } : {}),
    },
    steps: [...steps, tbInside],
    width,
    height,
  };
// Ridisegno 29 (stream C): «Altro» and the speed panel on each edge, one shot each
// (`tb29-edge-<more|speed>-<edge>`): on the left and the right edge they open beside the bar, toward
// the window's centre. PROBE `window.__tbBeside()`: each open panel and menu, its side and whether
// it covers the bar.
const tbBeside = `window.__tbBeside = () => { const b = document.querySelector('[data-toolbar]').getBoundingClientRect(); return JSON.stringify([...document.querySelectorAll('[data-side]')].map(e => { const r = e.getBoundingClientRect(); return { side: e.dataset.side, overBar: r.left < b.right && r.right > b.left && r.top < b.bottom && r.bottom > b.top } })) }`;
for (const edge of ["top", "bottom", "left", "right"])
  for (const [part, tool] of [["more", "more"], ["speed", "speed"]])
    SCENARIOS[`tb29-edge-${part}-${edge}`] = {
      mock: { ...tbMock("gba", { mode: "always", edge }), lang: "it" },
      steps: [clickTool(tool), tbBeside],
    };
const tbWalk = (a) =>
  `(async () => { window.__emit('emu://nav', { action: '${a}' }); await new Promise(r => setTimeout(r, 300)); const e = document.activeElement; (window.__walk ??= []).push('${a}>' + (e?.getAttribute('aria-label') || e?.textContent?.trim().replace(/\\s+/g, ' ').slice(0, 32) || e?.tagName)); })()`;
SCENARIOS["tb29-walk-options-1280x800"] = {
  mock: { ...tbMock("gba", { mode: "always" }), lang: "it" },
  steps: [rightClick("[data-toolbar]"), ...["right", "right", "down", "down", "down", "confirm", "down"].map(tbWalk)],
  focus: true,
};
SCENARIOS["tb29-walk-saves-1280x800"] = {
  mock: { ...tbMock("gba", { mode: "always" }), lang: "it" },
  steps: [clickTool("slots"), ...["right", "confirm", "down", "right", "down"].map(tbWalk)],
  focus: true,
};
SCENARIOS["tb29-walk-more-1280x800"] = {
  mock: { ...tbMock("gba", { mode: "always", tools: ["pause", "save", "load", "menu"] }), lang: "it" },
  steps: [clickTool("more"), ...["down", "down", "down"].map(tbWalk)],
  focus: true,
};
// Ridisegno 25f, review: the desktop Menus (Menu.vue's reference, 4c574355) at interface zoom
// 100 / 125 / 150 (`menuz-<where>-<zoom>`): the «…» brought in its scroll box, its Menu opened,
// then the box scrolled 30 more. PROBE `window.__menuGap()`: the panel against its «…» before and
// after that scroll (the same gap and side = it followed), inside the window, never parked at
// -200%.
const menuOpen = (sel, nth = 0) =>
  `(() => { const t = [...document.querySelectorAll(${JSON.stringify(sel)})].filter(e => e.getClientRects().length)[${nth}]; if (!t) return false; let p = t.parentElement; while (p && !(/(auto|scroll)/.test(getComputedStyle(p).overflowY) && p.scrollHeight > p.clientHeight)) p = p.parentElement; window.__menuBox = p; window.__menuTrigger = t; t.scrollIntoView({ block: 'center' }); t.click(); return true })()`;
const menuMeasure = `(async () => { const m = () => { const t = window.__menuTrigger.getBoundingClientRect(); const c = document.querySelector('[role=menu]'); if (!c) return 'no menu'; const r = c.getBoundingClientRect(); const w = c.closest('[data-reka-popper-content-wrapper]'); const below = r.top >= t.bottom - 1; return { gap: Math.round(below ? r.top - t.bottom : t.top - r.bottom), side: below ? 'below' : 'above', dx: Math.round(r.right - t.right), inWin: r.top >= 0 && r.bottom <= innerHeight + 1 && r.left >= 0 && r.right <= innerWidth + 1, parked: /-200%/.test(w?.style.transform ?? '') } }; await new Promise(r => setTimeout(r, 400)); const before = m(); const box = window.__menuBox; if (box) box.scrollTop += 30; else scrollBy(0, 30); await new Promise(r => setTimeout(r, 1000)); const after = m(); await new Promise(r => setTimeout(r, 2000)); const late = m(); window.__menuGap = () => JSON.stringify({ before, after, late, box: box?.dataset.slot ?? box?.tagName ?? 'window' }); return true })()`;
const MENUZ = {
  saves: { mock: { saves: true }, steps: [toSaves], sel: "main [aria-haspopup=menu]" },
  cloud: { mock: { cloud: "in" }, steps: [toCloud], sel: "main [aria-haspopup=menu]" },
  // «Aggiungi giochi»: the library's first Menu (named by its words, no aria-label).
  addgames: { steps: [], sel: "[aria-haspopup=menu]" },
  cover: { steps: [], sel: "[data-game] [aria-haspopup=menu]", nth: 4 },
  hero: {
    steps: [`document.querySelector('[data-game] button').click()`],
    sel: "main [aria-haspopup=menu]",
  },
  order: {
    mock: { fullCatalog: true },
    steps: [
      toSettings,
      openPage("screens"),
      // At the console's level (the list is set per console), its list opened for editing.
      `(() => { const h = document.querySelectorAll('[data-slot="ed-scope__hit"]')[1]; h?.click(); return !!h })()`,
      `(() => { const b = [...document.querySelectorAll('[data-setting-key="screens.cycle"] button')].find(b => /^(Modifica l’elenco|Edit the list)/.test(b.textContent.trim())); b?.click(); return !!b })()`,
    ],
    // The list is edited in a Dialog: the «…» of its second line.
    sel: "[role=dialog] [aria-haspopup=menu]",
    nth: 1,
  },
};
// The touch controls editor on the desktop (Settings › Controlli touch › its editor): «Altri
// strumenti» of its toolbar (its «…», named «Altro»).
MENUZ.touch = {
  mock: { fullCatalog: true },
  steps: [
    toSettings,
    openPage("touch"),
    `(() => { const b = [...document.querySelectorAll('main button')].find(b => /^(Apri l’editor|Open the editor)/.test(b.textContent.trim())); b?.click(); return !!b })()`,
    // «Scegli la console»: Game Boy Advance.
    `(() => { const b = [...document.querySelectorAll('[role=dialog] button')].find(b => b.textContent.trim() === 'Game Boy Advance'); b?.click(); return !!b })()`,
  ],
  sel: '[aria-haspopup=menu][aria-label="Altro"]',
};
// A Dialog at the TV density (review of 25f, `--d-dialog-room`): a saves slot's «…», a sheet in TV.
SCENARIOS["dlg-tv-slot-1920"] = {
  mock: { ...PCC_TV, saves: true },
  steps: [nav("next"), pressMore(1)],
  width: 1920,
  height: 1080,
};
for (const [where, m] of Object.entries(MENUZ))
  for (const zoom of ["100", "125", "150"])
    SCENARIOS[`menuz-${where}-${zoom}`] = {
      mock: { lang: "it", uiscale: zoom, ...m.mock },
      steps: [
        "new Promise((r) => setTimeout(r, 1200)).then(() => true)",
        ...m.steps,
        menuOpen(m.sel, m.nth ?? 0),
        menuMeasure,
      ],
      width: 1280,
      height: 800,
    };

for (const [name, s] of Object.entries(SCENARIOS)) {
  // A `*` stands for any text: `saves-*` takes every scenario starting with `saves-`,
  // `saves-*-dark-s` one theme and size of each.
  const wanted = (o) =>
    new RegExp(
      `^${o
        .split("*")
        .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, "\\$&"))
        .join(".*")}$`,
    ).test(name);
  if (only.length && !only.some(wanted)) continue;
  const p = await page(s.steps.some((x) => typeof x === "object" && x.swipe));
  await p.send("Page.enable");
  await p.send("Runtime.enable");
  await p.send("Emulation.setDeviceMetricsOverride", {
    width: s.width ?? 1280,
    height: s.height ?? 800,
    deviceScaleFactor: 1,
    mobile: !!s.touch,
    // The phone's way round (`screen.orientation`: the camera's side on its side, #29).
    ...(s.orientation ? { screenOrientation: s.orientation } : {}),
  });
  // A headless page has no focus of its own, so `:focus` (the focus ring) never matches; the
  // scenarios that show the ring ask for it.
  if (s.focus)
    await p.send("Emulation.setFocusEmulationEnabled", { enabled: true });
  // A touch screen: `(pointer: coarse)` matches, as on a phone.
  if (s.touch)
    await p.send("Emulation.setTouchEmulationEnabled", {
      enabled: true,
      maxTouchPoints: 5,
    });
  if (s.freeze) {
    await p.send("Animation.enable");
    await p.send("Animation.setPlaybackRate", { playbackRate: 0 });
  }
  await p.send("Emulation.setEmulatedMedia", {
    features: [
      {
        name: "prefers-reduced-motion",
        value: s.reducedMotion ? "reduce" : "no-preference",
      },
    ],
  });
  await p.send("Page.addScriptToEvaluateOnNewDocument", {
    source: mockSource.replace(
      "__SCENARIO__",
      JSON.stringify(
        s.mock.fullCatalog ? { ...s.mock, catalog: catalogOnce() } : s.mock,
      ),
    ),
  });
  await p.send("Page.navigate", { url: baseUrl + (s.hash ?? "") });
  await sleep(3500);
  for (const step of s.steps) {
    if (typeof step === "object") {
      await act(p, step);
      await sleep(600);
      continue;
    }
    const r = await p.send("Runtime.evaluate", {
      expression: step,
      returnByValue: true,
      awaitPromise: true,
    });
    // A step that throws, or returns false (a helper that found nothing), is reported.
    if (r.result?.exceptionDetails || r.result?.result?.value === false)
      console.log(
        name,
        "step failed",
        String(step).slice(0, 80),
        r.result?.exceptionDetails?.text ?? "",
      );
    await sleep(s.stepMs ?? 1500);
  }
  await sleep(1500);
  const shot = await p.send("Page.captureScreenshot", { format: "png" });
  fs.writeFileSync(
    path.join(outDir, `${name}.png`),
    Buffer.from(shot.result.data, "base64"),
  );
  // `PROBE=<expression>`: evaluated on each page after its screenshot and printed (a geometry
  // check: where the game is drawn, what the inset says).
  if (process.env.PROBE) {
    const r = await p.send("Runtime.evaluate", {
      expression: process.env.PROBE,
      returnByValue: true,
      awaitPromise: true,
    });
    console.log(
      name,
      "probe",
      JSON.stringify(r.result?.result?.value ?? r.result),
    );
  }
  const calls = await p.send("Runtime.evaluate", {
    expression: "JSON.stringify([...new Set(window.__mockCalls || [])])",
    returnByValue: true,
  });
  for (const problem of new Set(p.problems)) console.log(name, problem);
  console.log(name, "ok", calls.result?.result?.value);
  await p.close();
}
