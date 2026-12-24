// «Spazio» (Trello #29, S1–S3; redesign r12, Ridisegno 26), in Italian. `spaceRow` gives the schema a Saves page
// with its row; `storage: "low"` shows E13; `cloud: "in"` tells which games Drive has (the mock's
// `cloud_games`: «Coral Orbit» and «Dual Screen Tales»). Named `space-<screen>-<size>`: the
// Galaxy S23 as its webview reports itself (`p780` 360 × 780, `l780` 780 × 360) and the desktop
// (`d1280` 1280 × 800).
//
// - `e13`: the shell with E13's warning (the phone only);
// - `page`: E13's «Libera spazio» (on the desktop, Settings › Salvataggi's row): the screen;
// - `page-end`: the same scrolled to its end;
// - `remove`: «Togli dal telefono» / «… da questo computer» asked on the first game;
// - `temp`: «Svuota…» asked;
// - `quick`: «Salvataggi rapidi › Scegli…», one game picked;
// - `shots`: «Screenshot › Apri», one shot picked.

import { rail as toSettings } from "./settings-pages.mjs";

const click = (re, sel = "button") =>
  `(() => { const b = [...document.querySelectorAll('${sel}')].find(b => /${re}/.test((b.textContent + ' ' + (b.getAttribute('aria-label') ?? '')).trim())); b && b.click(); return !!b })()`;
const fromE13 = click("^Libera spazio");
// Settings › Salvataggi by its category in the page (the rail has a «Salvataggi» too), its row.
const fromSettings = [
  toSettings,
  click("^Salvataggi", "main button"),
  click("^Apri$"),
];
const scrollEnd = `(() => { const m = document.querySelector('main main') ?? document.querySelector('main'); m.scrollTop = m.scrollHeight; return true })()`;

const open = (phone) => (phone ? [fromE13] : fromSettings);
const SCREENS = {
  e13: () => [],
  page: (phone) => open(phone),
  "page-end": (phone) => [...open(phone), scrollEnd],
  remove: (phone) => [...open(phone), click("^Togli da")],
  temp: (phone) => [...open(phone), scrollEnd, click("^Svuota…$")],
  quick: (phone) => [
    ...open(phone),
    click("^Scegli…$"),
    // The game's row, its cover's monogram before the title.
    click("Dual Screen Tales"),
  ],
  shots: (phone) => [
    ...open(phone),
    click("^Apri$"),
    `(() => { const b = document.querySelector('main [role=checkbox]'); b && b.click(); return !!b })()`,
  ],
};

// The shell's first <nav> drawn (a loaded machine can take longer than the driver's first wait).
const shellReady = `new Promise((r) => { const t = Date.now(); const k = () => document.querySelector('nav button') || Date.now() - t > 30000 ? r(!!document.querySelector('nav button')) : setTimeout(k, 250); k() })`;

const PHONE = { p780: [360, 780], l780: [780, 360] };
const DESK = { d1280: [1280, 800] };

export const storageScenarios = {};
const add = (name, steps, [width, height], phone, storage = "low") =>
  (storageScenarios[`space-${name}`] = {
    mock: {
      spaceRow: true,
      storage,
      cloud: "in",
      screenshots: true,
      lang: "it",
      ...(phone ? { device: "phone", phone: true } : {}),
    },
    steps: [shellReady, ...steps],
    ...(phone ? { touch: true } : {}),
    width,
    height,
    stepMs: 1500,
  });
for (const [screen, steps] of Object.entries(SCREENS)) {
  for (const [size, wh] of Object.entries(PHONE))
    add(`${screen}-${size}`, steps(true), wh, true);
  if (screen !== "e13")
    for (const [size, wh] of Object.entries(DESK))
      add(`${screen}-${size}`, steps(false), wh, false);
}
// The desktop with plenty of room (no E13 warning on the page): `space-page-ok-d1280`.
add("page-ok-d1280", SCREENS.page(false), DESK.d1280, false, "ok");
// TV mode (Ridisegno 26): the page and the quick saves at 1920 x 1080, `space-<screen>-tv1920`.
for (const screen of ["page", "quick"]) {
  add(`${screen}-tv1920`, SCREENS[screen](false), [1920, 1080], false);
  storageScenarios[`space-${screen}-tv1920`].mock.ui = "tv";
}
// #475 fix round: the «Elimina N» bar on the phone (ActionBar's `data-nav-sticky-foot`), the list
// walked down with the controller past the picked item, then up again: `space-<quick|shots>-p780-walk`.
// PROBE `JSON.stringify(window.__walk)`.
const walkLog = `(document.addEventListener('focusin', e => (window.__walk ??= []).push(((e.target.getAttribute('aria-label') || e.target.textContent || e.target.tagName).trim().replace(/\\s+/g, ' ').slice(0, 40))), true), true)`;
const nav = (a, n) =>
  Array(n).fill(
    `(async () => { window.__emit('emu://nav', { action: '${a}' }); await new Promise(r => setTimeout(r, 150)); (window.__walk ??= []).push('${a}'); return true })()`,
  );
for (const screen of ["quick", "shots"])
  for (const [suffix, moves] of [
    ["walk", nav("down", 14)],
    ["walk-up", [...nav("down", 14), ...nav("up", 14)]],
  ]) {
    add(`${screen}-p780-${suffix}`, [...SCREENS[screen](true), walkLog, ...moves], PHONE.p780, true);
    storageScenarios[`space-${screen}-p780-${suffix}`].focus = true;
  }
