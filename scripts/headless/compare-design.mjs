// The design beside the app (Trello «Ridisegno 01»): a page of the Kit or of the Screens artifact,
// and the same section of the app's Kit page or the same screen of the app, at one size, saved side
// by side in one PNG (design on the left, app on the right). The artifacts are never touched: their
// files are copied out of the repository first (a scratch folder).
//
// Usage (from the repo root):
//   node scripts/headless/compare-design.mjs <cdpPort> --design <file.html> --app <url> --out <file.png>
//        [--size 1280x800] [--ds <folder>] [--design-clip <selector>[@n]] [--app-clip <selector>[@n]]
//        [--mock <scenario json>]
// - <file.html>: a Kit component card (`project/components/<Name>/preview.html`) or a Screens frame
//   (`project/<area>-….dc.html`). A card links no stylesheet: the tool adds `<ds>/tokens.css` and
//   `<ds>/bundle.css` (the Screens artifact's `project/ds/emudome/`, with its `fonts/`; default:
//   `ds/emudome/` beside the file). A frame links them itself.
// - <url>: the app in `pnpm dev`, e.g. `http://localhost:5173/#kit` (a section: `--app-clip
//   '#foundations'`), or a screen; `--mock` loads screens/mock.js with that scenario first (as
//   screens/drive.mjs does), so the app runs without Tauri.
// - `--design-clip` / `--app-clip`: shoot one element (the n-th match, from 0) instead of the
//   viewport, e.g. a frame's second phone `.ed-frame--phone@1`.
// Chrome must already run headless with --remote-debugging-port=<cdpPort>. Prints the two sizes and,
// when they are equal, the number of pixels that differ.
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const argv = process.argv.slice(2);
const cdpPort = argv[0];
const opt = (name, fallback) => {
  const i = argv.indexOf(`--${name}`);
  return i > 0 ? argv[i + 1] : fallback;
};
const design = opt("design");
const app = opt("app");
const out = opt("out");
if (!cdpPort || !design || !app || !out) {
  console.error(
    "usage: node compare-design.mjs <cdpPort> --design <file.html> --app <url> --out <file.png> [--size WxH] [--ds <folder>] [--design-clip sel[@n]] [--app-clip sel[@n]] [--mock <json>]",
  );
  process.exit(2);
}
const [width, height] = opt("size", "1280x800").split("x").map(Number);
const here = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Z]:)/, "$1"));
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function page() {
  const res = await fetch(`http://127.0.0.1:${cdpPort}/json/new?about:blank`, { method: "PUT" });
  const t = await res.json();
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((ok) => (ws.onopen = ok));
  let id = 0;
  const pending = new Map();
  ws.onmessage = (m) => {
    const msg = JSON.parse(m.data);
    if (msg.id && pending.has(msg.id)) pending.get(msg.id)(msg);
  };
  const send = (method, params = {}) =>
    new Promise((ok) => {
      const n = ++id;
      pending.set(n, ok);
      ws.send(JSON.stringify({ id: n, method, params }));
    });
  const close = async () => {
    ws.close();
    await fetch(`http://127.0.0.1:${cdpPort}/json/close/${t.id}`);
  };
  return { send, close };
}

// The element `sel[@n]`'s box in page pixels, or the viewport.
async function clipOf(p, spec) {
  if (!spec) return null;
  const [sel, n = "0"] = spec.split("@");
  // The app scrolls inside its own containers (html, body and #app are the window's size): the
  // viewport is made as tall as the tallest one, so an element below the fold is drawn whole.
  const tall = await p.send("Runtime.evaluate", {
    expression: "Math.max(...[...document.querySelectorAll('*')].map((e) => e.scrollHeight))",
    returnByValue: true,
  });
  await p.send("Emulation.setDeviceMetricsOverride", {
    width,
    height: Math.max(height, tall.result?.result?.value ?? height),
    deviceScaleFactor: 1,
    mobile: false,
  });
  await sleep(800);
  const r = await p.send("Runtime.evaluate", {
    expression: `(() => { const e = document.querySelectorAll(${JSON.stringify(sel)})[${Number(n)}]; if (!e) return null;
      const b = e.getBoundingClientRect(); return { x: b.x + scrollX, y: b.y + scrollY, width: b.width, height: b.height, scale: 1 } })()`,
    returnByValue: true,
  });
  const box = r.result?.result?.value;
  if (!box) throw new Error(`nothing matches ${spec}`);
  return box;
}

