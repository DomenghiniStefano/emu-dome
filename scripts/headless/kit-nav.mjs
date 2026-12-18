// The design system's primitives with the app's navigation, in a real browser: the Kit page
// (`#kit`) in headless Chrome, driven by trusted key presses (the keyboard) and by nav.ts's
// `dispatchNav` (what the controller's `emu://nav` steps call). It checks what happy-dom cannot
// run (Reka's roving focus and slider keys) and the rule of nav.ts that hands those keys to Reka
// (docs/specs/2026-11-18-design-system-foundations.md, Decision 6). Not part of scripts/check: it
// needs a browser. Exit 0 = every check passed, 1 = a check failed (each is printed).
//
// Usage, headless and on ports nobody else uses (never take a busy port):
//   cd app; pnpm exec vite --port 5292 --strictPort
//   chrome --headless=new --disable-gpu --remote-debugging-port=9333 --user-data-dir=<scratch dir>
//   node scripts/headless/kit-nav.mjs 9333 http://localhost:5292/
const [cdpPort, baseUrl] = process.argv.slice(2)
if (!cdpPort || !baseUrl) {
  console.error('usage: node scripts/headless/kit-nav.mjs <cdpPort> <baseUrl>')
  process.exit(2)
}

// The Tauri bridge, answered with nothing: the Kit page only needs the app's modules to load.
const BRIDGE = `
window.__TAURI_INTERNALS__ = {
  metadata: { currentWindow: { label: 'main' }, currentWebview: { windowLabel: 'main', label: 'main' } },
  transformCallback: () => 1,
  unregisterCallback() {},
  convertFileSrc: (p, protocol = 'asset') => 'http://' + protocol + '.localhost/' + encodeURIComponent(p),
  invoke: async cmd => (cmd === 'plugin:event|listen' ? 1 : cmd === 'theme' ? 'dark' : null),
}
window.__TAURI_EVENT_PLUGIN_INTERNALS__ = { unregisterListener() {} }
`

const res = await fetch(`http://127.0.0.1:${cdpPort}/json/new?about:blank`, { method: 'PUT' })
const target = await res.json()
const ws = new WebSocket(target.webSocketDebuggerUrl)
await new Promise(ok => (ws.onopen = ok))
let id = 0
const pending = new Map()
ws.onmessage = m => {
  const msg = JSON.parse(m.data)
  if (msg.id && pending.has(msg.id)) pending.get(msg.id)(msg)
}
const send = (method, params = {}) =>
  new Promise(ok => {
    const n = ++id
    pending.set(n, ok)
    ws.send(JSON.stringify({ id: n, method, params }))
  })
const sleep = ms => new Promise(r => setTimeout(r, ms))
const js = async expression => {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
  if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.text)
  return r.result.result.value
}
/** After a navigation: waits for the new page's Kit (a slow machine takes far more than the old
 * fixed 3.5 s on a cold dev server), then a second for what mounts after it. The mark tells the old
 * document from the new one. */
const loaded = async () => {
  const ready = `!window.__kitNavOld && document.readyState === 'complete' && !!document.querySelector('main section[id], [data-slot="tabs-trigger"]')`
  for (let i = 0; i < 240; i++) {
    const r = await send('Runtime.evaluate', { expression: ready, returnByValue: true })
    if (r.result?.result?.value === true) break
    await sleep(250)
  }
  await sleep(1000)
  await send('Runtime.evaluate', { expression: 'window.__kitNavOld = true' })
}
const VK = { ArrowRight: 39, ArrowLeft: 37, ArrowDown: 40, ArrowUp: 38, Enter: 13, Escape: 27 }
const press = async key => {
  const k = { key, code: key, windowsVirtualKeyCode: VK[key] }
  await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...k })
  await send('Input.dispatchKeyEvent', { type: 'keyUp', ...k })
  await sleep(250)
}
/** A controller step: nav.ts's own dispatchNav, the module instance the page runs. */
const pad = async action => {
  await js(`import('/src/nav.ts').then(m => m.dispatchNav(${JSON.stringify(action)}))`)
  await sleep(250)
}
const focus = async selector => {
  await js(`document.querySelector(${JSON.stringify(selector)}).focus()`)
  await sleep(150)
}
/** The page as a window in front: a background tab fires no focus events and matches no `:focus`.
 * Set after every navigation, off first: setting it while it is already on does nothing, and the
 * new document then reports `hasFocus() === false` (the TV rows' `surface-bright` never matched). */
const focusEmulation = async () => {
  await send('Emulation.setFocusEmulationEnabled', { enabled: false })
  await send('Emulation.setFocusEmulationEnabled', { enabled: true })
}
const active = () => js('document.activeElement?.textContent?.trim() ?? ""')
const attr = (selector, name) =>
  js(`document.querySelector(${JSON.stringify(selector)})?.getAttribute(${JSON.stringify(name)})`)

