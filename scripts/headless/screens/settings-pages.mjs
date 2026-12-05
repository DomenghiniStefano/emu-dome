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

/** The categories nav is the one holding the section's h1; its buttons: overview, then the pages. */
const openPage = (index) =>
  `(() => { const n = [...document.querySelectorAll('nav')].find(n => n.querySelector('h1')); const b = n && n.querySelectorAll('button')[${index}]; b && b.click(); return !!b })()`;
const rail = `document.querySelector('nav').querySelectorAll('button')[4].click()`;

export const settingsPageScenarios = {};
const add = (name, index, [width, height], phone) =>
  (settingsPageScenarios[`setfull-${name}`] = {
    mock: {
      fullCatalog: true,
      theme: "dark",
      lang: "it",
      cloud: "in",
      ...(phone ? { device: "phone", phone: true } : {}),
    },
    steps: [rail, ...(index > 0 ? [openPage(index)] : [])],
    ...(phone ? { touch: true } : {}),
    width,
    height,
    stepMs: 700,
  });
["overview", ...PAGES].forEach((page, index) => {
  for (const [size, wh] of Object.entries(SIZES))
    add(`${page}-${size}`, index, wh, size === "p360");
  add(`${page}-tall`, index, [1280, 2600], false);
});