async function shoot(url, { clip, before }) {
  const p = await page();
  await p.send("Page.enable");
  await p.send("Runtime.enable");
  await p.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
  if (before) await p.send("Page.addScriptToEvaluateOnNewDocument", { source: before });
  await p.send("Page.navigate", { url });
  await sleep(3500);
  await p.send("Runtime.evaluate", { expression: "document.fonts.ready", awaitPromise: true });
  const box = await clipOf(p, clip);
  const shot = await p.send("Page.captureScreenshot", {
    format: "png",
    ...(box ? { clip: box, captureBeyondViewport: true } : {}),
  });
  await p.close();
  return Buffer.from(shot.result.data, "base64");
}

// A card links no stylesheet: a copy beside it that adds the design system's two.
function designUrl() {
  const file = path.resolve(design);
  const html = fs.readFileSync(file, "utf8");
  if (/ds\/emudome\/tokens\.css/.test(html)) return pathToFileURL(file).href;
  const ds = path.resolve(opt("ds", path.join(path.dirname(file), "ds", "emudome")));
  const links = ["tokens.css", "bundle.css"]
    .map((f) => `<link rel="stylesheet" href="${pathToFileURL(path.join(ds, f)).href}">`)
    .join("");
  const copy = path.join(path.dirname(file), `.compare-${path.basename(file)}`);
  fs.writeFileSync(copy, html.replace(/<head>/i, `<head>${links}`));
  return pathToFileURL(copy).href;
}

const mock = opt("mock");
const left = await shoot(designUrl(), { clip: opt("design-clip") });
const right = await shoot(app, {
  clip: opt("app-clip"),
  before: mock
    ? fs.readFileSync(path.join(here, "screens", "mock.js"), "utf8").replace("__SCENARIO__", mock)
    : undefined,
});

// Side by side, drawn by the browser (no image library in the repo).
const p = await page();
const join = `async (a, b) => {
  const load = src => new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.src = src })
  const [x, y] = await Promise.all([load(a), load(b)])
  const gap = 16
  const c = document.createElement('canvas'); c.width = x.width + gap + y.width; c.height = Math.max(x.height, y.height)
  const g = c.getContext('2d'); g.fillStyle = '#ff00ff'; g.fillRect(0, 0, c.width, c.height)
  g.drawImage(x, 0, 0); g.drawImage(y, x.width + gap, 0)
  let diff = null
  if (x.width === y.width && x.height === y.height) {
    const px = img => { const k = document.createElement('canvas'); k.width = img.width; k.height = img.height
      const h = k.getContext('2d'); h.drawImage(img, 0, 0); return h.getImageData(0, 0, k.width, k.height).data }
    const p = px(x), q = px(y); diff = 0
    for (let i = 0; i < p.length; i += 4) if (p[i] !== q[i] || p[i+1] !== q[i+1] || p[i+2] !== q[i+2]) diff++
  }
  return { png: c.toDataURL('image/png').split(',')[1], design: [x.width, x.height], app: [y.width, y.height], diff }
}`;
const r = await p.send("Runtime.evaluate", {
  expression: `(${join})(${JSON.stringify("data:image/png;base64," + left.toString("base64"))}, ${JSON.stringify(
    "data:image/png;base64," + right.toString("base64"),
  )})`,
  awaitPromise: true,
  returnByValue: true,
});
await p.close();
const v = r.result.result.value;
fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
fs.writeFileSync(out, Buffer.from(v.png, "base64"));
console.log(
  `${out}: design ${v.design.join("x")}, app ${v.app.join("x")}` +
    (v.diff === null ? "" : `, ${v.diff} pixels differ`),
);
