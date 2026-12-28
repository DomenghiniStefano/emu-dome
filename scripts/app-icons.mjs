// The desktop app's icons and the interface's favicon, drawn from the mark's SVGs
// (app/src/design-system/brand/): run it again when the mark changes. No image library: a headless
// Chrome rasterizes each SVG at its own size, the ICO container is written here.
//
// Usage (from the repo root): node scripts/app-icons.mjs <cdpPort>
// Chrome must already run with --headless=new --disable-gpu --remote-debugging-port=<cdpPort>
// --user-data-dir=<a scratch folder>.
//
// Sizes 16 · 20 · 24 · 32 · 40 are the versions redrawn on the pixel grid; larger ones are the
// glowing mark, which is not square: it is centred, with its margin. The Android icons are not
// made here.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { openTab } from "./headless/cdp.mjs";

const REDRAWN = [16, 20, 24, 32, 40];
const ICO = [...REDRAWN, 48, 64, 256];
const FAVICON = [16, 32];
const PNGS = { "32x32": 32, "128x128": 128, "128x128@2x": 256, icon: 512, "app-icon": 1024 };

const cdpPort = process.argv[2];
if (!cdpPort) {
  console.error("usage: node scripts/app-icons.mjs <cdpPort>");
  process.exit(2);
}

const app = (path) => fileURLToPath(new URL(`../app/${path}`, import.meta.url));
const mark = (size) =>
  readFileSync(
    app(`src/design-system/brand/emudome-mark${REDRAWN.includes(size) ? `-${size}` : ""}.svg`),
    "utf8",
  );

const tab = await openTab(cdpPort);

/** The mark for `size`, as PNG bytes of a `size` x `size` transparent square. */
async function png(size) {
  const svg = mark(size);
  const [, , boxW, boxH] = svg.match(/viewBox="([^"]+)"/)[1].split(" ").map(Number);
  const scale = Math.min(size / boxW, size / boxH);
  const [w, h] = [boxW * scale, boxH * scale];
  // Sized in the file itself, so Chrome rasterizes the vector at this size and not a resample.
  const src = `data:image/svg+xml;base64,${Buffer.from(
    svg.replace("<svg ", `<svg width="${w}" height="${h}" `),
  ).toString("base64")}`;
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
  const r = await tab.send("Runtime.evaluate", {
    expression,
    awaitPromise: true,
    returnByValue: true,
  });
  const url = r.result?.result?.value;
  if (typeof url !== "string") throw new Error(`${size} px: ${JSON.stringify(r)}`);
  return Buffer.from(url.slice(url.indexOf(",") + 1), "base64");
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

for (const [name, size] of Object.entries(PNGS))
  writeFileSync(app(`src-tauri/icons/${name}.png`), await png(size));
writeFileSync(app("src-tauri/icons/icon.ico"), await icoOf(ICO));
writeFileSync(app("public/favicon.ico"), await icoOf(FAVICON));
await tab.close();
console.log(`app icons written: ${Object.keys(PNGS).join(", ")}, icon.ico (${ICO.join(" ")}), favicon.ico`);
