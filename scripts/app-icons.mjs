// The desktop app's icons, the interface's favicon and the Android launcher and splash icons, drawn
// from the mark's SVGs (app/src/design-system/brand/): run it again when the mark changes. No image
// library: a headless Chrome rasterizes each SVG at its own size, the ICO container is written here.
//
// Usage (from the repo root): node scripts/app-icons.mjs <cdpPort> [--splash]
// (`--splash`: only the Android splash icon, after index.html's Domì asleep changes.)
// Chrome must already run with --headless=new --disable-gpu --remote-debugging-port=<cdpPort>
// --user-data-dir=<a scratch folder>.
//
// One mark, one drawing: every icon is emudome-mark.svg as it is, only scaled (never redrawn for a
// size nor recoloured). It is not square: it is centred, with its glow's margin.
//
// Android (gen/android/app/src/main/res/mipmap-*/): the launcher's foreground is the same mark,
// centred in the adaptive icon's safe zone; the legacy and round PNGs are what a launcher shows of
// it, on the splash's ground of values/ic_launcher_background.xml (a solid colour: One UI fills a
// transparent one with black); the themed (monochrome) layer is the mark's shape in one colour,
// as Android requires of that layer; ic_splash is the Android 12 system
// splash's icon: Domì asleep, the page's first frame (index.html's #splash), at the page's size.
// mipmap-anydpi-v26/ic_launcher.xml, which names them, is written by hand.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { openTab } from "./headless/cdp.mjs";

const ICO = [16, 20, 24, 32, 40, 48, 64, 256];
const FAVICON = [16, 32];
const PNGS = { "32x32": 32, "128x128": 128, "128x128@2x": 256, icon: 512, "app-icon": 1024 };

const cdpPort = process.argv[2];
const splashOnly = process.argv.includes("--splash");
if (!cdpPort) {
  console.error("usage: node scripts/app-icons.mjs <cdpPort> [--splash]");
  process.exit(2);
}

const app = (path) => fileURLToPath(new URL(`../app/${path}`, import.meta.url));
const MARK = readFileSync(app("src/design-system/brand/emudome-mark.svg"), "utf8");

const tab = await openTab(cdpPort);

async function dataUrlBytes(expression, what) {
  const r = await tab.send("Runtime.evaluate", {
    expression,
    awaitPromise: true,
    returnByValue: true,
  });
  const url = r.result?.result?.value;
  if (typeof url !== "string") throw new Error(`${what}: ${JSON.stringify(r)}`);
  return Buffer.from(url.slice(url.indexOf(",") + 1), "base64");
}

// Sized in the file itself, so Chrome rasterizes the vector at this size and not a resample.
const svgUrl = (svg, w, h) =>
  `data:image/svg+xml;base64,${Buffer.from(
    svg.replace("<svg ", `<svg width="${w}" height="${h}" `),
  ).toString("base64")}`;

/** The mark for `size`, as PNG bytes of a `size` x `size` transparent square. */
async function png(size) {
  const svg = MARK;
  const [, , boxW, boxH] = svg.match(/viewBox="([^"]+)"/)[1].split(" ").map(Number);
  const scale = Math.min(size / boxW, size / boxH);
  const [w, h] = [boxW * scale, boxH * scale];
  const src = svgUrl(svg, w, h);
  const expression = `new Promise((ok, fail) => {
    const img = new Image()
    img.onload = () => {
      const c = document.createElement('canvas')
      c.width = c.height = ${size}
      c.getContext('2d').drawImage(img, ${(size - w) / 2}, ${(size - h) / 2}, ${w}, ${h})
      ok(c.toDataURL('image/png'))
    }
    img.onerror = () => fail(new Error('the SVG did not load'))
    img.src = ${JSON.stringify(src)}
  })`;
  return dataUrlBytes(expression, `${size} px`);
}

/** An ICO file of PNG entries. */
function ico(images) {
  const head = Buffer.alloc(6 + 16 * images.length);
  head.writeUInt16LE(1, 2); // type: icon
  head.writeUInt16LE(images.length, 4);
  let offset = head.length;
  images.forEach(([size, data], i) => {
    const at = 6 + 16 * i;
    head[at] = head[at + 1] = size % 256; // 0 stands for 256
    head.writeUInt16LE(1, at + 4); // planes
    head.writeUInt16LE(32, at + 6); // bits per pixel
    head.writeUInt32LE(data.length, at + 8);
    head.writeUInt32LE(offset, at + 12);
    offset += data.length;
  });
  return Buffer.concat([head, ...images.map(([, data]) => data)]);
}

const icoOf = async (sizes) => ico(await Promise.all(sizes.map(async (s) => [s, await png(s)])));

