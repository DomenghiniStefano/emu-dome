// The library with thousands of games (Trello #91), in headless Chrome on the mocked bridge
// (mock.js, `manyGames`): how many tiles are in the DOM, and how long a d-pad step takes, as
// nav.ts's `dispatchNav` (what `emu://nav` calls). Prints the numbers; with `--check` it also
// checks the windowed grid's behaviour (exit 1 on a failure). Not part of scripts/check: it needs
// a browser.
//
// Usage, headless and on ports nobody else uses (never take a busy port):
//   cd app; pnpm exec vite --port <free port> --strictPort
//   chrome --headless=new --disable-gpu --remote-debugging-port=<cdp> --user-data-dir=<scratch dir>
//   node scripts/headless/screens/library-scale.mjs <cdp> http://localhost:<port>/ [games] [--check]
//     [--families] [--phone [--grid] [--side]]
// Restart vite before measuring code edited in a worktree: its watcher can miss the writes.
//
// `--phone` (#29): a phone upright (412 × 892, the Galaxy S23), its library as the list (one row
// per step, «Gioca» at a row's right); with `--grid` the compact grid (three columns, a cover per
// step). `--side` (#105): the phone on its side (780 × 360, the S23 with its display zoomed), the
// list in two columns of rows. The checks follow each layout's moves.
import fs from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
const checking = args.includes("--check");
// `--families` (#102): the generated games grouped two by two (one tile per pair).
const grouped = args.includes("--families");
const phone = args.includes("--phone");
const compact = phone && args.includes("--grid");
const list = phone && !compact;
const side = phone && args.includes("--side");
// `--wide` (#223): the computer's default order «ultima partita», whose first game is the wide
// tile; checks it at 1280 × 800 and 640 × 480. Without it the desk is sorted by name (a plain
// grid, which the other checks walk).
const wide = args.includes("--wide");
const FLAGS = [
  "--check",
  "--families",
  "--phone",
  "--grid",
  "--side",
  "--wide",
];
const [cdpPort, baseUrl, count = "3000"] = args.filter(
  (a) => !FLAGS.includes(a),
);
if (!cdpPort || !baseUrl) {
  console.error(
    "usage: node library-scale.mjs <cdpPort> <baseUrl> [games] [--check] [--families] [--phone [--grid] [--side]]",
  );
  process.exit(2);
}
// A tile's parts, found by the design system's slots as useCoverWindow.ts's PART_SELECTOR finds them.
const COVER = '[data-slot="ed-tile__open"], [data-slot="ed-gamerow__open"]';
const PLAY = '[data-slot="ed-tile__actions"] > [data-slot="ed-btn"], [data-slot="ed-item__trail"] > [data-slot="ed-btn"]';
const MORE = '[data-slot="ed-tile__actions"] [aria-haspopup="menu"]';
const here = path.dirname(
  new URL(import.meta.url).pathname.replace(/^\/([A-Z]:)/, "$1"),
);
const mock = fs.readFileSync(path.join(here, "mock.js"), "utf8").replace(
  "__SCENARIO__",
  JSON.stringify({
    lang: "en",
    manyGames: Number(count),
    manyFamilies: grouped,
    ...(!phone && !wide ? { librarySort: "name" } : {}),
    ...(phone
      ? { device: "phone", libraryView: compact ? "grid" : "list" }
      : {}),
  }),
);

const res = await fetch(`http://127.0.0.1:${cdpPort}/json/new?about:blank`, {
  method: "PUT",
});
const target = await res.json();
const ws = new WebSocket(target.webSocketDebuggerUrl);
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
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const js = async (expression) => {
  const r = await send("Runtime.evaluate", {
    expression,
    awaitPromise: true,
    returnByValue: true,
  });
  if (r.result.exceptionDetails)
    throw new Error(
      r.result.exceptionDetails.exception?.description ??
        r.result.exceptionDetails.text,
    );
  return r.result.result.value;
};

let failures = 0;
const check = (what, got, want) => {
  if (!checking) return;
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failures++;
  console.log(
    `${ok ? "ok  " : "FAIL"} ${what}: ${JSON.stringify(got)}${ok ? "" : ` (want ${JSON.stringify(want)})`}`,
  );
};

