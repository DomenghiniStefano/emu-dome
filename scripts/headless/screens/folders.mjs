// «Cartelle dei giochi» (#471), in Italian. `foldersPage` gives the library three folders, the last
// one not reachable (E01), and Settings › Libreria its rows. Named `folders-<screen>-<size>`: the
// desktop (`d1280` 1280 × 800, `d1920` 1920 × 1080), the Galaxy S23 as its webview reports itself
// (`p780` 360 × 780, `l780` 780 × 360) and TV (`tv1920`).
//
// - `page`: Settings › Libreria › «Gestisci cartelle»: the page;
// - `unlink`: the same, «Scollega» pressed on the second folder: the Snackbar with «Annulla»;
// - `settings`: Settings › Libreria, the folders' summary row;
// - `banner`: the library with E01's «Gestisci cartelle»;
// - `menu`: the library's «Aggiungi giochi» opened;
// - `from-banner`: E01's «Gestisci cartelle» pressed: the page over Settings.

import { openPage, rail as toSettings } from "./settings-pages.mjs";

const click = (re, sel = "button") =>
  `(() => { const b = [...document.querySelectorAll('${sel}')].find(b => /${re}/.test((b.textContent + ' ' + (b.getAttribute('aria-label') ?? '')).trim())); b && b.click(); return !!b })()`;
const shellReady = `new Promise((r) => { const t = Date.now(); const k = () => document.querySelector('nav button, [role=tab]') || Date.now() - t > 30000 ? r(true) : setTimeout(k, 250); k() })`;
// The TV question answered when it is asked.
const toTv = `(() => { const b = [...document.querySelectorAll('button')].find(b => b.textContent.includes('Passa alla modalità TV')); b && b.click(); return true })()`;

const settings = [toSettings, openPage("library")];
const page = (phone) => [
  ...settings,
  click(phone ? "^Gestisci$" : "^Gestisci cartelle$"),
];
const SCREENS = {
  page,
  unlink: (phone) => [...page(phone), click("Scollega: GBA$")],
  settings: () => settings,
  banner: () => [],
  menu: (phone) => [click(phone ? "Aggiungi giochi" : "^Aggiungi giochi$")],
  "from-banner": () => [click("^Gestisci cartelle$")],
};
const SIZES = {
  d1280: [1280, 800, "desk"],
  d1920: [1920, 1080, "desk"],
  p780: [360, 780, "phone"],
  l780: [780, 360, "phone"],
  tv1920: [1920, 1080, "tv"],
};

export const foldersScenarios = {};
for (const [screen, steps] of Object.entries(SCREENS))
  for (const [size, [width, height, kind]] of Object.entries(SIZES)) {
    // TV shows neither the menu nor the library's banners over its shelves.
    if (kind === "tv" && ["menu", "from-banner"].includes(screen)) continue;
    const phone = kind === "phone";
    foldersScenarios[`folders-${screen}-${size}`] = {
      mock: {
        richSettings: true,
        wiredSettings: true,
        foldersPage: true,
        lang: "it",
        theme: "dark",
        ...(phone ? { device: "phone", phone: true, android: true } : {}),
        ...(kind === "tv" ? { ui: "tv", pads: true } : {}),
      },
      steps: [shellReady, ...(kind === "tv" ? [toTv] : []), ...steps(phone)],
      ...(phone ? { touch: true } : {}),
      width,
      height,
      stepMs: 1500,
    };
  }

// The page driven without a pointer (#471): after each step the focused element is logged
// (`window.__focusLog`; print it with PROBE='JSON.stringify(window.__focusLog)'). `folders-keys-*`:
// the keyboard's arrows from «Aggiungi una cartella…»; `folders-pad-*`: the same walk as controller
// steps (`emu://nav`), then B, back to Settings › Libreria.
const name = `((e) => e ? (e.getAttribute('aria-label') || e.textContent || e.tagName).trim().replace(/\\s+/g, ' ').slice(0, 40) : 'none')(document.activeElement)`;
const log = (what) =>
  `(() => { (window.__focusLog ??= []).push('${what}: ' + ${name}); return true })()`;
const nav = (action) => `window.__emit('emu://nav', { action: '${action}' })`;
const WALK = [
  "down",
  "down",
  "down",
  "up",
  "right",
  "left",
  "down",
  "down",
  "down",
  "down",
  "up",
  "up",
  "up",
  "up",
  "up",
  "left",
];
const keyOf = {
  left: "ArrowLeft",
  right: "ArrowRight",
  up: "ArrowUp",
  down: "ArrowDown",
};
for (const [size, [, , kind]] of Object.entries(SIZES)) {
  if (kind === "phone") continue;
  const base = foldersScenarios[`folders-page-${size}`];
  const walk = (step) => [
    log("start"),
    ...WALK.flatMap((k) => [step(k), log(k)]),
  ];
  foldersScenarios[`folders-keys-${size}`] = {
    ...base,
    focus: true,
    stepMs: 300,
    steps: [...base.steps, ...walk((k) => ({ key: keyOf[k] }))],
  };
  foldersScenarios[`folders-pad-${size}`] = {
    ...base,
    focus: true,
    stepMs: 300,
    steps: [...base.steps, ...walk(nav), nav("back"), log("back")],
  };
}

// #471 fix round, read with PROBE='JSON.stringify(window.__focusLog)':
// - `folders-undo-d1280`: «Scollega» on GBA, then «Annulla»: GBA back in the middle, where it was;
// - `folders-unlink-focus-p780`: the phone, rows reachable and not (their buttons in `#trail` and
//   in `#below`): «Scollega» on GBA, then on the focused button, logging where the focus went;
// - `folders-search-tv1920`: TV, the d-pad down to the «Ricerca» rows inside the page, ◀ ▶ there,
//   then B back to Settings › Libreria.
foldersScenarios["folders-undo-d1280"] = {
  ...foldersScenarios["folders-unlink-d1280"],
  steps: [
    ...foldersScenarios["folders-unlink-d1280"].steps,
    click("^Annulla$"),
  ],
};
foldersScenarios["folders-unlink-focus-p780"] = {
  ...foldersScenarios["folders-page-p780"],
  focus: true,
  steps: [
    ...foldersScenarios["folders-page-p780"].steps,
    click("Scollega: GBA$"),
    log("after GBA"),
    `(() => { document.activeElement?.click(); return true })()`,
    log("after the focused one"),
  ],
};
{
  const base = foldersScenarios["folders-page-tv1920"];
  // The focused row's key and its switch's state.
  const row = `(() => { const r = document.activeElement?.closest('[data-setting-key]'); (window.__focusLog ??= []).push('row: ' + (r ? r.dataset.settingKey + ' ' + r.querySelector('[role=switch]')?.checked : 'none')); return true })()`;
  const downs = Array.from({ length: 8 }, () => [
    nav("down"),
    log("down"),
  ]).flat();
  foldersScenarios["folders-search-tv1920"] = {
    ...base,
    focus: true,
    stepMs: 400,
    steps: [
      ...base.steps,
      log("start"),
      ...downs,
      row,
      nav("right"),
      log("right"),
      row,
      nav("left"),
      log("left"),
      row,
      nav("back"),
      log("back"),
    ],
  };
}