let failures = 0
const check = (what, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want)
  if (!ok) failures++
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}: ${JSON.stringify(got)}${ok ? '' : ` (want ${JSON.stringify(want)})`}`)
}

await send('Page.enable')
await send('Page.addScriptToEvaluateOnNewDocument', { source: BRIDGE })
await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 1500, deviceScaleFactor: 1, mobile: false })
await send('Page.navigate', { url: `${baseUrl}#kit-legacy` })
await loaded()

// Tabs: one key, one tab; the controller the same; Enter / A opens; past the end nav.ts moves on.
const tab = '[data-slot="tabs-trigger"]'
await focus(tab)
await press('ArrowRight')
check('tabs: ArrowRight moves one tab', await active(), 'Remap')
await pad('left')
check('tabs: a controller step moves one tab', await active(), 'Overview')
await pad('right')
await press('Enter')
check('tabs: Enter opens the focused tab', await js(`[...document.querySelectorAll('${tab}')].find(t => t.dataset.state === 'active')?.textContent.trim()`), 'Remap')
await pad('right')
check('tabs: past the last enabled tab, nav.ts moves on', await active(), 'Saves')

// Segmented: the first "Speed" group of the Kit's Segmented section.
const seg = '[data-slot="segmented"][aria-label="Speed"] [data-slot="segmented-item"]'
await focus(seg)
await press('ArrowRight')
check('segmented: ArrowRight moves one segment', await active(), 'Fast forward')
await pad('confirm')
check('segmented: A chooses', await js(`[...document.querySelectorAll('${seg}')].find(i => i.dataset.state === 'on')?.textContent.trim()`), 'Fast forward')

// Switch: one Enter, one toggle; one A, one toggle.
const sw = '[data-slot="switch"][aria-label="Off"]'
await focus(sw)
await press('Enter')
check('switch: Enter toggles once', await attr(sw, 'aria-checked'), 'true')
await pad('confirm')
check('switch: A toggles once', await attr(sw, 'aria-checked'), 'false')

// Slider: left / right step (keyboard and controller), down leaves it.
const thumb = '[role="slider"][aria-label="Volume"]'
await focus(thumb)
await press('ArrowRight')
check('slider: ArrowRight steps once', await attr(thumb, 'aria-valuenow'), '71')
await pad('right')
check('slider: a controller step steps once', await attr(thumb, 'aria-valuenow'), '72')
check('slider: the focus stays', await js('document.activeElement.getAttribute("role")'), 'slider')
await pad('down')
// Another slider may sit below it (the EdgeFill state): leaving means leaving this one.
check('slider: down leaves it', (await js('document.activeElement.getAttribute("aria-label")')) !== 'Volume', true)

// Select: A opens on the chosen option, a step moves, A picks and the focus goes back.
const field = '[data-slot="select-trigger"][aria-label="Language"]'
await focus(field)
await pad('confirm')
check('select: A opens the list', await js('!!document.querySelector("[role=listbox]")'), true)
check('select: on the chosen option', await active(), 'Like the system')
await pad('down')
check('select: a step moves one option', await active(), 'English')
await pad('confirm')
check('select: A picks', await js(`document.querySelector('${field}').textContent.trim()`), 'English')
check('select: the list closes, the focus goes back', await js(`document.activeElement === document.querySelector('${field}')`), true)
await press('Enter')
await press('ArrowDown')
await press('Escape')
check('select: Escape closes without picking', await js(`document.querySelector('${field}').textContent.trim()`), 'English')
await pad('confirm')
await pad('back')
check('select: B closes', await js('!!document.querySelector("[role=listbox]")'), false)

// Dialog: opens on its data-nav-initial control; B and Escape close it; the focus goes back.
const trigger = '[data-slot="dialog-trigger"]'
await focus(trigger)
await press('Enter')
check('dialog: opens on its data-nav-initial control', await active(), 'Cancel')
await pad('right')
check('dialog: steps stay inside', await active(), 'Restart')
await pad('back')
check('dialog: B closes', await js('!!document.querySelector("[data-slot=dialog-content]")'), false)
check('dialog: the focus goes back to the trigger', await js(`document.activeElement === document.querySelector('${trigger}')`), true)
await press('Enter')
await press('Escape')
check('dialog: Escape closes, the focus goes back', await js(`!document.querySelector('[data-slot=dialog-content]') && document.activeElement === document.querySelector('${trigger}')`), true)

// Ridisegno 03: the new Kit's fields and choices (`#kit`), found by the texts its sections show.
// A new query, so the page loads again (a hash change alone does not).
await send('Page.navigate', { url: `${baseUrl}?ds#kit` })
await loaded()
const byText = (sel, text) =>
  `[...document.querySelectorAll(${JSON.stringify(sel)})].find(e => e.textContent.trim() === ${JSON.stringify(text)})`
const focusText = async (sel, text) => {
  await js(`${byText(sel, text)}.focus()`)
  await sleep(150)
}
const inputOf = text => `${byText('[data-slot="ed-choice"]', text)}.querySelector('input')`