// Android. Positions are on the 108 dp adaptive canvas at xxxhdpi (432 px), of which a launcher
// shows the middle 72 dp.
// The splash's ground (values/colors.xml `emudome_splash`), also the launcher's background.
const GROUND = "#0F0D0B";
const DENSITIES = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
// The whole mark with its glow, 300 of 432 wide: its body (1215 of 1495) is 61 dp, inside the
// 66 dp safe zone every launcher's mask keeps.
const LAUNCHER = { x: 66, y: 216 - (300 * (1304 / 1495)) / 2, w: 300, h: 300 * (1304 / 1495) };
const THEMED = { x: 96, y: 216 - (240 * (1024 / 1215)) / 2, w: 240 }; // inside the 66 dp safe zone

/** The mark in one colour: its body's gradient and glow taken off, the box cut to its own bounds. */
function flat(colour) {
  let svg = MARK;
  for (const [from, to] of [
    ['fill="url(#em-g)"', `fill="${colour}"`],
    [' filter="url(#em-glow)"', ""],
    ['viewBox="-140 -140 1495 1304"', 'viewBox="0 0 1215 1024"'],
  ]) {
    if (!svg.includes(from)) throw new Error(`emudome-mark.svg no longer has ${from}`);
    svg = svg.replace(from, to);
  }
  return svg;
}

/** A `size` px square PNG of one SVG placed on the 432 canvas; `crop` cuts that much off each
 * side first, `mask` clips the square and `background` fills it. */
function canvas(size, svg, place, { crop = 0, mask = "", background = "" } = {}) {
  const k = size / (432 - 2 * crop);
  const expression = `(async () => {
    const c = document.createElement('canvas'); c.width = c.height = ${size}
    const g = c.getContext('2d')
    g.imageSmoothingQuality = 'high'
    const mask = ${JSON.stringify(mask)}
    if (mask === 'circle') { g.beginPath(); g.arc(${size / 2}, ${size / 2}, ${size / 2}, 0, 7); g.clip() }
    if (mask === 'rounded') { g.beginPath(); g.roundRect(0, 0, ${size}, ${size}, ${size * 0.18}); g.clip() }
    const background = ${JSON.stringify(background)}
    if (background) { g.fillStyle = background; g.fillRect(0, 0, ${size}, ${size}) }
    const i = new Image(); i.src = ${JSON.stringify(svgUrl(svg, place.w * k, place.h * k))}
    await i.decode()
    g.drawImage(i, ${(place.x - crop) * k}, ${(place.y - crop) * k}, ${place.w * k}, ${place.h * k})
    return c.toDataURL('image/png')
  })()`;
  return dataUrlBytes(expression, `Android ${size} px`);
}

const boxed = (place) => ({ ...place, h: place.w * (1024 / 1215) });

// The system splash's icon is drawn 288 dp square, the middle 192 dp circle of it shown. Domì asleep
// is the page's splash stage (onboarding.css `ed-splash--p`, 200 px), centred on the window; the
// page's stage sits higher by half the name's line under it, where MainActivity raises the icon as
// the system splash leaves. The stage on the 432 canvas: 200 of 288 dp.
const asleep = readFileSync(app("index.html"), "utf8")
  .match(/<div class="splash-stage">(<svg[\s\S]*?<\/svg>)<\/div>/)?.[1]
  ?.replace(/ aria-hidden="true" style="[^"]*"/, "");
if (!asleep) throw new Error("index.html no longer has Domì asleep in #splash's stage");
const STAGE = { x: 66, y: 66, w: 300, h: 300 };

for (const [density, scale] of Object.entries(DENSITIES)) {
  const out = (name, data) =>
    writeFileSync(app(`src-tauri/gen/android/app/src/main/res/mipmap-${density}/${name}.png`), data);
  out("ic_splash", await canvas(288 * scale, asleep, STAGE));
  if (splashOnly) continue;
  const layer = 108 * scale;
  const icon = 48 * scale;
  const shown = { crop: 72, background: GROUND };
  out("ic_launcher_foreground", await canvas(layer, MARK, LAUNCHER));
  out("ic_launcher_monochrome", await canvas(layer, flat("#ffffff"), boxed(THEMED)));
  out("ic_launcher", await canvas(icon, MARK, LAUNCHER, { ...shown, mask: "rounded" }));
  out("ic_launcher_round", await canvas(icon, MARK, LAUNCHER, { ...shown, mask: "circle" }));
}
if (splashOnly) {
  await tab.close();
  console.log("Android splash icon written");
  process.exit(0);
}

for (const [name, size] of Object.entries(PNGS))
  writeFileSync(app(`src-tauri/icons/${name}.png`), await png(size));
writeFileSync(app("src-tauri/icons/icon.ico"), await icoOf(ICO));
writeFileSync(app("public/favicon.ico"), await icoOf(FAVICON));
await tab.close();
console.log(`app icons written: ${Object.keys(PNGS).join(", ")}, icon.ico (${ICO.join(" ")}), favicon.ico; Android launcher and splash`);
