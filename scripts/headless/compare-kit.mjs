// Every Kit card against its section of the app's Kit page, value by value (Trello «Ridisegno 12»):
// compare-design.mjs puts one card beside one section as a picture; this one runs all of them in
// the themes and densities asked for, and compares the computed styles instead of the pixels, so
// the result is a list to read and not hundreds of pictures to look at.
//
// For each card (`<design-dir>/<Name>/preview.html`, the copy described in its READY file) and each
// theme, the card is loaded, then the theme set on <html> and on its `.ed-root`s (setTheme); for
// each theme x density the app's Kit page is loaded once (`?nav&theme=..&density=..#kit`) and each section (`#<name in lower case>`) read. An
// element is keyed by its Kit class: `data-slot` in the app, the first `ed-` class without `--` in
// the card. Each one's context is its closest `[data-theme]` (else the theme asked for) and its
// density (`[data-layout="tv"]` -> tv, else `[data-density="touch"]` -> touch, else desktop): the
// card draws every density on one page, the app one at a time, and both force a theme or density on
// a few frames. For every distinct style the card draws for a class in that context, the app's
// closest style for the same class is found; a difference is listed with both values.
// What it cannot see: hover and press (the card's `is-hover` / `is-press` samples are listed with
// their classes, the app cannot draw them at rest), sizes set by the sample's content, an element the
// app keys under another name, colours of tokens tokens.json defines for dark only (the card renders
// them dark in light, READY «Known limits»), anything but the properties in PROPS.
//
// Usage (from the repo root; Chrome headless on <cdpPort>, `pnpm dev` on <appBase>):
//   node scripts/headless/compare-kit.mjs <cdpPort> <appBase> --design-dir <dir> --out <dir>
//        [--themes dark,black,light] [--densities desktop,touch,tv] [--only Button,Badge] [--shots]
// Writes <out>/<theme>-<density>.json (the differences per card) and, with --shots, the card's page
// <out>/shots/<Name>-<theme>.png and the section <out>/shots/<Name>-<theme>-<density>.png.
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { openTab } from './cdp.mjs'

const argv = process.argv.slice(2)
const [cdpPort, appBase] = argv
const opt = (name, fallback) => {
  const i = argv.indexOf(`--${name}`)
  return i > 0 ? argv[i + 1] : fallback
}
const designDir = opt('design-dir')
const out = opt('out')
// `--self-test` needs no browser, card or folder: it runs alone, below once the rules are defined.
const selfTest = argv.includes('--self-test')
if (!selfTest && (!cdpPort || !appBase || !designDir || !out)) {
  console.error('usage: node compare-kit.mjs <cdpPort> <appBase> --design-dir <dir> --out <dir> [--themes ..] [--densities ..] [--only ..] [--shots]')
  process.exit(2)
}
const themes = opt('themes', 'dark,black,light').split(',')
const densities = opt('densities', 'desktop,touch,tv').split(',')
const only = opt('only')?.split(',')
const shots = argv.includes('--shots')
const names = selfTest ? [] : fs
  .readdirSync(designDir)
  .filter(n => fs.existsSync(path.join(designDir, n, 'preview.html')))
  .filter(n => !only || only.includes(n))
const sleep = ms => new Promise(ok => setTimeout(ok, ms))
const WIDTH = 1440

const PROPS = [
  'font-size', 'font-weight', 'line-height', 'letter-spacing',
  'padding-top', 'padding-right', 'padding-bottom', 'padding-left',
  'border-top-left-radius', 'border-top-width', 'border-top-style', 'border-top-color',
  'column-gap', 'row-gap', 'min-height', 'height',
  'color', 'background-color', 'box-shadow', 'opacity',
  'outline-style', 'outline-width', 'outline-color', 'outline-offset',
]

// Read in the page: every keyed, laid-out element under `root` with its context and its values.
const COLLECT = `(sel, theme, props, app) => {
  const root = sel ? document.querySelector(sel) : document.body
  if (!root) return null
  const out = []
  for (const e of root.querySelectorAll('*')) {
    const slot = app
      ? (e.getAttribute('data-slot') || '')
      : ([...e.classList].find(c => c.startsWith('ed-') && !c.includes('--') && c !== 'ed-root') || '')
    if (!slot.startsWith('ed-')) continue
    const r = e.getBoundingClientRect()
    if (!r.width || !r.height) continue
    const s = getComputedStyle(e)
    if (s.visibility === 'hidden' || s.display === 'none') continue
    const t = e.closest('[data-theme]')
    const density = e.closest('[data-layout="tv"]') ? 'tv' : e.closest('[data-density="touch"]') ? 'touch' : 'desktop'
    out.push({
      slot,
      theme: t && t !== document.documentElement ? t.getAttribute('data-theme') : theme,
      density,
      cls: app ? '' : e.className.baseVal ?? e.className,
      tag: e.tagName,
      inherits: !!e.parentElement && ['font-size', 'line-height', 'color'].map(p => getComputedStyle(e.parentElement).getPropertyValue(p) === s.getPropertyValue(p)),
      v: props.map(p => s.getPropertyValue(p)),
    })
  }
  return out
}`