// Segmented: the arrows move the focus without choosing; A chooses.
const opt = '[data-slot="ed-seg"][aria-label="Velocità"] [data-slot="ed-seg__opt"]'
await focusText(opt, 'Normale')
await press('ArrowRight')
check('ds segmented: ArrowRight moves the focus', await active(), 'Veloce')
check('ds segmented: moving does not choose', await js(`${byText(opt, 'Normale')}.getAttribute('aria-checked')`), 'true')
await pad('confirm')
check('ds segmented: A chooses', await js(`${byText(opt, 'Veloce')}.getAttribute('aria-checked')`), 'true')

// Chip: the focus passing over a chip leaves it off; A toggles it.
await focusText('[data-slot="ed-chip"]', 'Game Boy Advance42')
await pad('right')
check('ds chip: a step moves to the next chip', await active(), 'Nintendo DS7')
check('ds chip: moving does not toggle', await js('document.activeElement.getAttribute("aria-pressed")'), 'false')
await pad('confirm')
check('ds chip: A toggles it on', await js('document.activeElement.getAttribute("aria-pressed")'), 'true')

// Checkbox, RadioGroup, Switch: native inputs; Enter / A clicks, the arrows move without choosing.
await js(`${inputOf('Mai giocati')}.focus()`)
await press('Enter')
check('ds checkbox: Enter toggles', await js(`${inputOf('Mai giocati')}.checked`), true)
await js(`${inputOf('BassaRisponde prima, può gracchiare')}.focus()`)
await press('ArrowDown')
check('ds radio: ArrowDown moves the focus', await js(`document.activeElement === ${inputOf('BilanciataVa bene quasi sempre')}`), true)
await press('ArrowDown')
check('ds radio: moving does not choose', await js(`${inputOf('BilanciataVa bene quasi sempre')}.checked`), true)
await pad('confirm')
check('ds radio: A chooses', await js(`${inputOf('SicuraPer i dispositivi lenti')}.checked`), true)
await js(`${inputOf('Vibrazione del controller')}.focus()`)
await pad('confirm')
check('ds switch: A turns it on', await js(`${inputOf('Vibrazione del controller')}.checked`), true)

// Slider: left / right step it, down leaves it.
await focus('[data-slot="ed-slider__thumb"][aria-valuetext="45 %"]')
await press('ArrowRight')
check('ds slider: ArrowRight steps once', await js('document.activeElement.getAttribute("aria-valuenow")'), '46')
await pad('right')
check('ds slider: a controller step steps once', await js('document.activeElement.getAttribute("aria-valuenow")'), '47')
await js('window.__thumb = document.activeElement')
await pad('down')
check('ds slider: down leaves it', await js('document.activeElement !== window.__thumb'), true)

// Select: A opens on the chosen option, a step moves, A picks and closes; B closes.
// Ridisegno 07: inside the Select section (the ScopeBar's, sorted before it, has one too).
const dsField = '#select [data-slot="ed-select"]'
await focus(dsField)
await pad('confirm')
// The field's own state: the CommandPalette's samples keep three listboxes on the page at all times.
check('ds select: A opens the list', await attr(dsField, 'aria-expanded'), 'true')
check('ds select: on the chosen option', await active(), 'Italiano')
await pad('down')
check('ds select: a step moves one option', await active(), 'English')
await pad('confirm')
check('ds select: A picks', await js(`document.querySelector('${dsField}').textContent.trim()`), 'English')
check('ds select: the focus goes back', await js(`document.activeElement === document.querySelector('${dsField}')`), true)
await pad('confirm')
await pad('back')
check('ds select: B closes', await js(`document.querySelector('${dsField}').getAttribute('aria-expanded') === 'false' && !document.querySelector('[data-slot=ed-listbox]')`), true)

// DateTimeField: A enters the parts, the arrows change one, B leaves them.
const dt = '#datetimefield [data-slot="ed-datetime"]'
await focus(dt)
await pad('confirm')
check('ds datetime: A enters a part', await js('document.activeElement.getAttribute("role")'), 'spinbutton')
const before = await js('document.activeElement.textContent')
await press('ArrowUp')
check('ds datetime: ArrowUp changes the part', (await js('document.activeElement.textContent')) !== before, true)
await pad('back')
check('ds datetime: B leaves the parts', await js(`document.activeElement === document.querySelector('${dt}')`), true)

// Search: Esc empties it first.
const search = 'input[type="search"]:not([placeholder])'
await focus(search)
await press('Escape')
check('ds search: Esc empties it', await js(`document.querySelector('${search}').value`), '')

// CaptureField: A starts listening, Esc stops it.
await focusText('[data-slot="ed-capture"]', 'F1')
await pad('confirm')
check('ds capture: A starts listening', await js('document.activeElement.dataset.state === "listening"'), true)
await press('Escape')
check('ds capture: Esc stops it', await active(), 'F1')

