// What the headless compare scripts share (screens/compare.mjs, compare-design.mjs): a tab of the
// headless Chrome on a CDP port, and a pixel compare run inside it (no image library in the repo).

/** A new tab: `send(method, params)` resolves with the CDP answer; `close()` closes the tab. */
export async function openTab(cdpPort) {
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

/** Decodes the two PNG data URLs in the tab; `{ size }` when their sizes differ, otherwise
 * `{ pixels, diff, box }` (the box around the pixels that differ, null when none do). */
export async function pixelDiff(tab, a, b) {
  const fn = `async (a, b) => {
  const load = src => new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.src = src })
  const [x, y] = await Promise.all([load(a), load(b)])
  if (x.width !== y.width || x.height !== y.height) return { size: [x.width, x.height, y.width, y.height] }
  const px = img => { const c = document.createElement('canvas'); c.width = img.width; c.height = img.height
    const g = c.getContext('2d'); g.drawImage(img, 0, 0); return g.getImageData(0, 0, c.width, c.height).data }
  const p = px(x), q = px(y)
  let diff = 0, box = [1e9, 1e9, -1, -1]
  for (let i = 0; i < p.length; i += 4) {
    if (p[i] !== q[i] || p[i+1] !== q[i+1] || p[i+2] !== q[i+2] || p[i+3] !== q[i+3]) {
      diff++; const k = i / 4, xx = k % x.width, yy = Math.floor(k / x.width)
      box = [Math.min(box[0], xx), Math.min(box[1], yy), Math.max(box[2], xx), Math.max(box[3], yy)]
    }
  }
  return { pixels: x.width * x.height, diff, box: diff ? box : null }
}`;
  const r = await tab.send("Runtime.evaluate", {
    expression: `(${fn})(${JSON.stringify(a)}, ${JSON.stringify(b)})`,
    awaitPromise: true,
    returnByValue: true,
  });
  return r.result.result.value;
}

/** A PNG file's bytes as a data URL. */
export const pngUrl = (bytes) => "data:image/png;base64," + Buffer.from(bytes).toString("base64");