async function load(url, { before } = {}) {
  const p = await openTab(cdpPort)
  await p.send('Page.enable')
  await p.send('Runtime.enable')
  await p.send('Emulation.setDeviceMetricsOverride', { width: WIDTH, height: 900, deviceScaleFactor: 1, mobile: false })
  await p.send('Emulation.setFocusEmulationEnabled', { enabled: true })
  if (before) await p.send('Page.addScriptToEvaluateOnNewDocument', { source: before })
  await p.send('Page.navigate', { url })
  return p
}
/** A card's theme, set once it has loaded: on <html> and on every `.ed-root` that does not force one
 * of its own. A script run before the document exists found no <html> to set it on, so the black and
 * light cards rendered dark; and a card's `.ed-root` takes the theme's tokens only from its own
 * attribute (tokens.css's `[data-theme=…]` blocks). */
const setTheme = theme => `(() => {
  document.documentElement.setAttribute('data-theme', ${JSON.stringify(theme)})
  for (const r of document.querySelectorAll('.ed-root:not([data-theme])')) r.setAttribute('data-theme', ${JSON.stringify(theme)})
  return new Promise(ok => requestAnimationFrame(() => requestAnimationFrame(() => ok(true))))
})()`
const evaluate = async (p, expression) => {
  // A page reloaded under it (the dev server's hot reload) never answers: give up after a minute.
  const r = await Promise.race([
    p.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }),
    sleep(60000).then(() => ({ result: { exceptionDetails: { text: `no answer in 60 s: ${expression.slice(0, 80)}` } } })),
  ])
  if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.text + ' ' + (r.result.exceptionDetails.exception?.description ?? ''))
  return r.result.result.value
}
// The app scrolls inside its <main>: the element is scrolled to the top and the viewport made as tall
// as it (at most MAX_H, so a long page does not take the little memory this PC has).
const MAX_H = 4000
async function shoot(p, file, sel) {
  const target = sel ? `document.querySelector(${JSON.stringify(sel)})` : 'document.body'
  const h = await evaluate(p, `(() => { const e = ${target}; if (!e) return 0; e.scrollIntoView({ block: 'start' }); return Math.ceil(Math.max(e.getBoundingClientRect().height, e.scrollHeight)) })()`)
  if (!h) return
  await p.send('Emulation.setDeviceMetricsOverride', { width: WIDTH, height: Math.min(h, MAX_H), deviceScaleFactor: 1, mobile: false })
  await sleep(300)
  const box = await evaluate(p, `(() => { const e = ${target}; e.scrollIntoView({ block: 'start' }); const b = e.getBoundingClientRect();
    return { x: Math.max(0, b.x), y: Math.max(0, b.y), width: Math.max(1, Math.min(b.width, innerWidth)), height: Math.max(1, Math.min(b.height || innerHeight, innerHeight - Math.max(0, b.y))), scale: 1 } })()`)
  const shot = await p.send('Page.captureScreenshot', { format: 'png', clip: box })
  fs.writeFileSync(file, Buffer.from(shot.result.data, 'base64'))
}

// The card's copy with the design system's two stylesheets, as compare-design.mjs makes it.
function designUrl(name) {
  const file = path.join(designDir, name, 'preview.html')
  const ds = path.join(designDir, 'ds', 'emudome')
  const links = ['tokens.css', 'bundle.css'].map(f => `<link rel="stylesheet" href="${pathToFileURL(path.join(ds, f)).href}">`).join('')
  const copy = path.join(out, 'cards', `${name}.html`)
  fs.mkdirSync(path.dirname(copy), { recursive: true })
  fs.writeFileSync(copy, fs.readFileSync(file, 'utf8').replace(/<head>/i, `<head>${links}`))
  return pathToFileURL(copy).href
}