// Ridisegno 05: the overlays of the new Kit, on its live samples (desktop density).
// Dialog: A opens it on the safe action, the steps stay inside, B closes it and the focus goes back.
const opener = `${byText('button', 'Elimina lo slot 3')}`
await js(`${opener}.focus()`)
await pad('confirm')
check('ds dialog: opens on the safe action', await active(), 'Annulla')
await pad('right')
check('ds dialog: steps stay inside', await active(), 'Elimina lo slot')
await pad('back')
// The quick menu's panels drawn at rest in the Kit are dialogs too: only an open one counts.
check('ds dialog: B closes, the focus goes back', await js(`!document.querySelector('[role=alertdialog],[role=dialog][aria-modal]:not([data-slot=ed-qm])') && document.activeElement === ${opener}`), true)
await press('Enter')
await press('Escape')
check('ds dialog: Escape closes, the focus goes back', await js(`!document.querySelector('[aria-modal]:not([data-slot=ed-qm])') && document.activeElement === ${opener}`), true)

// Menu: A on the «…» opens it on its first item, a step moves, B closes it back to the «…».
// In the Menu's section: the game's details head has its own «Altre azioni».
const dots = '#menu button[aria-label="Altre azioni"][aria-expanded="false"]'
await focus(dots)
await pad('confirm')
check('ds menu: opens on its first item', await active(), 'Scegli la copertina…')
check('ds menu: the «…» stays lit', await js('!!document.querySelector(\'button[aria-label="Altre azioni"][aria-haspopup="menu"][aria-expanded="true"]:not([data-nav-focus])\')'), true)
await pad('down')
check('ds menu: a step moves one item', await active(), 'Aggiungi ai preferiti')
await pad('back')
check('ds menu: B closes, the focus goes back', await js('!document.querySelector("[data-slot=ed-menu][data-state=open]") && document.activeElement.getAttribute("aria-label") === "Altre azioni"'), true)

// Popover: A opens it on the chosen value, B closes it back to its button.
const sortBtn = byText('button', 'Ordina')
await js(`${sortBtn}.focus()`)
await pad('confirm')
check('ds popover: opens on the chosen value', await js('document.activeElement.checked === true && !!document.activeElement.closest("[data-slot=ed-popover]")'), true)
await pad('back')
check('ds popover: B closes, the focus goes back', await js(`!document.querySelector('[data-slot=ed-popover][data-state=open]') && document.activeElement === ${sortBtn}`), true)

// Snackbar: two outcomes, one at a time.
await js(`${byText('button', 'Mostra due esiti')}.click()`)
await sleep(400)
check('ds snackbar: one at a time', await js('[...document.querySelectorAll("[data-slot=ed-snackbar-host] [data-slot=ed-snackbar]")].map(e => e.firstElementChild.textContent.trim())'), ['Slot 1 eliminato'])

// Ridisegno 08: BindingRow and TesterCard with the controller (the Kit's desktop samples).
const bindField = title =>
  `[...document.querySelectorAll('[data-slot="ed-bind"]')].find(r => r.querySelector('[data-slot="ed-setting__title"]').textContent === ${JSON.stringify(title)}).querySelector('[data-slot="ed-capture"]')`
await js(`${bindField('Start')}.focus()`)
await pad('confirm')
check('ds bind: A on the key starts listening', await js(`${bindField('Start')}.dataset.state`), 'listening')
await press('Escape')
check('ds bind: Esc stops it', await js(`${bindField('Start')}.dataset.state !== 'listening'`), true)
await focusText('button', 'Sposta qui')
await pad('confirm')
check('ds bind: a choice closes the Banner', await js('!document.querySelector(\'[data-slot="ed-bind-resolve"]\')'), true)
check('ds bind: the focus goes back to its row\'s field', await js(`document.activeElement?.dataset.slot === 'ed-capture' && document.activeElement.closest('[data-slot="ed-bind"]').querySelector('[data-slot="ed-setting__title"]').textContent`), 'Select')
await pad('confirm')
check('ds bind: a press opens it again, the focus on «Sposta qui»', await active(), 'Sposta qui')
await js(`${bindField('Chiudi il coperchio')}.focus()`)
await pad('down')
check('ds bind: the controller skips a «Prossimamente» row', await js(`document.activeElement !== ${bindField('Riavvolgi')}`), true)
const tester = '[data-slot="ed-tester"]'
await focus(tester)
await pad('right')
check('ds tester: the card is a stop of its own for the controller', await js(`document.activeElement !== document.querySelector('${tester}') && document.activeElement.dataset.slot`), 'ed-tester')
// A sample drawn with its Banner open does not take the focus at the page's load.
await send('Page.navigate', { url: `${baseUrl}?ds&load#kit` })
await loaded()
check('ds bind: the page does not jump to «Sposta qui» at load', await active() !== 'Sposta qui', true)
// In TV the focused row fills with `surface-bright` as well as the ring (bundle.css 1769). A
// background tab fires no focus events and matches no `:focus`: focus emulation, as a window in
// front; the row is reached with a controller step.
await send('Page.navigate', { url: `${baseUrl}?ds&density=tv&nav#kit` })
await loaded()
await focusEmulation()
await js(`${bindField('B')}.focus()`)
await pad('up')
check('ds bind tv: the controller lands on the row A', await js(`document.activeElement === ${bindField('A')}`), true)
const rowBg = title => js(`getComputedStyle(${bindField(title)}.closest('[data-slot="ed-setting"]')).backgroundColor`)
const bright = await js(`(() => { const d = document.createElement('div'); d.style.background = 'var(--surface-bright)'; document.querySelector('main').append(d); const c = getComputedStyle(d).backgroundColor; d.remove(); return c })()`)
check('ds bind tv: the focused row is surface-bright', await rowBg('A'), bright)
check('ds bind tv: another row is not', (await rowBg('B')) !== bright, true)