await send("Page.enable");
await send(
  "Emulation.setDeviceMetricsOverride",
  side
    ? {
        width: 780,
        height: 360,
        deviceScaleFactor: 1,
        mobile: true,
        screenOrientation: { type: "landscapePrimary", angle: 90 },
      }
    : phone
      ? { width: 412, height: 892, deviceScaleFactor: 1, mobile: true }
      : wide
        ? { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false }
        : { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false },
);
// The focus ring and `:focus` as in a focused window.
await send("Emulation.setFocusEmulationEnabled", { enabled: true });
await send("Page.addScriptToEvaluateOnNewDocument", { source: mock });
await send("Page.navigate", { url: baseUrl });
// The library list is ready when its covers are there.
for (let i = 0; i < 60; i++) {
  await sleep(500);
  if (await js(`!!document.querySelector('${COVER}')`)) break;
}
await sleep(1000);

// Helpers in the page: a step timed to its next frame, and where the focus is.
await js(`(async () => {
  const nav = await import('/src/nav.ts')
  const frame = () => new Promise(r => requestAnimationFrame(() => setTimeout(r)))
  window.__step = async action => {
    const t0 = performance.now()
    nav.dispatchNav(action)
    const sync = performance.now() - t0
    await frame()
    await frame()
    return { sync, total: performance.now() - t0 }
  }
  window.__at = () => {
    const a = document.activeElement
    const tile = a?.closest('[data-game]')
    const part = !a ? null : a.matches('${COVER}') ? 'cover' : a.matches('${PLAY}') ? 'play' : a.matches('${MORE}') ? 'more' : a.tagName
    return { game: tile?.getAttribute('data-game') ?? null, part }
  }
  window.__ids = () => [...document.querySelectorAll('[data-game]')].map(t => t.getAttribute('data-game'))
  return true
})()`);

const main = "document.querySelector('main')";
const stats = async () =>
  js(`({
  tiles: document.querySelectorAll('[data-game]').length,
  buttons: document.querySelectorAll('main button').length,
  scrollHeight: ${main}.scrollHeight,
})`);
console.log(`games: ${Number(count) + 5}`, JSON.stringify(await stats()));

const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
const p95 = (xs) =>
  [...xs].sort((a, b) => a - b)[Math.floor(xs.length * 0.95)] ?? 0;
async function run(label, actions) {
  const sync = [];
  const total = [];
  for (const a of actions) {
    const t = await js(`__step(${JSON.stringify(a)})`);
    sync.push(t.sync);
    total.push(t.total);
  }
  console.log(
    `${label}: ${actions.length} steps, dispatchNav median ${median(sync).toFixed(2)} ms (p95 ${p95(sync).toFixed(2)}), to the next frame median ${median(total).toFixed(1)} ms (p95 ${p95(total).toFixed(1)})`,
  );
}

// From the first cover of the grid: down through the rows (cover → «Gioca» → next cover), right
// along a row, up again.
await js(
  `document.querySelector('${COVER}').focus({ preventScroll: true }); ${main}.scrollTop = 0`,
);
await sleep(300);
const first = await js("__at()");
await run("down", Array(60).fill("down"));
const afterDown = await js("__at()");
await run("right", Array(20).fill("right"));
await run("up", Array(40).fill("up"));
console.log("after the steps", JSON.stringify(await stats()));

