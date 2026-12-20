// The settings search's «×» tapped on a phone while the keyboard composes (Trello #169), in a real
// browser: Settings on a 360 × 780 touch screen (the test phone), the word typed, then marked as
// composing again as Android's keyboards do when the caret reaches it (`Input.imeSetComposition`
// over the word), then the search field's own «×» tapped (a touch at its right end). The field
// and the search's results must both be empty; then «JIT» typed shows its results. It checks what
// happy-dom cannot run (the field's «×» and composition events). The field is the DS Input
// (`app/src/design-system/components/input/Input.vue`, its «×» an InputAction that empties the
// field and focuses it again); it is typed letter by letter, since the first letter turns the
// phone's list into the results and the field must keep the focus. Not part of scripts/check: it
// needs a browser. Exit 0 = every check passed, 1 = a check failed (each is printed).
//
// Usage, headless and on ports nobody else uses (never take a busy port):
//   cd app; pnpm exec vite --port 5292 --strictPort
//   chrome --headless=new --disable-gpu --remote-debugging-port=9333 --user-data-dir=<scratch dir>
//   node scripts/headless/search-clear.mjs 9333 http://localhost:5292/
import fs from "node:fs";
import path from "node:path";

const [cdpPort, baseUrl] = process.argv.slice(2);
if (!cdpPort || !baseUrl) {
  console.error(
    "usage: node scripts/headless/search-clear.mjs <cdpPort> <baseUrl>",
  );
  process.exit(2);
}
const here = path.dirname(
  new URL(import.meta.url).pathname.replace(/^\/([A-Z]:)/, "$1"),
);
const mock = fs
  .readFileSync(path.join(here, "screens", "mock.js"), "utf8")
  .replace("__SCENARIO__", JSON.stringify({ device: "phone", lang: "it" }));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function page() {
  const res = await fetch(`http://127.0.0.1:${cdpPort}/json/new?about:blank`, {
    method: "PUT",
  });
  const target = await res.json();
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((ok, ko) => {
    ws.onopen = ok;
    ws.onerror = ko;
  });
  let id = 0;
  const pending = new Map();
  ws.onmessage = (m) => {
    const msg = JSON.parse(m.data);
    if (msg.id && pending.has(msg.id)) {
      pending.get(msg.id)(msg);
      pending.delete(msg.id);
    }
  };
  const send = (method, params = {}) =>
    new Promise((ok) => {
      const n = ++id;
      pending.set(n, ok);
      ws.send(JSON.stringify({ id: n, method, params }));
    });
  const value = async (expression) =>
    (await send("Runtime.evaluate", { expression, returnByValue: true })).result
      .result.value;
  const close = async () => {
    ws.close();
    await fetch(`http://127.0.0.1:${cdpPort}/json/close/${target.id}`);
  };
  return { send, value, close };
}

async function tap(p, x, y) {
  await p.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x, y, radiusX: 4, radiusY: 4, force: 1, id: 1 }],
  });
  await sleep(60);
  await p.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
  await sleep(400);
}

/** The search field's text and the results' title (none while no search is typed). */
const STATE = `(() => {
  const field = document.querySelector('input[type=search]');
  const title = [...document.querySelectorAll('h1, h2')].map(h => h.textContent.trim()).find(t => /^Risultati per/.test(t));
  return { field: field?.value, results: title ?? null };
})()`;
const FIELD_THERE = `!!document.querySelector('input[type=search]')`;
const FIELD = `(() => { const r = document.querySelector('input[type=search]').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height } })()`;

const p = await page();
await p.send("Page.enable");
await p.send("Runtime.enable");
await p.send("Emulation.setDeviceMetricsOverride", {
  width: 360,
  height: 780,
  deviceScaleFactor: 3,
  mobile: true,
});
await p.send("Emulation.setTouchEmulationEnabled", {
  enabled: true,
  maxTouchPoints: 5,
});
await p.send("Emulation.setFocusEmulationEnabled", { enabled: true });
await p.send("Page.addScriptToEvaluateOnNewDocument", { source: mock });
await p.send("Page.navigate", { url: baseUrl });
await sleep(3500);
// Settings: the phone's tab bar's section, by its name.
await p.value(
  `[...document.querySelectorAll('nav[aria-label] button')].find(b => /^(Impostazioni|Settings)$/.test(b.textContent.trim()))?.click()`,
);
for (let i = 0; i < 20 && !(await p.value(FIELD_THERE)); i++) await sleep(200);

const failures = [];
const expect = (what, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  console.log(`${ok ? "ok  " : "FAIL"} ${what}: ${JSON.stringify(got)}`);
  if (!ok) failures.push(what);
};

const f = await p.value(FIELD);
if (!f) {
  console.log("FAIL no search field in Settings");
  process.exit(1);
}
await tap(p, f.x + 20, f.y + f.h / 2);
// Letter by letter: the first one turns the list into the results, and the field must keep the
// focus (and the phone its keyboard) across that swap.
for (const ch of "elimina") {
  await p.send("Input.insertText", { text: ch });
  await sleep(80);
}
await p.send("Input.imeSetComposition", {
  text: "elimina",
  selectionStart: 7,
  selectionEnd: 7,
  replacementStart: 0,
  replacementEnd: 7,
});
await sleep(500);
expect("typed, the word composing again", await p.value(STATE), {
  field: "elimina",
  results: "Risultati per «elimina»",
});
// The field's own «×», at its right end.
await tap(p, f.x + f.w - 8, f.y + f.h / 2);
expect("after the «×»", await p.value(STATE), { field: "", results: null });
expect(
  "the field keeps the focus",
  await p.value(`document.activeElement?.matches('input[type=search]') ?? false`),
  true,
);
for (const n of [1, 2, 3])
  await p.send("Input.imeSetComposition", {
    text: "JIT".slice(0, n),
    selectionStart: n,
    selectionEnd: n,
  });
await p.send("Input.insertText", { text: "JIT" });
await sleep(500);
expect("«JIT» typed", await p.value(STATE), {
  field: "JIT",
  results: "Risultati per «JIT»",
});

await p.close();
process.exit(failures.length ? 1 : 0);