// Ridisegno 06b: the SideNav scrolls only its own column, so the Kit page does not scroll at load.
await send('Page.navigate', { url: `${baseUrl}#kit` })
await loaded()
check('sidenav: the Kit page does not scroll at load', await js('document.querySelector("main").scrollTop'), 0)

// Ridisegno 07: SettingRow and ScopeBar (the Kit's samples), what happy-dom cannot run: a press on a
// row that is its Switch's label, Reka's arrows on the accent circles, the TV row's ◀ ▶ and X.
const settingRow = title =>
  `[...document.querySelectorAll('[data-slot="ed-setting"]')].find(r => r.querySelector('[data-slot="ed-setting__title"]')?.textContent === ${JSON.stringify(title)})`
await send('Page.navigate', { url: `${baseUrl}?ds&setting#kit` })
await loaded()
const groupSwitch = `${settingRow('Raggruppa le versioni dello stesso gioco')}.querySelector('input')`
await js(`${settingRow('Raggruppa le versioni dello stesso gioco')}.querySelector('[data-slot="ed-setting__desc"]').click()`)
check('ds setting: a press on the row changes its Switch', await js(`${groupSwitch}.checked`), false)
await js(`${settingRow('Pressione ripetuta (turbo)')}.click()`)
check('ds setting: a press on a «Prossimamente» row changes nothing', await js(`${settingRow('Pressione ripetuta (turbo)')}.querySelector('input').checked`), false)
const accent = '[data-slot="ed-swatch"][aria-checked="true"]'
await focus(accent)
await press('ArrowRight')
check('ds swatches: ArrowRight chooses the next circle', await attr(accent, 'aria-label'), 'Blu')
check('ds swatches: the name follows', await js(`document.activeElement.closest('[data-slot="ed-swatches"]').querySelector('[data-slot="ed-swatches__name"]').textContent`), 'Blu')
const reset = `[...document.querySelectorAll('[data-slot="ed-setting__origin"] button')].find(b => b.textContent.trim() === 'Ripristina' && b.closest('[data-slot="ed-setting"]').querySelector('[data-slot="ed-seg"]'))`
await js(`${reset}.focus()`)
await pad('confirm')
check('ds setting: after «Ripristina» the focus is on the row\'s chosen option', await js('document.activeElement.getAttribute("aria-checked")'), 'true')
const level = '[data-slot="ed-scope__opt"] input'
await focus(level)
await pad('right')
// The console's level: the step lands on it (its radio, or its Select, where A opens the consoles).
check('ds scope: a step moves to the next level', await js(`document.activeElement.closest('[data-slot="ed-scope__opt"]') === document.querySelectorAll('[data-slot="ed-scope__opt"]')[1]`), true)
check('ds scope: moving does not choose', await js(`document.querySelectorAll('${level}')[0].checked`), true)
// The second bar (three levels, the game's chosen): A on «Tutti i giochi» chooses it.
await js(`document.querySelectorAll('${level}')[2].focus()`)
await pad('confirm')
check('ds scope: A chooses', await js(`document.querySelectorAll('${level}')[2].checked`), true)
await send('Page.navigate', { url: `${baseUrl}?ds&density=tv&nav&setting#kit` })
await loaded()
await focusEmulation()
const sizeRow = settingRow('Dimensione dell’immagine')
await js(`${sizeRow}.querySelector('[aria-checked="true"]').focus()`)
await pad('right')
check('ds setting tv: ▶ chooses the next option', await js(`${sizeRow}.querySelector('[aria-checked="true"]').textContent.trim()`), 'Riempi')
check('ds setting tv: the row is surface-bright', await js(`getComputedStyle(${sizeRow}).backgroundColor`), bright)
await pad('more')
check('ds setting tv: X resets the row', await js(`!${sizeRow}.querySelector('[data-slot="ed-setting__mark"]')`), true)

