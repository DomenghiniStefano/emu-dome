// Pixel compare of <beforeDir>/<name>.png and <afterDir>/<name>.png, decoded by headless Chrome.
// Usage: node compare.mjs <cdpPort> <beforeDir> <afterDir>
// Keep the screenshots outside the repository (a scratch folder).
import fs from "node:fs";
import path from "node:path";
import { openTab, pixelDiff, pngUrl } from "../cdp.mjs";

const [cdpPort, before, after] = process.argv.slice(2);
const tab = await openTab(cdpPort);
for (const f of fs.readdirSync(before).filter((f) => f.endsWith(".png"))) {
  const r = await pixelDiff(
    tab,
    pngUrl(fs.readFileSync(path.join(before, f))),
    pngUrl(fs.readFileSync(path.join(after, f))),
  );
  console.log(f.padEnd(22), JSON.stringify(r));
}
await tab.close();
