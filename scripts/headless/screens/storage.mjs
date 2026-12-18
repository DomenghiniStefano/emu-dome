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

const click = (re, sel = "button") =>
  `(() => { const b = [...document.querySelectorAll('${sel}')].find(b => /${re}/.test((b.textContent + ' ' + (b.getAttribute('aria-label') ?? '')).trim())); b && b.click(); return !!b })()`;
/** The desktop's rail or the phone's tab bar: the n-th section. */
const section = (n) =>
  `(() => { const b = document.querySelectorAll('nav')[0].querySelectorAll('button')[${n}]; b && b.click(); return !!b })()`;
const fromE13 = click("^Libera spazio");
// Settings › Salvataggi by its category in the page (the rail has a «Salvataggi» too), its row.
const fromSettings = [
  section(3),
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
    click("^Dual Screen Tales"),
  ],
  shots: (phone) => [
    ...open(phone),
    click("^Apri$"),
    `(() => { const b = document.querySelector('main [role=checkbox]'); b && b.click(); return !!b })()`,
  ],
};

// The mock's clock ticks on from its fixed time: Vue drops a bubbling click whose event stamp
// (`Date.now()`, set by a capture listener first, like Button's guard) is not newer than the
// listener, so with a frozen clock no Button of the new design system answers a click.
const clockTicks = `(() => { const f = Date.now(); const t0 = performance.now(); Date.now = () => f + Math.floor(performance.now() - t0); return true })()`;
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
    steps: [shellReady, clockTicks, ...steps],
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