// Ridisegno 10: in TV ◀ ▶ step a quick setting's value in place, one per press.
const qset = `document.querySelector('#quicksettings [data-slot="ed-qset__item"]')`
await js(`${qset}.querySelectorAll('button')[1].focus()`)
await pad('right')
check('ds qset tv: ▶ steps the value', await js(`${qset}.querySelector('[data-slot="ed-stepper__value"]').textContent.trim()`), 'Riempi lo schermo')
await pad('left')
check('ds qset tv: ◀ steps it back', await js(`${qset}.querySelector('[data-slot="ed-stepper__value"]').textContent.trim()`), 'Pixel interi')
check('ds qset tv: the focus stays in the tile', await js(`${qset}.contains(document.activeElement)`), true)

// Ridisegno 10, desktop: A on a tool flips it; a step in the slots' row moves, A chooses.
await send('Page.navigate', { url: `${baseUrl}?ds&nav#kit` })
await loaded()
await focusEmulation()
const mute = `[...document.querySelectorAll('#tooltiles [data-slot="ed-tool"]')].find(t => t.textContent.trim() === 'Muto')`
await js(`${mute}.focus()`)
await pad('confirm')
check('ds tools: A flips a tool', await js(`${mute}.getAttribute('aria-pressed')`), 'false')
const strip = `document.querySelector('#quickmenu [data-slots="strip"]')`
await js(`${strip}.querySelector('[aria-checked="true"]').focus()`)
await pad('right')
check('ds qm slots: a step moves to the next slot', await js('document.activeElement.querySelector(\'[data-slot="ed-slot__name"]\')?.textContent.trim()'), 'Slot 3')
await pad('confirm')
check('ds qm slots: A chooses it', await js(`${strip}.querySelector('[aria-checked="true"] [data-slot="ed-slot__name"]').textContent.trim()`), 'Slot 3')

// Ridisegno 09: the games' components (the Kit's samples), what happy-dom cannot draw: the actions
// over a tile with the focus in it, the ring on the cover, TV's growth, X and A on a tile, A on a
// continue card in TV, the row's link then its «Gioca».
const lastIn = section => js(`[...document.querySelectorAll('#${section} span')].find(s => s.textContent.startsWith('Ultima azione'))?.textContent`)
const tileOpen = '#covertile [data-slot="ed-tile__open"]'
const tileCover = `document.querySelector('${tileOpen}').closest('[data-slot="ed-tile"]').querySelector('[data-slot="ed-cover"]')`
await send('Page.navigate', { url: `${baseUrl}?nav#kit` })
await loaded()
await focusEmulation()
await focus(tileOpen)
await sleep(800) // past the transitions, also on a loaded machine
check('ds tile: the focus in the tile shows its actions', await js(`getComputedStyle(document.querySelector('#covertile [data-slot="ed-tile__actions"]')).opacity`), '1')
check('ds tile: the ring is on the cover', await js(`getComputedStyle(${tileCover}).outlineStyle`), 'solid')
await pad('confirm')
check('ds tile: A opens the details', await lastIn('covertile'), 'Ultima azione: Apri: Pocket Quest Advance')
await js(`document.querySelector('#covertile [data-slot="ed-tile__actions"] button').click()`)
check('ds tile: «Riprendi» resumes', await lastIn('covertile'), 'Ultima azione: Riprendi: Pocket Quest Advance')
await focus('#gamerow [data-slot="ed-gamerow__open"]')
await pad('right')
// The first row is the game played last (`resume`): its «Gioca» says «Riprendi».
check('ds gamerow: → goes from the row to its «Gioca»', await js('document.activeElement.getAttribute("aria-label")'), 'Riprendi: Pocket Quest Advance')
await send('Page.navigate', { url: `${baseUrl}?density=tv&nav#kit` })
await loaded()
await focusEmulation()
await focus(tileOpen)
await sleep(800) // past the transitions, also on a loaded machine
check('ds tile tv: the focused cover grows', await js(`getComputedStyle(${tileCover}).scale`), '1.05')
await pad('more')
check('ds tile tv: X resumes without the details', await lastIn('covertile'), 'Ultima azione: Riprendi: Pocket Quest Advance')
await focus('#continuecard [data-slot="ed-continue__open"]')
await pad('confirm')
check('ds continue tv: A on the card resumes', await lastIn('continuecard'), 'Ultima azione: Riprendi: Pocket Quest Advance')