// The app stands without Tauri, as kit-nav.mjs does.
const BRIDGE = `
window.__TAURI_INTERNALS__ = {
  metadata: { currentWindow: { label: 'main' }, currentWebview: { windowLabel: 'main', label: 'main' } },
  transformCallback: () => 1, unregisterCallback() {},
  convertFileSrc: (p, protocol = 'asset') => 'http://' + protocol + '.localhost/' + encodeURIComponent(p),
  invoke: async cmd => (cmd === 'plugin:event|listen' ? 1 : cmd === 'theme' ? 'dark' : null),
}
window.__TAURI_EVENT_PLUGIN_INTERNALS__ = { unregisterListener() {} }
`

// `color(srgb r g b / a)` and `rgb[a](...)` as one form, so the same colour written two ways is equal.
const rgba = c =>
  c
    .replace(/color\(srgb ([\d.]+) ([\d.]+) ([\d.]+)(?: \/ ([\d.]+))?\)/g, (_, r, g, b, a = '1') =>
      `rgba(${[r, g, b].map(x => Math.round(x * 255)).join(', ')}, ${+(+a).toFixed(3)})`)
    .replace(/rgb\((\d+), (\d+), (\d+)\)/g, 'rgba($1, $2, $3, 1)')
const at = name => PROPS.indexOf(name)
/** The values as compared: colours in one form; a border's style and colour dropped where its width
 * is 0, an outline's where its style is none; the 1px padding-block a <button> keeps from the browser
 * (the card's reset has 0) dropped, it is one finding for the whole app and not one per button. */
function normal(e) {
  const v = e.v.map(rgba)
  if (v[at('border-top-width')] === '0px') v[at('border-top-style')] = v[at('border-top-color')] = '-'
  if (v[at('outline-style')] === 'none') v[at('outline-width')] = v[at('outline-color')] = v[at('outline-offset')] = '-'
  if (e.tag === 'BUTTON') for (const p of ['padding-top', 'padding-bottom']) if (v[at(p)] === '1px') v[at(p)] = '0px'
  // A flex item's `min-height: auto` and a set 0 draw the same here (no content forces either).
  if (v[at('min-height')] === 'auto') v[at('min-height')] = '0px'
  return v
}
const INHERITED = ['font-size', 'line-height', 'color']
/** The properties that differ. A text value both sides inherit from the page around (the card's
 * `.pv`, the Kit page's <main>) says nothing about the component: skipped. */
function diffOf(d, a) {
  return PROPS.flatMap((p, i) => {
    const k = INHERITED.indexOf(p)
    if (k >= 0 && d.inherits?.[k] && a.inherits?.[k]) return []
    return a.v[i] === d.v[i] ? [] : [[p, d.v[i], a.v[i]]]
  })
}

/** Each distinct style the card draws, in the context asked for, against the app's closest one. */
export function differences(design, app, theme, density) {
  const here = list => list.filter(e => e.theme === theme && e.density === density).map(e => ({ ...e, v: normal(e) }))
  const d = here(design)
  const a = here(app)
  const seen = new Set()
  const found = []
  for (const e of d) {
    const key = e.slot + '|' + e.v.join('|')
    if (seen.has(key)) continue
    seen.add(key)
    const same = a.filter(x => x.slot === e.slot)
    if (!same.length) {
      found.push({ slot: e.slot, cls: e.cls, missing: true })
      continue
    }
    const best = same
      .map(x => ({ x, diff: diffOf(e, x) }))
      .sort((m, n) => m.diff.length - n.diff.length)[0]
    if (best.diff.length) found.push({ slot: e.slot, cls: e.cls, diff: best.diff })
  }
  return found
}

