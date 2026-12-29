// Settings round (#225): every page of the REAL catalogue, in the three sizes the round checks.
// `fullCatalog: true` makes the mock serve the schema built from `app/src/generated/settings-catalog.json`
// (entries: key, kind, levels, options, page, consoles) with the groups and the sections' keys read from
// `crates/emudome-core/src/settings/catalog.rs` (the fixture has no section keys). What the catalogue
// fixture does not hold is filled in: every row wired, slider ranges 0-100, a default per kind.
//
// Scenarios: `setfull-<page>-<size>` (the page's top, dark, Italian) and `setfull-<page>-tall`
// (1280 × 2600, the whole page in one picture); sizes `d1280` (1280 × 800), `d640` (640 × 480) and
// `p360` (the S23 upright, 360 × 780). `setfull-overview-*` is T01.
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(
  path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Z]:)/, "$1")),
  "../../..",
);

/** The catalogue as the mock needs it: entries, groups and sections. */
export function fullCatalog() {
  const fixture = JSON.parse(
    fs.readFileSync(
      path.join(root, "app/src/generated/settings-catalog.json"),
      "utf8",
    ),
  );
  const rs = fs.readFileSync(
    path.join(root, "crates/emudome-core/src/settings/catalog.rs"),
    "utf8",
  );
  const strings = (s) => [...s.matchAll(/"([^"]+)"/g)].map((m) => m[1]);
  const groupsSrc = rs.split("pub static GROUPS")[1].split("pub static PAGES")[0];
  const groups = [
    ...groupsSrc.matchAll(
      /id: "(\w+)",\s*pages: &\[([^\]]*)\],\s*untitled: (true|false),\s*folded: (true|false)/g,
    ),
  ].map((m) => ({ id: m[1], pages: strings(m[2]), untitled: m[3] === "true", folded: m[4] === "true" }));
  if (groups.length !== groupsSrc.split("PageGroup {").length - 1)
    throw new Error("a group of catalog.rs was not read");
  const sections = [
    ...rs
      .split("pub static SECTIONS")[1]
      .matchAll(/page: "(\w+)",\s*id: "(\w+)",\s*keys: &\[([^\]]*)\],(\s*untitled: true)?/g),
  ].map((m) => ({ page: m[1], id: m[2], keys: strings(m[3]), untitled: !!m[4] }));
  // Each choice's widget, by the helper that declares it in catalog.rs (the fixture has no style).
  const STYLES = { seg: "segments", cards: "cards", marks: "marks", sel: "list", sel_more: "list" };
  const styles = Object.fromEntries(
    [...rs.matchAll(/\b(seg|cards|marks|sel|sel_more)\(\s*"([\w.]+)"/g)].map((m) => [m[2], STYLES[m[1]]]),
  );
  const unstyled = fixture.entries.filter((e) => e.kind === "choice" && !styles[e.key]);
  if (unstyled.length)
    throw new Error(`no style read from catalog.rs for ${unstyled.map((e) => e.key).join(", ")}`);
  // The rows the backend marks as working only on the accelerated video path (`.native_video()`):
  // the key of the entry each mark closes.
  const native = new Set(
    rs
      .split(".native_video()")
      .slice(0, -1)
      .map((before) => [...before.matchAll(/\b\w+\(\s*"([a-z]+\.\w+)"/g)].at(-1)?.[1]),
  );
  if (!native.has("video.vsync") || !native.has("fx.fxpick"))
    throw new Error("the native_video rows of catalog.rs were not read");
  return {
    styles,
    entries: fixture.entries.map((e) => ({ ...e, needsNativeVideo: native.has(e.key) })),
    pages: fixture.pages,
    groups,
    sections,
    swatches: fixture.colours["general.accent"].swatches,
  };
}

// The catalogue's pages, and «Spazio», the one the Settings add after «Libreria» (settingsNav.ts).
const PAGES = [...fullCatalog().pages, "space"];
const SIZES = {
  d1280: [1280, 800],
  d640: [640, 480],
  p360: [360, 780],
};

/** Ridisegno 24: a category by its Italian name, in the SideNav (desk, TV) or the phone's list
 * (a page with no row on a device, `touch` on the desk, is not there: the step fails). */
// Ridisegno 25f: by its words in Italian or English (the scenarios of drive.mjs and phone-shell.mjs
// run in either language), exported for them.
const messages = ["it", "en"].map((lang) =>
  JSON.parse(fs.readFileSync(path.join(root, `app/src/i18n/${lang}.json`), "utf8")),
);
const pageNames = (page) =>
  messages.map((m) =>
    page === "space"
      ? m.storage.page.title
      : page === "overview"
        ? m.settingsUi.overview.name
        : m.settings.pages[page].name,
  );
export const openPage = (page) =>
  `(() => { const names = ${JSON.stringify(pageNames(page))}; const b = [...document.querySelectorAll('[data-slot="ed-sidenav__item"], main [data-slot="ed-item"]')].find(b => names.some(n => b.textContent.trim().startsWith(n))); b && b.click(); return !!b })()`;
/** The shell's Navigation item of a section (`library`, `saves`, `cloud`, `settings`), by its words
 * or its name in Italian or English, at every density: the rail, the phone's tab bar, TV's tabs.
 * Never by position: the sections' order changed when Controls moved into Settings. */
export const shellSection = (id) =>
  `(() => { const names = ${JSON.stringify(messages.map((m) => m.shell[id]))}; const b = [...document.querySelectorAll('nav button, nav a, [role=tab]')].find(b => !b.closest('main') && (names.includes(b.textContent.trim()) || names.includes(b.getAttribute('aria-label')))); b && b.click(); return !!b })()`;
export const rail = shellSection("settings");
/** Settings › «Controller e tastiera», where Controls (C01–C04, E05) live since Ridisegno 25. */
export const toControls = [rail, openPage("pad")];

// The TV question answered when it is asked (at `ui: "tv"` it is not: nothing to do).
const toTv = `(() => { const b = [...document.querySelectorAll('button')].find(b => b.textContent.includes('Passa alla modalità TV')); b && b.click(); return true })()`;

export const settingsPageScenarios = {};
// Ridisegno 24: `t1920` is TV (1920 × 1080, a controller), `l780` the phone on its side; the
// themes `-light` / `-black` beside the dark default; the phone opens on its list, so «In primo
// piano» is picked there too.
const add = (name, page, [width, height], kind, theme = "dark") =>
  (settingsPageScenarios[`setfull-${name}`] = {
    mock: {
      fullCatalog: true,
      theme,
      lang: "it",
      cloud: "in",
      ...(kind === "phone" ? { device: "phone", phone: true } : {}),
      ...(kind === "tv" ? { ui: "tv", pads: true } : {}),
    },
    steps: [
      // The full catalogue's rows ignore the mock's `ui`: TV is chosen in the question a
      // controller asks (TvModeDialog).
      ...(kind === "tv" ? [toTv] : []),
      rail,
      ...(page !== "overview" || kind === "phone" ? [openPage(page)] : []),
    ],
    ...(kind === "phone" ? { touch: true } : {}),
    width,
    height,
    stepMs: 700,
  });
const SIZE_KIND = { d1280: "desk", d640: "desk", p360: "phone", l780: "phone", t1920: "tv" };
SIZES.l780 = [780, 360];
SIZES.t1920 = [1920, 1080];
["overview", ...PAGES].forEach((page) => {
  for (const [size, wh] of Object.entries(SIZES)) {
    add(`${page}-${size}`, page, wh, SIZE_KIND[size]);
    for (const theme of ["light", "black"])
      add(`${page}-${size}-${theme}`, page, wh, SIZE_KIND[size], theme);
  }
  add(`${page}-tall`, page, [1280, 2600], "desk");
});
// The phone's list itself, before any page.
settingsPageScenarios["setfull-list-p360"] = {
  ...settingsPageScenarios["setfull-overview-p360"],
  steps: [rail],
};

// Ridisegno 24, the Screens frames r11-t01-* beside the app: `setframe-<frame>-<theme>`, at the
// frame's own size (desk 1280 × 800, phone 393 × 852 and 852 × 393, TV 1920 × 1080), in the three
// themes. The steps put the page in the frame's state (a level, a search, an open list, the order
// sheet, the controller's focus); the mock's values are the catalogue's defaults, not the frame's.
const FRAME_SIZE = { desk: [1280, 800], phone: [393, 852], side: [852, 393], tv: [1920, 1080] };
const clickIn = (sel, re) =>
  `(() => { const b = [...document.querySelectorAll(${JSON.stringify(sel)})].find(b => ${re}.test(b.textContent.trim())); b && b.click(); return !!b })()`;
const search = (q) =>
  `(() => { const i = document.querySelector('input[type=search]'); if (!i) return false; i.value = ${JSON.stringify(q)}; i.dispatchEvent(new Event('input', { bubbles: true })); return true })()`;
// The console's level: its option's own hit area (the console's Select sits in it too).
const consoleLevel = `(() => { const o = [...document.querySelectorAll('[data-slot="ed-scope__opt"]')].find(o => /Game Boy Advance|GBA/.test(o.textContent)); const h = o && o.querySelector('[data-slot="ed-scope__hit"]'); h && h.click(); return !!h })()`;
const openSelect = (key) =>
  `(() => { const b = document.querySelector('[data-setting-key="${key}"] [role=combobox], [data-setting-key="${key}"] button, [data-setting-key="${key}"] [role=button], [data-setting-key="${key}"][role=button]'); b && b.click(); return !!b })()`;
const pad = (action) => `(window.__emit('emu://nav', { action: '${action}' }), true)`;
// A pause for what lands a moment after the page opens (its own first focus).
const settle = (ms) => `new Promise((ok) => setTimeout(() => ok(true), ${ms}))`;
const focusNav = `(() => { const i = document.querySelector('[data-slot="ed-sidenav__item"][aria-current]'); i && i.focus(); return !!i })()`;
// A game's own level: its details (a cover of the grid: `libraryView` set below), their
// «Impostazioni» tab and its «Apri tutte le impostazioni di questo gioco»: Settings at «Questo gioco».
const pressTab = (name) =>
  `(() => { const t = [...document.querySelectorAll('[role=tab]')].find(t => t.textContent.trim() === ${JSON.stringify(name)}); if (!t) return false; t.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 })); t.click(); return true })()`;
const gameLevel = [
  shellSection("library"),
  `(() => { const b = document.querySelector('[aria-label^="Apri i dettagli di"]'); b && b.click(); return !!b })()`,
  settle(1200),
  pressTab("Impostazioni"),
  `(() => { const b = [...document.querySelectorAll('main button, main a')].find(b => b.textContent.trim() === 'Apri tutte le impostazioni di questo gioco'); b && b.click(); return !!b })()`,
];
const FRAMES = {
  "impostazioni-d-0": ["desk", "overview", []],
  "impostazioni-p-0": ["phone", null, []],
  "impostazioni-l-0": ["side", null, []],
  // The page's own first focus lands after the click: wait for it, then put the focus on the
  // category and step down and up, so it carries the controller's ring as the frame draws it.
  "impostazioni-t-0": ["tv", "general", [settle(1500), focusNav, pad("down"), pad("up"), settle(300)]],
  "livelli-d-0": ["desk", "video", [consoleLevel]],
  // «Questo gioco» chosen: Settings opened from a game's details (the 4th item: steps before).
  "livelli-d-1": ["desk", "video", [], gameLevel],
  "livelli-p-0": ["phone", "video", [consoleLevel]],
  "livelli-p-1": ["phone", "video", [consoleLevel, consoleLevel]],
  "livelli-p-2": ["phone", "video", [clickIn('[role=switch]', '/.*/')]],
  "livelli-p-3": ["phone", "video", []],
  "livelli-t-0": ["tv", "video", [pad("down"), pad("right")]],
  "ricerca-d-0": ["desk", null, [search("sync")]],
  "ricerca-p-0": ["phone", null, [search("sync")]],
  "ricerca-p-1": ["phone", null, [search("zzzz")]],
  "controlli-di-riga-d-0": ["desk", "video", [openSelect("video.aspect")]],
  "controlli-di-riga-d-1": ["desk", "a11y", [openSelect("a11y.cblind")]],
  // The phone draws these choices inline as radios (no sheet to open): the page as it is.
  "controlli-di-riga-p-0": ["phone", "video", []],
  "controlli-di-riga-p-1": ["phone", "a11y", []],
  "controlli-di-riga-t-0": ["tv", "a11y", [pad("right"), pad("down")]],
  "righe-che-aprono-gli-editor-d-0": ["desk", "screens", []],
  "righe-che-aprono-gli-editor-p-0": ["phone", "touch", []],
  "righe-che-aprono-gli-editor-p-1": ["phone", "screens", []],
};
for (const [frame, [kind, page, steps, first = []]] of Object.entries(FRAMES))
  for (const theme of ["dark", "light", "black"]) {
    const phone = kind === "phone" || kind === "side";
    const s = add(`frame-${frame}-${theme}`, page ?? "overview", FRAME_SIZE[kind], phone ? "phone" : kind, theme);
    s.steps = [
      ...(kind === "tv" ? [toTv] : []),
      ...first,
      ...(first.length ? [] : [rail]),
      ...(page && (phone || page !== "overview") ? [openPage(page)] : []),
      ...steps,
    ];
    // Ridisegno 25f: TV is played with the controller; without focus emulation headless Chrome moves
    // the focus but sends no focus event, and the keys' bar (which follows `focusin`) stays on the
    // page's keys while the ring is on a category.
    if (kind === "tv") s.focus = true;
    if (first.length) s.mock.libraryView = "grid";
    delete settingsPageScenarios[`setfull-frame-${frame}-${theme}`];
    settingsPageScenarios[`setframe-${frame}-${theme}`] = s;
  }

// Ridisegno 25f: the controller's walk over a page, `setwalk-<page>-<size>[-<n>]`. The focus is put
// on the page's category, then each action is sent and where the focus lands is recorded with
// the TV keys' bar's words: `PROBE='JSON.stringify(window.__walk)'` prints the path; the shot is the
// last step. `-<n>`: the walk cut after its n-th action (a shot of each place on the way).
const walkStep = (a) =>
  `(async () => { window.__emit('emu://nav', { action: '${a}' }); await new Promise(r => setTimeout(r, 350)); const e = document.activeElement; const key = e?.closest('[data-setting-key]')?.dataset.settingKey; const bar = document.querySelector('[data-slot="ed-hints"]')?.textContent?.replace(/\\s+/g, ' ').trim(); (window.__walk ??= []).push('${a}>' + (key ? key + ' / ' : '') + (e?.getAttribute('aria-label') || e?.textContent?.trim().replace(/\\s+/g, ' ').slice(0, 32) || e?.tagName) + (bar ? ' [' + bar + ']' : '')); return true })()`;
export const walkScenario = (page, size, actions, theme = "dark") => {
  const s = add(`walk-${page}-${size}`, page, SIZES[size], SIZE_KIND[size], theme);
  delete settingsPageScenarios[`setfull-walk-${page}-${size}`];
  s.steps = [...s.steps, settle(1200), focusNav, ...actions.map(walkStep)];
  // Off TV no controller is listed (a connected one asks the TV question first): `emu://nav` still
  // plays its steps.
  s.focus = true;
  s.stepMs = 300;
  return s;
};
const WALKS = {
  // Point 7: ▶ from «Online e integrazioni» goes to the page's rows.
  "online-d1280": ["right"],
  // Point 3: the bar in the categories, then on the page.
  "general-t1920": ["down", "up", "right"],
  // Point 4: the last choice cards of a page («Modalità dell'interfaccia», the presets).
  "general-t1920b": ["right", ...Array(16).fill("down")],
  "general-t1920c": ["right", "down", "down", "down", "down"],
  // Group 4: ↓ from the presets' cards at the desk went into the SideNav.
  "general-d1280": ["right", "down", "down", "down", "down"],
  // Points 4 and 5: down the choice cards of the screen effects («Schermi e immagine»).
  "screens-t1920": ["right", "down", "down", "down", "right", "down", "down"],
  "video-t1920": ["right", ...Array(14).fill("down")],
};
for (const [name, actions] of Object.entries(WALKS)) {
  const [page, sized] = name.split("-");
  const size = sized.replace(/[a-z]$/, "");
  settingsPageScenarios[`setwalk-${name}`] = walkScenario(page, size, actions);
  for (let n = 1; n < actions.length; n++)
    settingsPageScenarios[`setwalk-${name}-${n}`] = walkScenario(page, size, actions.slice(0, n));
}
// Ridisegno 25f, group 4: the controller down every page, at the desk, the phone upright and on its
// side, and TV (`setpwalk-<page>-<size>`): ▶ into the page off the phone, then 40 × ↓. Each step
// adds `inView` (the focused element inside the window) to `window.__walk`; PROBE
// `window.__walkSummary()` gives the keys reached and the steps out of view.
const gwalkStep = `(async () => { const note = () => { const e = document.activeElement; const r = e?.getBoundingClientRect(); const key = e?.closest('[data-setting-key]')?.dataset.settingKey ?? (e?.getAttribute('aria-label') || e?.textContent?.trim().slice(0, 24) || e?.tagName); (window.__gwalk ??= []).push({ key, inView: !!r && r.top >= 0 && r.bottom <= innerHeight + 1, body: e === document.body }) }; if (!window.__gwalk) note(); window.__emit('emu://nav', { action: 'down' }); await new Promise(r => setTimeout(r, 250)); note(); window.__walkSummary = () => { const w = window.__gwalk; const keys = [...new Set(w.map(s => s.key))]; const rows = [...new Set([...document.querySelectorAll('[data-setting-key]')].filter(el => [...el.querySelectorAll('button, input, [tabindex="0"], [role=slider]')].some(c => !c.matches(':disabled, [aria-disabled="true"]') && !c.closest('[inert]') && c.getClientRects().length)).map(el => el.dataset.settingKey))]; const missed = rows.filter(k => !keys.includes(k)); const out = w.filter(s => !s.inView).map(s => s.key); return keys.length + ' reached: ' + keys.join(', ') + ' | missed: ' + (missed.join(', ') || 'none') + ' | out of view: ' + (out.join(', ') || 'none') + ' | body: ' + w.filter(s => s.body).length }; return true })()`;
const firstRow = `(() => { document.documentElement.setAttribute('data-nav', ''); const c = [...document.querySelectorAll('main [data-setting-key] :is(button, input, [tabindex="0"], [role=slider])')].find(c => !c.matches(':disabled, [aria-disabled="true"]') && c.getClientRects().length); c?.focus(); return !!c })()`;
for (const page of PAGES)
  for (const size of ["d1280", "p360", "l780", "t1920"]) {
    const kind = SIZE_KIND[size];
    const s = add(`pwalk-${page}-${size}`, page, SIZES[size], kind);
    delete settingsPageScenarios[`setfull-pwalk-${page}-${size}`];
    // The page's own steps at their usual pace (a pause after each), the walk's steps quick (each
    // waits for its own step).
    s.steps = [
      settle(1500),
      ...s.steps.flatMap((step) => [step, settle(700)]),
      settle(800),
      focusNav,
      // Off the phone the walk starts on the page's first row (where ▶ from its category enters).
      ...(kind === "phone" ? [] : [firstRow]),
      ...Array(40).fill(gwalkStep),
    ];
    s.focus = true;
    s.stepMs = 50;
    settingsPageScenarios[`setpwalk-${page}-${size}`] = s;
  }
// Ridisegno 25f, group 4: the phone on its side, the walk's first steps only (`setpstep-<page>-l780`),
// to see where the first card lands.
for (const page of ["screens", "general"]) {
  const w = settingsPageScenarios[`setpwalk-${page}-l780`];
  settingsPageScenarios[`setpstep-${page}-l780`] = { ...w, steps: w.steps.slice(0, -40).concat(Array(3).fill(gwalkStep)) };
}
// Ridisegno 25f, group 4: the controller rows the Controls tabs left out, found by the search
// (`setsearch-<word>-d1280`): «Giroscopio», «coperchio», «turbo».
for (const q of ["Giroscopio", "coperchio", "turbo"]) {
  const s = add(`search-${q}-d1280`, "overview", SIZES.d1280, "desk");
  delete settingsPageScenarios[`setfull-search-${q}-d1280`];
  s.steps = [...s.steps, search(q), settle(600)];
  settingsPageScenarios[`setsearch-${q}-d1280`] = s;
}
// Ridisegno 25f, group 4: «Scorciatoie» of «Controller e tastiera», where «Chiudi e apri il
// coperchio» (`pad.lid`) is back as a row (`setshortcuts-d1280`, `-t1920`).
for (const size of ["d1280", "t1920"]) {
  const s = add(`shortcuts-${size}`, "pad", SIZES[size], SIZE_KIND[size]);
  delete settingsPageScenarios[`setfull-shortcuts-${size}`];
  s.steps = [...s.steps, settle(800), clickIn("button", "/^Modifica le scorciatoie$/"), settle(800)];
  settingsPageScenarios[`setshortcuts-${size}`] = s;
}
// Ridisegno 25f, review: a choice row at the page column's edge with the focus (its ring): the
// scope bar's «Solo le modificate» on «Audio» (`setchoicering-audio-d1280`).
{
  const s = add("choicering-audio-d1280", "audio", SIZES.d1280, "desk");
  delete settingsPageScenarios["setfull-choicering-audio-d1280"];
  s.steps = [
    ...s.steps,
    settle(800),
    `(() => { document.documentElement.setAttribute('data-nav', ''); const c = document.querySelector('[data-slot="ed-scope__filter"] :is(button, input, [role=switch])'); c?.focus(); return !!c })()`,
  ];
  s.focus = true;
  settingsPageScenarios["setchoicering-audio-d1280"] = s;
  // TV draws no filter: the scope bar's line with its room on the right, nothing else changed.
  const tv = add("choicering-audio-t1920", "audio", SIZES.t1920, "tv");
  delete settingsPageScenarios["setfull-choicering-audio-t1920"];
  settingsPageScenarios["setchoicering-audio-t1920"] = tv;
}
// Point 6: the phone's sheet of a list («Filtro delle texture», six options), opened by its row,
// the controller's focus one option down (the ring of a choice row inside the sheet's body).
for (const size of ["p360", "l780"])
  for (const theme of ["dark", "light", "black"]) {
    const s = add(`sheet-${size}-${theme}`, "video", SIZES[size], "phone", theme);
    delete settingsPageScenarios[`setfull-sheet-${size}-${theme}`];
    s.steps = [...s.steps, openSelect("video.texf"), settle(600), pad("down"), pad("down")];
    s.focus = true;
    settingsPageScenarios[`setsheet-${size}-${theme}`] = s;
  }
// Ridisegno 25f, review: the same list's sheet in TV (`setsheet-t1920-<theme>`), the Dialog at
// the TV density.
for (const theme of ["dark", "light", "black"]) {
  const s = add(`sheet-t1920-${theme}`, "video", SIZES.t1920, "tv", theme);
  delete settingsPageScenarios[`setfull-sheet-t1920-${theme}`];
  // Opened as the controller does: its control focused, A.
  s.steps = [
    ...s.steps,
    settle(800),
    `(() => { document.documentElement.setAttribute('data-nav', ''); const c = document.querySelector('[data-setting-key="video.texf"] [role=combobox]'); c?.focus(); return !!c })()`,
    pad("confirm"),
    settle(600),
    pad("down"),
    pad("down"),
  ];
  s.focus = true;
  settingsPageScenarios[`setsheet-t1920-${theme}`] = s;
}