// Ridisegno 12: the components kit-nav did not reach yet. TV first: L / R on the sections' tabs,
// one per press and never around; the keys' bar never takes the focus.
const navItems = sel => `[...document.querySelectorAll('${sel} [data-slot="ed-nav__item"]')]`
const currentIn = sel => js(`${navItems(sel)}.find(i => i.getAttribute('aria-current') === 'page')?.textContent.trim()`)
await js(`${navItems('#navigation')}[0].focus()`)
await sleep(150)
await pad('prev')
check('ds navigation tv: L on the first section does nothing', await currentIn('#navigation'), 'Libreria')
await pad('next')
check('ds navigation tv: R picks the next section', await currentIn('#navigation'), 'Salvataggi')
await pad('next')
await pad('next')
await pad('next')
check('ds navigation tv: R stops at the last section', await currentIn('#navigation'), 'Impostazioni')
await js('window.__fromTab = document.activeElement')
await pad('down')
// It moved, past the bar, to the next sample's sections.
check('ds buttonbar tv: a step down never lands in the keys\' bar', await js('document.activeElement !== window.__fromTab && document.activeElement.matches(\'#navigation [data-slot="ed-nav__item"]\') && !document.activeElement.closest(\'[data-slot="ed-hints"]\')'), true)
check('ds buttonbar tv: no bar holds a focusable element', await js('document.querySelectorAll(\'[data-slot="ed-hints"] :is(button, [href], input, [tabindex])\').length'), 0)
// SideNav in TV: down crosses the groups, A picks.
const sideItems = '#sidenav [data-slot="ed-sidenav__item"]'
const sideCurrent = () => js(`[...document.querySelectorAll('${sideItems}')].find(i => i.getAttribute('aria-current') === 'true')?.textContent.trim()`)
await js(`[...document.querySelectorAll('${sideItems}')].find(i => i.textContent.trim() === 'Libreria').focus()`)
await pad('up')
check('ds sidenav tv: up crosses into the group above', await active(), 'Generale')
await pad('confirm')
check('ds sidenav tv: A picks it', await sideCurrent(), 'Generale')

// Desktop: SideNav, Navigation, the open search, the slots' panel, SaveConflict, DetailsHero,
// the Banners' close and «N altri avvisi», the Input's actions, the feature pages.
await send('Page.navigate', { url: `${baseUrl}?nav#kit` })
await loaded()
await focusEmulation()
await js(`document.querySelector('${sideItems}').focus()`)
await pad('down')
check('ds sidenav: down crosses into the next group', await active(), 'Video1')
await pad('down')
check('ds sidenav: moving does not pick', await sideCurrent(), 'Video1')
await pad('confirm')
check('ds sidenav: A picks the focused item', await sideCurrent(), 'Effetti schermo')
await js(`${navItems('#navigation')}[0].focus()`)
await sleep(150)
await pad('down')
check('ds navigation: down moves to the next section', await active(), 'Salvataggi')
check('ds navigation: moving does not pick', await currentIn('#navigation'), 'Libreria')
await pad('confirm')
check('ds navigation: A picks it', await currentIn('#navigation'), 'Salvataggi')

const paletteOpener = byText('#commandpalette button', 'Apri la ricerca')
await js(`${paletteOpener}.focus()`)
await pad('confirm')
await sleep(300)
check('ds palette: A opens it, the focus in the field', await js('document.activeElement.tagName === "INPUT" && !!document.activeElement.closest("[role=dialog] [data-slot=ed-palette]")'), true)
const activeOption = () => js('document.getElementById(document.activeElement.getAttribute("aria-activedescendant"))?.textContent.trim()')
const firstOption = await activeOption()
await pad('down')
check('ds palette: a step moves the active result', (await activeOption()) !== firstOption, true)
check('ds palette: the focus stays in the field', await js('document.activeElement.tagName'), 'INPUT')
await press('ArrowUp')
check('ds palette: ArrowUp moves it back', await activeOption(), firstOption)
await pad('back')
check('ds palette: B closes it, the focus goes back', await js(`!document.querySelector('[role=dialog] [data-slot=ed-palette]') && document.activeElement === ${paletteOpener}`), true)
await press('Enter')
await sleep(300)
await press('Escape')
check('ds palette: Esc closes it, the focus goes back', await js(`!document.querySelector('[role=dialog] [data-slot=ed-palette]') && document.activeElement === ${paletteOpener}`), true)

// The slots' panel (four columns): down moves one row without choosing, A chooses.
const panelSlots = '#slottile [data-slots="panel"]'
const panelChecked = () => js(`document.querySelector('${panelSlots} [aria-checked="true"] [data-slot="ed-slot__name"]').textContent.trim()`)
await js(`document.querySelector('${panelSlots} [aria-checked="true"]').focus()`)
await pad('down')
check('ds slots panel: down moves one row', await js('document.activeElement.querySelector(\'[data-slot="ed-slot__name"]\')?.textContent.trim()'), 'Slot 6')
check('ds slots panel: moving does not choose', await panelChecked(), 'Slot 2')
await pad('confirm')
check('ds slots panel: A chooses', await panelChecked(), 'Slot 6')

// SaveConflict: the two «Tieni questa» side by side, «Decidi dopo» below them.
const keepBtn = '#saveconflict button[aria-label^="Tieni questa"]'
await focus(keepBtn)
await pad('right')
check('ds conflict: right goes to the other side\'s «Tieni questa»', await js('document.activeElement.getAttribute("aria-label")'), 'Tieni questa: Telefono di Giulia')
await pad('down')
check('ds conflict: down reaches «Decidi dopo»', await active(), 'Decidi dopo')