if (checking && wide) {
  const box = (sel) =>
    js(
      `(() => { const e = document.querySelector('${sel}'); if (!e) return null; const r = e.getBoundingClientRect(); return { l: Math.round(r.left), t: Math.round(r.top), w: Math.round(r.width) } })()`,
    );
  const cols = () =>
    js(
      "getComputedStyle(document.querySelector('[data-game]').parentElement).gridTemplateColumns.trim().split(' ').length",
    );
  await js(`${main}.scrollTop = 0`);
  await sleep(300);
  const tiles = await js(
    "[...document.querySelectorAll('[data-game]')].slice(0, 2).map(t => t.getBoundingClientRect().width)",
  );
  check(
    "1280: the first tile spans two columns",
    tiles[0] > tiles[1] * 1.9,
    true,
  );
  await js(
    `document.querySelector('${COVER}').focus({ preventScroll: true })`,
  );
  const heroId = (await js("__at()")).game;
  const nextId = await js("__ids()[1]");
  await js("__step('right')");
  check("right from the cover: Riprendi", await js("__at()"), {
    game: heroId,
    part: "play",
  });
  await js("__step('right')");
  check("right from Riprendi: the next tile", await js("__at()"), {
    game: nextId,
    part: "cover",
  });
  await js("__step('left')");
  await js("__step('left')");
  check("left back to the wide cover", await js("__at()"), {
    game: heroId,
    part: "cover",
  });
  const before = await js("document.activeElement.getBoundingClientRect().top");
  await js("__step('down')");
  const at = await js("__at()");
  check(
    "down from the wide cover: a tile below it",
    at.game !== heroId &&
      at.part === "cover" &&
      (await js("document.activeElement.getBoundingClientRect().top")) > before,
    true,
  );
  // 640 x 480: two columns, so the grid is plain.
  await send("Emulation.setDeviceMetricsOverride", {
    width: 640,
    height: 480,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await sleep(800);
  check("640: two columns", await cols(), 2);
  const t640 = await js(
    "[...document.querySelectorAll('[data-game]')].slice(0, 2).map(t => Math.round(t.getBoundingClientRect().width))",
  );
  check(
    "640: the first tile is as wide as the others",
    t640[0] === t640[1],
    true,
  );
  check("640: no wide panel", await box("[data-game] dl"), null);
  console.log(`checks: ${failures ? `${failures} failed` : "all passed"}`);
} else if (checking) {
  // The checks below expect the windowed grid (Trello #91).
  const grid = "document.querySelector('[data-game]').parentElement";
  const coverOf = (game) =>
    `document.querySelector('[data-game="${game}"] :is(${COVER})')`;
  /** The focused tile's place: its left edge and its top in the scrolled content. */
  const place = () =>
    js(
      `(() => { const r = document.activeElement.getBoundingClientRect(); return { left: Math.round(r.left), top: Math.round(r.top + ${main}.scrollTop) } })()`,
    );
  const focusFirst = async () => {
    await js(`${main}.scrollTop = 0`);
    await sleep(300);
    await js(
      `document.querySelector('${COVER}').focus({ preventScroll: true })`,
    );
    await sleep(100);
  };

  check("the list is windowed", (await stats()).tiles < 200, true);
  if (side && list) {
    await js(`${main}.scrollTop = 0`);
    await sleep(300);
    check(
      "on its side: two columns of rows",
      await js(
        `getComputedStyle(${grid}).gridTemplateColumns.trim().split(/\\s+/).length`,
      ),
      2,
    );
    // A game is in view when its whole row is inside the main area.
    const whole = await js(`(() => {
      const m = ${main}.getBoundingClientRect()
      return [...document.querySelectorAll('[data-game]')].filter(t => {
        const r = t.getBoundingClientRect()
        return r.top >= m.top - 1 && r.bottom <= m.bottom + 1
      }).length
    })()`);
    check(`on its side: at least 6 games in view (${whole})`, whole >= 6, true);
  }

  // Down by rows: two steps on the desk (cover → «Gioca» or «…» → the cover below), one on the
  // phone (the next row, or the cover below), same column, lower.
  await focusFirst();
  const start = await place();
  let ok = true;
  let last = start.top;
  for (let i = 0; i < 20; i++) {
    await js("__step('down')");
    if (!phone) await js("__step('down')");
    const at = await js("__at()");
    const p = await place();
    if (at.part !== "cover" || p.left !== start.left || p.top <= last)
      ok = false;
    last = p.top;
  }
  check("down: 20 rows, each a cover in the same column, lower", ok, true);
  check(
    "down: the focused tile is in view",
    await js(
      `(() => { const r = document.activeElement.getBoundingClientRect(), m = ${main}.getBoundingClientRect(); return r.top >= m.top - 1 && r.bottom <= m.bottom + 1 })()`,
    ),
    true,
  );
  // A game that cannot start (its folder unreachable) has no step on its play button: one more
  // row down until a game that can, so the play button's step is always tried.
  const startable = () =>
    js(
      `!document.querySelector('[data-game="' + __at().game + '"] :is(${PLAY})')?.hasAttribute('aria-disabled')`,
    );
  for (let i = 0; i < 7 && phone && !(await startable()); i++)
    await js("__step('down')");
  await js("__step('right')");
  if (phone) {
    // The list's row and the compact grid's tile both lead to their play button (2026-12-02).
    check(
      list ? "right: the row's «Gioca»" : "right: the tile's play button",
      (await js("__at()")).part,
      "play",
    );
    if (list && side) {
      const from = (await js("__at()")).game;
      await js("__step('right')");
      const to = await js("__at()");
      check(
        "on its side, right from «Gioca»: the next column's row",
        to.part === "cover" && to.game !== from,
        true,
      );
      await js("__step('left')");
      check("and left again: back on that «Gioca»", await js("__at()"), {
        game: from,
        part: "play",
      });
    }
    await js("__step('left')");
    check(
      "left: back on the row or the cover",
      (await js("__at()")).part,
      "cover",
    );
  } else {
    check("right: the next cover", (await js("__at()")).part, "cover");
  }
  if (!phone) {
    await js("__step('down')");
    await js("__step('right')");
    check(
      "right along the strip: a «Gioca» or a «…»",
      ["play", "more"].includes((await js("__at()")).part),
      true,
    );
  }

  // Leaving the grid at its edges, by nav.ts's spatial rule.
  await focusFirst();
  await js("__step('up')");
  check(
    "up from the first row leaves the grid",
    await js(
      `document.activeElement !== document.body && !${grid}.contains(document.activeElement)`,
    ),
    true,
  );
  // The phone upright has its tab bar at the bottom, no rail at the left.
  if (!phone) {
    await focusFirst();
    await js("__step('left')");
    check(
      "left from the first column reaches the rail",
      await js("!!document.activeElement.closest('nav')"),
      true,
    );
  }

  // Scrolled away with the wheel: the focused tile leaves the DOM, the grid holds the focus
  // (no ring), a step goes on from that tile.
  await focusFirst();
  const parked = await js("__at()");
  // Where a step down from it lands: its «Gioca» on the desk, the next row (the list) or the
  // cover below (the compact grid: down never stops on a tile's play button) on the phone.
  const topIds = await js("__ids()");
  const cols = await js(
    `getComputedStyle(${grid}).gridTemplateColumns.trim().split(/\\s+/).length`,
  );
  const below = !phone
    ? { game: parked.game, part: "play" }
    : { game: topIds[cols], part: "cover" };
  await js(`${main}.scrollTop = ${main}.scrollHeight`);
  await sleep(400);
  check(
    "scrolled away: the focused tile left the DOM",
    await js(`!document.querySelector('[data-game="${parked.game}"]')`),
    true,
  );
  check(
    "scrolled away: the grid holds the focus",
    await js(`document.activeElement === ${grid}`),
    true,
  );
  check(
    "scrolled away: no ring on the grid",
    await js(
      `(() => { const s = getComputedStyle(${grid}); return s.outlineStyle === 'none' && s.boxShadow === 'none' })()`,
    ),
    true,
  );
  await js("__step('down')");
  await sleep(300);
  check(
    "a step from the parked grid moves from that tile",
    await js("__at()"),
    below,
  );
  // Scrolling back by hand gives the focus back to the parked tile.
  await focusFirst();
  await js(`${main}.scrollTop = ${main}.scrollHeight`);
  await sleep(400);
  await js(`${main}.scrollTop = 0`);
  await sleep(400);
  check(
    "scrolled back: the tile has the focus again",
    await js("__at()"),
    parked,
  );

  // Back from the details of a game far down: its cover gets the focus, although its row is not
  // in the DOM when the library mounts again.
  await js(`${main}.scrollTop = ${main}.scrollHeight`);
  await sleep(400);
  const far = await js(
    `[...document.querySelectorAll('[data-game]')].at(-1).getAttribute('data-game')`,
  );
  await js(`${coverOf(far)}.click()`);
  await sleep(800);
  check(
    "details open",
    await js("!document.querySelector('[data-game]')"),
    true,
  );
  await js(
    `import('/src/nav.ts').then(m => m.dispatchNav('back')).then(() => true)`,
  );
  await sleep(1000);
  check("back from details: its cover has the focus", await js("__at()"), {
    game: far,
    part: "cover",
  });
  check(
    "back from details: its cover is in view",
    await js(
      `(() => { const r = document.activeElement.getBoundingClientRect(), m = ${main}.getBoundingClientRect(); return r.top >= m.top - 1 && r.bottom <= m.bottom + 1 })()`,
    ),
    true,
  );
  // Scrolling with the wheel up from there, into rows never measured: what is on screen moves
  // by the scroll only (the rows measured above it do not make it jump).
  const jumps = await js(`(async () => {
    const box = ${main}
    const frame = () => new Promise(r => requestAnimationFrame(() => setTimeout(r)))
    let worst = 0
    for (let i = 0; i < 25; i++) {
      const m = box.getBoundingClientRect()
      const tile = [...document.querySelectorAll('[data-game]')].find(t => t.getBoundingClientRect().top > m.top + 200)
      if (!tile) return -1
      const id = tile.getAttribute('data-game')
      const before = tile.getBoundingClientRect().top
      box.scrollTop -= 600
      const want = before + 600
      await frame(); await frame(); await frame()
      const now = document.querySelector('[data-game="' + id + '"]')
      if (now) worst = Math.max(worst, Math.abs(now.getBoundingClientRect().top - want))
    }
    return Math.round(worst)
  })()`);
  check(
    `wheel up into unmeasured rows: nothing jumps (worst ${jumps} px, 1 is rounding)`,
    jumps >= 0 && jumps <= 1,
    true,
  );
  console.log(`checks: ${failures ? `${failures} failed` : "all passed"}`);
}

ws.close();
await fetch(`http://127.0.0.1:${cdpPort}/json/close/${target.id}`);
process.exit(failures ? 1 : 0);