// The differences function checked on a small case: equal, one value off, a class the app lacks;
// and `normal`'s border rule: a border 0 wide in another colour is no difference, 1 wide it is.
if (selfTest) {
  const v = PROPS.map(() => '0')
  const off = [...v]
  off[0] = '1'
  const edge = (width, color) => {
    const e = [...v]
    e[at('border-top-width')] = width
    e[at('border-top-color')] = color
    return e
  }
  const ctx = { theme: 'dark', density: 'desktop' }
  const r = differences(
    [{ slot: 'ed-a', ...ctx, cls: 'ed-a', v }, { slot: 'ed-b', ...ctx, cls: 'ed-b', v: off }, { slot: 'ed-c', ...ctx, cls: 'ed-c', v },
      { slot: 'ed-d', ...ctx, cls: 'ed-d', v: edge('0px', 'rgb(255, 0, 0)') }, { slot: 'ed-e', ...ctx, cls: 'ed-e', v: edge('1px', 'rgb(255, 0, 0)') }],
    [{ slot: 'ed-a', ...ctx, v }, { slot: 'ed-b', ...ctx, v },
      { slot: 'ed-d', ...ctx, v: edge('0px', 'rgb(0, 0, 255)') }, { slot: 'ed-e', ...ctx, v: edge('1px', 'rgb(0, 0, 255)') }],
    'dark', 'desktop',
  )
  const ok = r.length === 3 && r[0].diff?.[0]?.[0] === PROPS[0] && r[1].missing === true &&
    r[2].slot === 'ed-e' && r[2].diff?.length === 1 && r[2].diff[0][0] === 'border-top-color'
  console.log(ok ? 'self-test ok' : `self-test FAILED ${JSON.stringify(r)}`)
  process.exit(ok ? 0 : 1)
}

// `--from-raw`: the comparison again from <out>/raw/, no browser (after a change to the rules above).
if (argv.includes('--from-raw')) {
  for (const theme of themes) {
    const design = JSON.parse(fs.readFileSync(path.join(out, 'raw', `design-${theme}.json`), 'utf8'))
    for (const density of densities) {
      const app = JSON.parse(fs.readFileSync(path.join(out, 'raw', `app-${theme}-${density}.json`), 'utf8'))
      const result = Object.fromEntries(names.map(n => [n, app[n] ? { differences: differences(design[n] ?? [], app[n], theme, density) } : { noSection: true }]))
      fs.writeFileSync(path.join(out, `${theme}-${density}.json`), JSON.stringify(result, null, 1))
    }
  }
  process.exit(0)
}
fs.mkdirSync(path.join(out, 'shots'), { recursive: true })
fs.mkdirSync(path.join(out, 'raw'), { recursive: true })
const design = {}
for (const theme of themes) {
  for (const name of names) {
    const p = await load(designUrl(name))
    await sleep(1200)
    await evaluate(p, setTheme(theme))
    await evaluate(p, 'document.fonts.ready.then(() => true)')
    design[`${name}|${theme}`] = await evaluate(p, `(${COLLECT})(null, ${JSON.stringify(theme)}, ${JSON.stringify(PROPS)}, false)`)
    if (shots) await shoot(p, path.join(out, 'shots', `${name}-${theme}.png`))
    await p.close()
  }
  fs.writeFileSync(path.join(out, 'raw', `design-${theme}.json`), JSON.stringify(Object.fromEntries(names.map(n => [n, design[`${n}|${theme}`]]))))
  console.log(`cards read in ${theme}`)
}
for (const theme of themes) {
  for (const density of densities) {
    const p = await load(`${appBase}?nav&theme=${theme}&density=${density}#kit`, { before: BRIDGE })
    // A cold dev server on a slow machine takes tens of seconds for the whole Kit page.
    for (let i = 0; i < 240 && !(await evaluate(p, `document.readyState === 'complete' && document.querySelectorAll('main > section[id]').length > 40`)); i++) await sleep(250)
    await sleep(1500)
    await evaluate(p, 'document.fonts.ready.then(() => true)')
    // The page's sticky switches would cover the top of each section in its picture.
    if (shots) await evaluate(p, `document.querySelector('main > header').style.display = 'none'`)
    const result = {}
    const raw = {}
    for (const name of names) {
      const id = `#${name.toLowerCase()}`
      const app = await evaluate(p, `(${COLLECT})(${JSON.stringify(id)}, ${JSON.stringify(theme)}, ${JSON.stringify(PROPS)}, true)`)
      if (app === null) {
        result[name] = { noSection: true }
        continue
      }
      raw[name] = app
      result[name] = { differences: differences(design[`${name}|${theme}`] ?? [], app, theme, density) }
      if (shots) await shoot(p, path.join(out, 'shots', `${name}-${theme}-${density}.png`), id)
    }
    await p.close()
    fs.writeFileSync(path.join(out, `${theme}-${density}.json`), JSON.stringify(result, null, 1))
    // What was read, so the comparison can be done again without a browser (raw/).
    fs.writeFileSync(path.join(out, 'raw', `app-${theme}-${density}.json`), JSON.stringify(raw))
    const n = Object.values(result).reduce((s, r) => s + (r.differences?.length ?? 0), 0)
    console.log(`${theme}-${density}: ${n} differences in ${names.length} cards`)
  }
}