// DetailsHero: «Riprendi», the favourites, «…» with its Menu, the way back.
const hero = 'document.querySelector(\'#detailshero [data-slot="ed-hero__actions"]\')'
await js(`${hero}.querySelector('[data-nav-initial]').focus()`)
await pad('confirm')
check('ds hero: A on «Riprendi» resumes', await lastIn('detailshero'), 'Ultima azione: Riprendi')
await pad('right')
check('ds hero: right reaches the favourites', await active(), 'Aggiungi ai preferiti')
await pad('confirm')
check('ds hero: A adds it to the favourites', await active(), 'Togli dai preferiti')
await pad('right')
await pad('confirm')
check('ds hero: «…» opens its Menu on the first item', await active(), 'Scegli la copertina…')
await pad('confirm')
check('ds hero: an item does its own', await lastIn('detailshero'), 'Ultima azione: Copertina')
check('ds hero: and closes the Menu', await js('!document.querySelector("[data-slot=ed-menu][data-state=open]")'), true)
await js(`${byText('#detailshero button', 'Libreria')}.focus()`)
await pad('confirm')
check('ds hero: the way back goes back', await lastIn('detailshero'), 'Ultima azione: Libreria')

// Banner: the «×» is reached from the actions and closes it; «N altri avvisi» shows them all.
await focusText('#banner button', 'Usa lo slot 3')
await pad('right')
check('ds banner: right reaches its «×»', await js('document.activeElement.getAttribute("aria-label")'), 'Chiudi')
await pad('confirm')
check('ds banner: A on «×» closes it', await js(`![...document.querySelectorAll('#banner [data-slot="ed-banner"]')].some(b => b.textContent.includes('Il salvataggio non si può leggere'))`), true)
const stack = 'document.querySelector(\'#banner [data-slot="ed-banners"]\')'
await js(`[...${stack}.querySelectorAll('button')].find(b => b.textContent.trim() === '1 altro avviso').focus()`)
await pad('confirm')
check('ds banners: «1 altro avviso» shows all three', await js(`${stack}.querySelectorAll('[data-slot="ed-banner"]').length`), 3)
// None of the banners it shows has a control and the button that had the focus is gone: the focus
// goes to the control a step down from the stack.
check('ds banners: the focus goes to the control below the stack', await js(`document.activeElement !== document.body && document.activeElement.getBoundingClientRect().top >= ${stack}.getBoundingClientRect().bottom - 2`), true)

// Input: «Cancella» empties the search and gives the focus back; the ‹ at the first value is skipped.
const settingsSearch = '#input input[aria-label="Cerca nelle impostazioni"]'
await js(`document.querySelector('${settingsSearch}').parentElement.querySelector('button[aria-label="Cancella"]').focus()`)
await pad('confirm')
check('ds input: «Cancella» empties it', await js(`document.querySelector('${settingsSearch}').value`), '')
check('ds input: the focus goes back to the field', await js(`document.activeElement === document.querySelector('${settingsSearch}')`), true)
await focus('#input button[aria-label="Valore successivo"]')
await pad('left')
check('ds input: ← from › reaches the field', await js('document.activeElement.getAttribute("aria-label")'), 'Dimensione dell’immagine')
await pad('left')
// Past the ‹ to the frame on the left: its first field, level with this one.
check('ds input: the controller skips the unavailable ‹', await js('document.activeElement.getAttribute("aria-label")'), 'Cerca nelle impostazioni')

// The feature pages: the library's tile opens, the settings' switch and the quick menu's slot answer A.
const libLast = () => js(`[...document.querySelectorAll('#feature-library span')].find(s => s.textContent.startsWith('Ultima azione'))?.textContent`)
// The first continue card: the cover tiles sit below the frame's fold (the frame clips, as a window).
await focus('#feature-library [data-slot="ed-continue__open"]')
await pad('confirm')
check('feature library: A on a continue card opens its game', await libLast(), 'Ultima azione: Apri: Pocket Quest Advance')
await js('window.__sw = document.querySelector(\'#feature-settings [data-slot="ed-switch"] input, #feature-settings input[role="switch"]\'); window.__sw.focus(); window.__was = window.__sw.checked')
await pad('confirm')
check('feature settings: A flips a switch', await js('window.__sw.checked !== window.__was'), true)
const fSlot = '#feature-quickmenu [role="radio"]'
await js(`[...document.querySelectorAll('${fSlot}')].find(r => r.getAttribute('aria-checked') !== 'true').focus()`)
await pad('confirm')
check('feature quick menu: A chooses a slot', await js('document.activeElement.getAttribute("aria-checked")'), 'true')

ws.close()
await fetch(`http://127.0.0.1:${cdpPort}/json/close/${target.id}`)
console.log(failures ? `${failures} failed` : 'all passed')
// Not process.exit(): exiting while the socket still closes trips a libuv assertion on Windows
// (exit code 127 in place of the result); the process ends by itself once the socket is closed.
process.exitCode = failures ? 1 : 0
