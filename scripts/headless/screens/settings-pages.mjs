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
  const groups = [
    ...rs
      .split("pub static GROUPS")[1]
      .split("pub static PAGES")[0]
      .matchAll(/id: "(\w+)",\s*pages: &\[([^\]]*)\]/g),
  ].map((m) => ({ id: m[1], pages: strings(m[2]) }));
  const sections = [
    ...rs
      .split("pub static SECTIONS")[1]
      .matchAll(/page: "(\w+)",\s*id: "(\w+)",\s*keys: &\[([^\]]*)\]/g),
  ].map((m) => ({ page: m[1], id: m[2], keys: strings(m[3]) }));
  return {
    entries: fixture.entries,
    pages: fixture.pages,
    groups,
    sections,
    swatches: fixture.colours["general.accent"].swatches,
  };
}

const PAGES = [
  "video",
  "fx",
  "screens",
  "audio",
  "speed",
  "saves",
  "pad",
  "touch",
  "general",
  "library",
  "space",
  "cloud",
  "a11y",
  "presets",
  "bios",
  "consoles",
  "advanced",
  "online",
  "about",
];
const SIZES = {
  d1280: [1280, 800],
  d640: [640, 480],
  p360: [360, 780],
};

/** Ridisegno 24: a category by its Italian name, in the SideNav (desk, TV) or the phone's list
 * (a page with no row on a device, `touch` on the desk, is not there: the step fails). */
const it = JSON.parse(
  fs.readFileSync(path.join(root, "app/src/i18n/it.json"), "utf8"),
);
const pageName = (page) =>
  page === "space"
    ? it.storage.page.title
    : page === "overview"
      ? it.settingsUi.overview.name
      : it.settings.pages[page].name;
const openPage = (page) =>
  `(() => { const b = [...document.querySelectorAll('[data-slot="ed-sidenav__item"], main [data-slot="ed-item"]')].find(b => b.textContent.trim().startsWith(${JSON.stringify(pageName(page))})); b && b.click(); return !!b })()`;
// The shell's Navigation item «Impostazioni» (its words or its name), at every density.
const rail = `(() => { const b = [...document.querySelectorAll('nav button, nav a, [role=tab]')].find(b => !b.closest('main') && (b.textContent.trim() === 'Impostazioni' || b.getAttribute('aria-label') === 'Impostazioni')); b && b.click(); return !!b })()`;

const toTv = `(() => { const b = [...document.querySelectorAll('button')].find(b => b.textContent.includes('Passa alla modalità TV')); b && b.click(); return !!b })()`;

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
