// The layout editors opened from Settings without a game, and the phone quick menu's «Modifica la
// disposizione» (Trello #111), in Italian. `layoutRows` gives the schema the two editor rows on
// their pages; `frameConsole` the console whose screens the C06 editor draws (the mock's
// `screens_phone_start`, #134). Named `layout-<screen>-<size>`: the Galaxy S23 as its webview
// reports itself (`p780` 360 × 780, `l780` 780 × 360) and the desktop (`d1280` 1280 × 800).
//
// - `settings-touch` / `settings-screens`: the page with its row at «Tutti i giochi»;
// - `touch-chooser` / `screens-chooser`: the row's button there asks for the console;
// - `touch-<console>`: the console chosen, C06 with the console's screens as placeholder frames on
//   the theme's flat ground;
// - `screens-<console>`: the console chosen, C09 with its placeholder screens (`screens-nds-folded`:
//   its panel folded);
// - `touch-console-gba`: the row at the console's scope (Game Boy Advance) opens C06 at once;
// - `qm-more` / `qm-layout`: the phone quick menu's «Altro» with the new row, and C06 opened by it.

const click = (re, sel = "button") =>
  `(() => { const b = [...document.querySelectorAll('${sel}')].find(b => /${re}/.test(b.textContent.trim())); b && b.click(); return !!b })()`;
const escape = `window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true }))`;
// Ridisegno 20: the shell's sections and Settings' pages found by their words (the new shell's
// rail / tab bar, Settings' SideNav or the phone's page list).
const settings = click("^Impostazioni$", "nav button, nav a");
const page = (name) => click(`^${name}`, "nav button, nav a, button");
const consoleLevel = `(() => { const r = document.querySelectorAll('[data-slot="ed-scope__hit"]')[1]; r && r.click(); return !!r })()`;
const touchPage = [settings, page("Controlli touch")];
const screensPage = [settings, page("Schermi di DS e 3DS")];
const openTouch = click("^Apri l’editor$");
// Both rows open their editor with «Apri l’editor» (Ridisegno 25: one words for every editor row).
const openScreens = openTouch;
const choose = (name) => click(`^${name}$`, "[role=alertdialog] button, [role=dialog] button");

const SCREENS = {
  "settings-touch": { mock: {}, steps: touchPage },
  "settings-screens": { mock: {}, steps: screensPage },
  "touch-chooser": { mock: {}, steps: [...touchPage, openTouch] },
  "screens-chooser": { mock: {}, steps: [...screensPage, openScreens] },
  "touch-gba": {
    mock: { frameConsole: "gba" },
    steps: [...touchPage, openTouch, choose("Game Boy Advance")],
  },
  "touch-nds": {
    mock: { frameConsole: "nds" },
    steps: [...touchPage, openTouch, choose("Nintendo DS")],
  },
  "touch-3ds": {
    mock: { frameConsole: "3ds" },
    steps: [...touchPage, openTouch, choose("Nintendo 3DS")],
  },
  "touch-console-gba": {
    mock: { frameConsole: "gba" },
    steps: [...touchPage, consoleLevel, openTouch],
  },
  "screens-nds": {
    mock: {},
    steps: [...screensPage, openScreens, choose("Nintendo DS")],
  },
  "screens-3ds": {
    mock: {},
    steps: [...screensPage, openScreens, choose("Nintendo 3DS")],
  },
  // #156: «Affiancati» tapped; the panel keeps its side («Salva» does not move).
  "screens-3ds-side": {
    mock: {},
    steps: [...screensPage, openScreens, choose("Nintendo 3DS"), click("^Affiancati$")],
  },
  // Ridisegno 20: the panel folded by «Riduci» into its row («Mostra le opzioni», «Salva»).
  "screens-nds-folded": {
    mock: {},
    steps: [...screensPage, openScreens, choose("Nintendo DS"), click("Riduci$")],
  },
};
const PHONE_GAME = {
  "qm-more": { mock: { game: "gba", slots: "full" }, steps: [escape, click("^Altro$")] },
  "qm-layout": {
    mock: { game: "gba", slots: "full" },
    steps: [escape, click("^Altro$"), click("^Modifica la disposizione")],
  },
};

// The Galaxy A71 too (`p915` 412 × 915, `l915`; #140, #156).
const PHONE = { p780: [360, 780], l780: [780, 360], p915: [412, 915], l915: [915, 412] };
const DESK = { d1280: [1280, 800] };

export const layoutEditorScenarios = {};
const add = (name, s, [width, height], phone) =>
  (layoutEditorScenarios[`layout-${name}`] = {
    ...s,
    mock: {
      ...s.mock,
      layoutRows: true,
      lang: "it",
      ...(phone ? { device: "phone", phone: true } : {}),
    },
    ...(phone ? { touch: true } : {}),
    width,
    height,
    stepMs: 500,
  });
for (const [screen, s] of Object.entries(SCREENS)) {
  for (const [size, wh] of Object.entries(PHONE)) add(`${screen}-${size}`, s, wh, true);
  // The desktop: C09 works with the mouse; the touch controls' page is the phone's only (no
  // category on a computer).
  if (screen.includes("screens"))
    for (const [size, wh] of Object.entries(DESK)) add(`${screen}-${size}`, s, wh, false);
}
for (const [screen, s] of Object.entries(PHONE_GAME))
  for (const [size, wh] of Object.entries(PHONE)) add(`${screen}-${size}`, s, wh, true);
