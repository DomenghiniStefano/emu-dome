// The quick menu's scenarios (Trello #62, stream F): a game opened at startup by the mock, the
// menu opened with Esc (keyboard hints) or `emu://menu` (controller hints), then each panel.
// Every state in Scuro / Nero / Chiaro at the smallest (1024 × 640) and a large (1920 × 1080)
// window; the phone's bottom sheet at 390 × 844 in portrait.

/** Waits (at most 8 s) for the game opened at startup to be past its opening scene (G01 dives into
 * the cover for over 3 s): the menu does not open before the game runs. */
const opened = `(async () => { const { flow } = await import('/src/components/game/gameFlow.ts'); for (let i = 0; i < 80 && flow.launching; i++) await new Promise(r => setTimeout(r, 100)); await new Promise(r => setTimeout(r, 300)); })()`;
const escape = `${opened}.then(() => { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true })) })`;
const controllerMenu = `${opened}.then(() => { window.__emit('emu://menu') })`;
/** Clicks the first button whose text matches `re` (a regular expression source: the labels in
 * English and Italian, since headless Chrome takes the system's language). */
const click = (re) =>
  `(() => { const b = [...document.querySelectorAll('button')].find(b => /${re}/.test(b.textContent.trim())); const now = Date.now; Date.now = () => now() + 1 + performance.now(); b.click(); Date.now = now; return !!b })()`;

/** Opens a page of the menu (Ridisegno 19: the first level's rows, the phone's «Altro» rows): its
 * row by its title, or else, on the phone's first level, «Altro» (so `phonePage` runs it twice).
 * The mock's frozen clock makes Vue drop a click on an element with a capture listener too (its
 * second invoker sees the event as older than itself, `_vts <= attached`): the clock moves for
 * the click only. */
const page = (re) =>
  `(() => { const all = [...document.querySelectorAll('button, a')]; const b = all.find(b => /${re}/.test(b.textContent.trim())) ?? all.find(b => /^(More|Altro)$/.test(b.textContent.trim())); const now = Date.now; Date.now = () => now() + 1 + performance.now(); b?.click(); Date.now = now; return !!b })()`;
/** The second press of `phonePage`: the row, now that «Altro» is open on the phone; where the first
 * press already opened the page (the desktop, TV), nothing, as long as the page's title says so. */
const pageReached = (re) =>
  `(() => { if ([...document.querySelectorAll('[data-slot=ed-qm] [data-slot=ed-dialog__title]')].some(h => /${re}/.test(h.textContent.trim()))) return true; const b = [...document.querySelectorAll('button, a')].find(b => /${re}/.test(b.textContent.trim())); b?.click(); return !!b })()`;
const phonePage = (re) => [page(re), pageReached(re)];

const STATES = {
  home: { mock: { slots: "full" }, steps: [escape] },
  "home-empty": { mock: {}, steps: [escape] },
  "home-auto": {
    mock: { slots: "some" },
    steps: [escape, click("^(Automatic|Automatico)")],
  },
  "home-mute": {
    mock: { slots: "full" },
    steps: [escape, click("^(Mute|Muto)$")],
  },
  "home-volume": { mock: { slots: "full", volumeRow: 35 }, steps: [escape] },
  // «Salva nello slot 1»: the verb and the slot in two spans, no space between them in the text.
  saved: {
    mock: { slots: "full" },
    steps: [escape, click("^(Save ?to slot|Salva ?nello slot)")],
  },
  "nds-controller": {
    mock: { slots: "full", game: "nds" },
    steps: [
      `window.__emit('emu://session',{ type: 'stateLoaded', slot: 2, resumed: false })`,
      controllerMenu,
    ],
  },
  slots: {
    mock: { slots: "full" },
    steps: [escape, page("^(All slots|Tutti gli slot)")],
  },
  // #381: «Torna indietro» over 42 s of rewind, and the Audio tab.
  rewind: { mock: { slots: "full", rewind: true }, steps: [escape] },
  audio: { mock: { volumeRow: 35 }, steps: [escape, ...phonePage("^Audio")] },
  speed: {
    mock: {},
    steps: [escape, click("^(Set speeds|Imposta le velocità)$")],
  },
  screens: {
    mock: {},
    steps: [escape, ...phonePage("^(Screens and picture|Schermi e immagine)")],
  },
  controls: {
    mock: {},
    steps: [escape, ...phonePage("^(Controls|Controlli)")],
  },
  shortcuts: {
    mock: {},
    steps: [
      escape,
      ...phonePage("^(Controls|Controlli)"),
      click("^(Controller shortcuts|Scorciatoie del controller)"),
    ],
  },
  restart: {
    mock: {},
    steps: [escape, click("^(Restart game|Riavvia il gioco)$")],
  },
  trial: { mock: { trial: true }, steps: [escape] },
  "trial-speed": {
    mock: { trial: true },
    steps: [escape, click("^(Set speeds|Imposta le velocità)$")],
  },
  "trial-screens": {
    mock: { trial: true },
    steps: [escape, ...phonePage("^(Screens and picture|Schermi e immagine)")],
  },
  // DS screens (#28): swap and the lid among the tools (a 3DS core has no lid), G09's layout
  // card and «Personalizza gli schermi», the C09 editor open and folded, G15 with the lid closed.
  "nds-tools": {
    mock: { slots: "full", game: "nds", swapped: true },
    steps: [escape],
  },
  "nds-lidless": {
    mock: { slots: "full", game: "nds", lidless: true },
    steps: [escape],
  },
  "nds-screens": {
    mock: { game: "nds" },
    steps: [escape, ...phonePage("^(Screens and picture|Schermi e immagine)")],
  },
  "nds-editor": {
    mock: { game: "nds" },
    steps: [
      escape,
      ...phonePage("^(Screens and picture|Schermi e immagine)"),
      click("(Customise the screens|Personalizza gli schermi)$"),
    ],
  },
  "nds-editor-folded": {
    mock: { game: "nds" },
    steps: [
      escape,
      ...phonePage("^(Screens and picture|Schermi e immagine)"),
      click("(Customise the screens|Personalizza gli schermi)$"),
      click("^(Collapse|Riduci)"),
    ],
  },
  "nds-lid": { mock: { game: "nds", lid: true }, steps: [] },
  // Screen effects (#43): on the Accelerated method with «TV CRT» picked «in prova»; on
  // Compatible (every other scenario) the effect card is locked with its reason.
  effects: {
    mock: { nativeVideo: true, trial: "crt" },
    steps: [escape, ...phonePage("^(Screens and picture|Schermi e immagine)")],
  },
};

// The phone (owner, 2026-11-22, proposal «A»): the first level, «Altro» and its pages.
const PHONE_STATES = {
  home: { mock: { slots: "full" }, steps: [escape] },
  slots: {
    mock: { slots: "full" },
    steps: [escape, ...phonePage("^(All slots|Tutti gli slot)")],
  },
  speed: { mock: { trial: true }, steps: [escape] },
  screens: {
    mock: { trial: true },
    steps: [escape, ...phonePage("^(Screens and picture|Schermi e immagine)")],
  },
  effects: {
    mock: { nativeVideo: true, trial: "crt" },
    steps: [escape, ...phonePage("^(Screens and picture|Schermi e immagine)")],
  },
  // The phone's «Riavvia il gioco» is the last row of «Altro» (frame r06-g07-altro-p).
  restart: {
    mock: {},
    steps: [escape, ...phonePage("^(Restart game|Riavvia il gioco)$")],
  },
};
// The same on the Galaxy S23 as its webview reports itself (360 × 780 upright, 780 × 360 on its
// side), a touch screen over a game picture, in Italian; GBA and DS: `qm-s23-*`.
const S23 = { p780: [360, 780], l780: [780, 360] };
const S23_STATES = {
  home: { mock: { slots: "some" }, steps: [escape] },
  "home-empty": { mock: {}, steps: [escape] },
  "home-rewind": { mock: { slots: "some", rewind: true }, steps: [escape] },
  "home-on": {
    mock: { slots: "some", rewind: true },
    // The strip's words (phoneMenu.ts): «Veloce», «Muto».
    steps: [escape, click("^(Fast|Veloce)$"), click("^(Mute|Muto)$")],
  },
  // The «Salva» tile with the quick slot under it.
  saved: {
    mock: { slots: "some" },
    steps: [escape, click("^(Save|Salva) ?Slot")],
  },
  loaded: {
    mock: { slots: "some" },
    steps: [
      `window.__emit('emu://session',{ type: 'stateLoaded', slot: 1, resumed: false })`,
      escape,
    ],
  },
  "home-volume": { mock: { slots: "some", volumeRow: 35 }, steps: [escape] },
  saves: {
    mock: { slots: "some" },
    steps: [escape, ...phonePage("^(All slots|Tutti gli slot)")],
  },
  "saves-auto": {
    mock: { slots: "some" },
    steps: [
      escape,
      ...phonePage("^(All slots|Tutti gli slot)"),
      click("(Automatic|Automatico)"),
    ],
  },
  speed: { mock: { slots: "some" }, steps: [escape] },
  restart: {
    mock: {},
    steps: [escape, ...phonePage("^(Restart game|Riavvia il gioco)$")],
  },
  // «Cheat» (#287) from «Altro» with two cheats, one on: the rows' Switch and «Rimuovi».
  cheats: {
    mock: { slots: "some", cheats: true },
    steps: [escape, ...phonePage("^(Cheats|Cheat)$")],
  },
};

const THEMES = ["dark", "black", "light"];
const SIZES = { small: [1024, 640], large: [1920, 1080] };

export const quickMenuScenarios = {};
for (const theme of THEMES) {
  for (const [state, s] of Object.entries(STATES)) {
    for (const [size, [width, height]] of Object.entries(SIZES)) {
      quickMenuScenarios[`qm-${state}-${theme}-${size}`] = {
        mock: { game: "gba", ...s.mock, theme },
        steps: s.steps,
        width,
        height,
      };
    }
  }
  for (const [state, s] of Object.entries(PHONE_STATES)) {
    quickMenuScenarios[`qm-phone-${state}-${theme}`] = {
      mock: { game: "gba", phone: true, ...s.mock, theme },
      steps: s.steps,
      width: 390,
      height: 844,
    };
  }
}
for (const game of ["gba", "nds"])
  for (const [state, s] of Object.entries(S23_STATES))
    for (const [size, [width, height]] of Object.entries(S23))
      quickMenuScenarios[`qm-s23-${game}-${state}-${size}`] = {
        mock: {
          game,
          phone: true,
          frame: true,
          lang: "it",
          ...s.mock,
          theme: "dark",
        },
        steps: s.steps,
        touch: true,
        width,
        height,
      };
// G09 on the phone (#140, #167): the cards' values readable at 360 and 412 px, upright and on
// its side, and `video.scale` held by a touch placement (`phoneHeld`).
const G09_SIZES = { ...S23, p915: [412, 915], l915: [915, 412] };
const openG09 = [
  escape,
  ...phonePage("^(Screens and picture|Schermi e immagine)"),
];
for (const game of ["gba", "nds"])
  for (const [name, extra] of [
    ["", {}],
    ["-held", { phoneHeld: true }],
  ])
    for (const [size, [width, height]] of Object.entries(G09_SIZES))
      quickMenuScenarios[`qm-g09-${game}${name}-${size}`] = {
        mock: {
          game,
          phone: true,
          frame: true,
          lang: "it",
          theme: "dark",
          ...extra,
        },
        steps: openG09,
        touch: true,
        width,
        height,
      };
// Ridisegno 25f: TV's side panel («Schermi e immagine»), opened with the controller and walked
// to its end (`-end`): its last control clear of the panel's foot and of the keys' bar. PROBE
// `window.__sideFoot()` gives the last control's bottom, the panel's bottom and the bar's top.
const sideFoot = `(window.__sideFoot = () => { const p = document.querySelector('[data-slot=ed-qm]'); const all = [...p.querySelectorAll('button, input, [tabindex="0"]')].filter(e => e.getClientRects().length); const last = all.at(-1); const bar = document.querySelector('[data-slot="ed-hints"]'); const r = (e) => e ? Math.round(e.getBoundingClientRect().top) + '-' + Math.round(e.getBoundingClientRect().bottom) : '-'; return 'focus ' + r(document.activeElement) + ' last ' + r(last) + ' panel ' + r(p) + ' bar ' + r(bar) + ' scroll ' + p.scrollTop + '/' + (p.scrollHeight - p.clientHeight) }, true)`;
for (const game of ["gba", "nds"])
  for (const [name, downs] of [
    ["", 0],
    ["-end", 16],
  ])
    quickMenuScenarios[`qm-g09-${game}${name}-tv`] = {
      mock: { game, lang: "it", theme: "dark", ui: "tv", pads: true },
      steps: [
        controllerMenu,
        page("^(Screens and picture|Schermi e immagine)"),
        sideFoot,
        ...Array(downs)
          .fill([
            `(window.__emit('emu://nav', { action: 'down' }), true)`,
            `((window.__trail ??= []).push((document.activeElement.getAttribute('aria-label') ?? document.activeElement.textContent).trim().slice(0, 24) + '@' + Math.round(document.activeElement.getBoundingClientRect().top)), true)`,
          ])
          .flat(),
      ],
      focus: true,
      stepMs: 250,
      width: 1920,
      height: 1080,
    };
// Ridisegno 25f, review: the foot's ground in the three themes, scrolled to the end
// (`qm-g09-nds-end-tv-<theme>`).
for (const theme of ["dark", "black", "light"])
  quickMenuScenarios[`qm-g09-nds-end-tv-${theme}`] = {
    ...quickMenuScenarios["qm-g09-nds-end-tv"],
    mock: { ...quickMenuScenarios["qm-g09-nds-end-tv"].mock, theme },
  };
// Ridisegno 25f, review: the sticky foot's ↓ in the desktop's forms, the centre one (home) and
// the bottom one («Schermi e immagine»), in a short window: `qm-foot-desk-<form>`. The trail
// (`window.__trail`) has each step's focus with `!` when its line ends under the foot.
const footTrail = `(() => { const e = document.activeElement; const foot = document.querySelector('[data-slot="ed-qm__foot"]'); const line = e.closest('[data-nav-row]') ?? e; const under = foot && !foot.contains(e) && line.getBoundingClientRect().bottom > foot.getBoundingClientRect().top + 1; (window.__trail ??= []).push((e.getAttribute('aria-label') ?? e.textContent).trim().slice(0, 18) + (foot?.contains(e) ? '[foot]' : '') + (under ? '!' : '')); return true })()`;
for (const [form, steps] of [
  ["centre", []],
  ["bottom", [page("^(Screens and picture|Schermi e immagine)")]],
])
  quickMenuScenarios[`qm-foot-desk-${form}`] = {
    mock: { game: "nds", lang: "it", theme: "dark", ui: "desktop", pads: true },
    steps: [
      controllerMenu,
      ...steps,
      ...Array(18)
        .fill([
          `(window.__emit('emu://nav', { action: 'down' }), true)`,
          footTrail,
        ])
        .flat(),
    ],
    focus: true,
    stepMs: 250,
    width: 1280,
    height: 600,
  };
quickMenuScenarios["qm-s23-gba-home-en-p780"] = {
  mock: {
    game: "gba",
    phone: true,
    frame: true,
    lang: "en",
    slots: "some",
    rewind: true,
  },
  steps: [escape],
  touch: true,
  width: 360,
  height: 780,
};
// «Chiudere senza salvare?» (`unsaved`: the game ran since the last quick save): the phone strip's
// «Chiudi» on the S23 upright and on its side, the desktop footer's «Chiudi il gioco» at
// 1280 × 800, and TV; `-lost` with `saves.autoexit` off. In Italian, dark.
const closeStrip = click("^(Close|Chiudi)$");
const closeFooter = click("(Close game|Chiudi il gioco)$");
for (const [name, extra] of [
  ["", {}],
  ["-lost", { noAutoExit: true }],
]) {
  for (const [size, [width, height]] of Object.entries(S23))
    quickMenuScenarios[`qm-unsaved${name}-${size}`] = {
      mock: {
        game: "gba",
        phone: true,
        frame: true,
        lang: "it",
        unsaved: true,
        ...extra,
        theme: "dark",
      },
      steps: [escape, closeStrip],
      touch: true,
      width,
      height,
    };
  quickMenuScenarios[`qm-unsaved${name}-desk`] = {
    mock: { game: "gba", lang: "it", unsaved: true, ...extra, theme: "dark" },
    steps: [escape, closeFooter],
    width: 1280,
    height: 800,
  };
}
quickMenuScenarios["qm-unsaved-tv"] = {
  mock: {
    game: "gba",
    lang: "it",
    unsaved: true,
    noAutoExit: true,
    ui: "tv",
    pads: true,
    theme: "dark",
  },
  steps: [controllerMenu, closeFooter],
  width: 1920,
  height: 1080,
};
// The controller's way through it: the focus starts on «Salva e chiudi», B (`emu://nav` back)
// answers «Annulla» and the quick menu is still there. A step answering false prints `step failed`.
quickMenuScenarios["qm-unsaved-nav-desk"] = {
  // `saves.autoexit` off: only then does closing ask (asksBeforeClose, #197).
  mock: {
    game: "gba",
    lang: "it",
    unsaved: true,
    noAutoExit: true,
    theme: "dark",
  },
  steps: [
    controllerMenu,
    closeFooter,
    `/Salva e chiudi/.test(document.activeElement?.textContent ?? '')`,
    `window.__emit('emu://nav', { action: 'back' })`,
    `!/Chiudere senza salvare/.test(document.body.textContent) && /Chiudi il gioco/.test(document.body.textContent)`,
  ],
  focus: true,
  width: 1280,
  height: 800,
};
// «Riprendere da dove eri?» with the game open (#442): the question holds the game, so Esc opens no
// quick menu under it (`setMenu` refuses it while `flow.resumeAsk`); the question stays with the
// focus on «Riprendi». The Esc is cancelable here, as a real key press: the Dialog cancels it to
// stay open (a non-cancelable one, `escape` above, closes it, answering «Ricomincia»).
const flowSet = (state) =>
  `import('/src/components/game/gameFlow.ts').then(m => { Object.assign(m.flow, ${state}); return true })`;
const focusOn = (re) =>
  `/${re}/.test(document.activeElement?.textContent?.trim() ?? '')`;
const realEscape = `(window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true, cancelable: true })), true)`;
quickMenuScenarios["qm-resume-esc-desk"] = {
  mock: { game: "gba", lang: "it", theme: "dark" },
  steps: [
    flowSet(`{ resumeAsk: true }`),
    focusOn("^Riprendi$"),
    realEscape,
    `new Promise(r => setTimeout(() => r(!document.querySelector('[data-slot=ed-qm]') && !!document.activeElement?.closest('[role=dialog]')), 300))`,
    focusOn("^Riprendi$"),
  ],
  focus: true,
  width: 1280,
  height: 800,
};
// The same with the controller: Home (`emu://menu`) opens no menu either.
quickMenuScenarios["qm-resume-pad-desk"] = {
  ...quickMenuScenarios["qm-resume-esc-desk"],
  mock: { game: "gba", lang: "it", theme: "dark", pads: true },
  steps: [
    flowSet(`{ resumeAsk: true }`),
    focusOn("^Riprendi$"),
    controllerMenu,
    `new Promise(r => setTimeout(() => r(!document.querySelector('[data-slot=ed-qm]') && !!document.activeElement?.closest('[role=dialog]')), 300))`,
    focusOn("^Riprendi$"),
  ],
};
// E12 (#442): the game not at full speed, the quick menu's Banner and its action, which opens the
// same preset confirmation as the HUD's Snackbar with the focus on «Applica»; B closes it and the
// focus is back on the Banner's action. Desktop, the S23 upright and on its side, TV.
const slow = flowSet(`{ slow: { fps: 41, target: 60 } }`);
// Named after the preset (on the phone in its accessible name: the words say «Alleggerisci»).
const slowAction = `[...document.querySelectorAll('[data-slot=ed-banner] button')].find(b => /Prestazioni massime/.test(b.getAttribute('aria-label') ?? b.textContent))`;
for (const [name, extra, size, open] of [
  ["desk", {}, [1280, 800], escape],
  ["p780", { phone: true, frame: true }, S23.p780, escape],
  ["l780", { phone: true, frame: true }, S23.l780, escape],
  ["tv", { ui: "tv", pads: true }, [1920, 1080], controllerMenu],
]) {
  quickMenuScenarios[`qm-slow-${name}`] = {
    mock: { game: "gba", lang: "it", theme: "dark", slots: "some", ...extra },
    steps: [slow, open, `!!${slowAction}`],
    touch: !!extra.phone,
    focus: true,
    width: size[0],
    height: size[1],
  };
  quickMenuScenarios[`qm-slow-${name}-confirm`] = {
    ...quickMenuScenarios[`qm-slow-${name}`],
    steps: [
      slow,
      open,
      // Focused first, as the controller's A presses the focused control.
      `(() => { const b = ${slowAction}; b.focus(); const now = Date.now; Date.now = () => now() + 1 + performance.now(); b.click(); Date.now = now; return !!b })()`,
      focusOn("^Applica$"),
    ],
  };
  quickMenuScenarios[`qm-slow-${name}-back`] = {
    ...quickMenuScenarios[`qm-slow-${name}-confirm`],
    steps: [
      ...quickMenuScenarios[`qm-slow-${name}-confirm`].steps,
      `window.__emit('emu://nav', { action: 'back' })`,
      `!document.querySelector('[data-slot=ed-dialog]') && !!document.querySelector('[data-slot=ed-qm]')`,
      `document.activeElement === ${slowAction}`,
    ],
  };
  // «Applica»: the confirmation closes with the focus back on the action, then E12 ends and the
  // Banner goes; the focus moves to a control of the menu, never <body> (item 53).
  quickMenuScenarios[`qm-slow-${name}-applied`] = {
    ...quickMenuScenarios[`qm-slow-${name}-confirm`],
    steps: [
      ...quickMenuScenarios[`qm-slow-${name}-confirm`].steps,
      `(() => { const a = document.activeElement; const now = Date.now; Date.now = () => now() + 1 + performance.now(); a.click(); Date.now = now; return /^Applica$/.test(a.textContent.trim()) })()`,
      flowSet(`{ slow: null }`),
      `new Promise(r => setTimeout(() => r(!document.querySelector('[data-slot=ed-banner] [aria-label*=Prestazioni], [data-slot=ed-banner] button') && !!document.activeElement?.closest('[data-slot=ed-qm]')), 300))`,
    ],
  };
}
// Nothing unsaved: «Chiudi» closes straight away (G14 «Chiusura»), no question.
quickMenuScenarios["qm-unsaved-none-desk"] = {
  mock: { game: "gba", lang: "it", theme: "dark" },
  steps: [escape, closeFooter],
  width: 1280,
  height: 800,
};
// The desktop quick menu at 1280 × 800, which the phone's changes leave as it was.
for (const state of ["home", "slots", "controls"])
  quickMenuScenarios[`qm-desk-${state}`] = {
    mock: { game: "gba", ...STATES[state].mock, theme: "dark" },
    steps: STATES[state].steps,
    width: 1280,
    height: 800,
  };
// The same at 640 × 480, the smallest window (#232: the body scrolls above the footer), and
// scrolled to its end: the last row sits fully above the footer.
for (const state of ["home", "slots", "controls"])
  quickMenuScenarios[`qm-desk-${state}-s640`] = {
    mock: { game: "gba", ...STATES[state].mock, theme: "dark" },
    steps: STATES[state].steps,
    width: 640,
    height: 480,
  };
quickMenuScenarios["qm-desk-home-s640-end"] = {
  ...quickMenuScenarios["qm-desk-home-s640"],
  steps: [
    ...STATES.home.steps,
    // The panel itself scrolls (Kit «QuickMenu»: the foot stays, the panel scrolls above it).
    `(() => { const b = document.querySelector('[data-slot=ed-qm]'); b.scrollTop = b.scrollHeight; return b.scrollHeight > b.clientHeight })()`,
  ],
};

// The search everywhere from the quick menu (#32), in Italian as the mockup: Ctrl + K over the
// menu (keyboard) or Y (`emu://nav` `search`, controller); before typing (the games played last,
// the one being played disabled), the game's shortcuts that run here and those that cannot, the
// settings G09 shows «in prova» beside those it does not, a two-screen game's screen shortcuts,
// and a setting chosen (G09 opens). Dark at both sizes, light at the small one, and TV.
const ctrlK = `window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyK', key: 'k', ctrlKey: true, bubbles: true }))`;
const padSearch = `window.__emit('emu://nav', { action: 'search' })`;
const typeQuery = (q) =>
  `(() => { const i = document.querySelector('[role=dialog] input'); if (!i) return false; i.value = ${JSON.stringify(q)}; i.dispatchEvent(new Event('input', { bubbles: true })) })()`;
// Taken by the field (cancelled), so `dispatchEvent` answers false: the step answers true.
const enterInQuery = `(document.querySelector('[role=dialog] input').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true, cancelable: true })), true)`;
const SEARCH_STATES = {
  hint: { mock: {}, steps: [escape] },
  "hint-controller": { mock: {}, steps: [controllerMenu] },
  open: { mock: {}, steps: [escape, ctrlK] },
  slot: { mock: {}, steps: [escape, ctrlK, typeQuery("slot")] },
  video: { mock: {}, steps: [escape, ctrlK, typeQuery("video")] },
  "nds-screens": {
    mock: { game: "nds" },
    steps: [controllerMenu, padSearch, typeQuery("schermi")],
  },
  chosen: {
    mock: {},
    steps: [escape, ctrlK, typeQuery("dimensione"), enterInQuery],
  },
};
for (const [state, s] of Object.entries(SEARCH_STATES)) {
  for (const [variant, theme, [width, height]] of [
    ["dark-small", "dark", SIZES.small],
    ["dark-large", "dark", SIZES.large],
    ["light-small", "light", SIZES.small],
  ])
    quickMenuScenarios[`qm-search-${state}-${variant}`] = {
      mock: {
        game: "gba",
        slots: "full",
        search: true,
        lang: "it",
        ...s.mock,
        theme,
      },
      steps: s.steps,
      width,
      height,
    };
  quickMenuScenarios[`qm-search-${state}-tv`] = {
    mock: {
      game: "gba",
      slots: "full",
      search: true,
      lang: "it",
      ui: "tv",
      pads: true,
      ...s.mock,
      theme: "dark",
    },
    steps: s.steps,
    width: 1920,
    height: 1080,
  };
}
// #475: the rows the quick menu gained (`qmRows` in the mock), on «Schermi e immagine», «Velocità»
// and «Controlli», for a GBA and a DS game, at 1280 × 800, 1920 × 1080, the S23 upright and on its
// side, and TV: `qm475-<page>-<game>-<size>`. Opened with the controller, then walked with the
// d-pad; every focus the walk passes through is logged (`focusin`), and `-step` presses ▶ / A on
// the way to see a value change. PROBE `JSON.stringify(window.__walk)`.
const focusLog = `(document.addEventListener('focusin', e => (window.__walk ??= []).push('in:' + ((e.target.getAttribute('aria-label') || e.target.textContent || e.target.tagName).trim().replace(/\\s+/g, ' ').slice(0, 40)))), true)`;
const navStep = (a) =>
  `(async () => { window.__emit('emu://nav', { action: '${a}' }); await new Promise(r => setTimeout(r, 120)); (window.__walk ??= []).push('${a}'); return true })()`;
const QM475_PAGES = {
  screens: "^(Screens and picture|Schermi e immagine)",
  speed: "^(Set speeds|Imposta le velocità|Velocità)",
  controls: "^(Controls|Controlli)",
  slots: "^(All slots|Tutti gli slot|Salvataggi)",
};
const QM475_SIZES = {
  d1280: { width: 1280, height: 800, mock: { ui: "desktop", pads: true } },
  d1920: { width: 1920, height: 1080, mock: { ui: "desktop", pads: true } },
  p780: {
    width: 360,
    height: 780,
    touch: true,
    mock: { phone: true, frame: true, pads: true },
  },
  l780: {
    width: 780,
    height: 360,
    touch: true,
    mock: { phone: true, frame: true, pads: true },
  },
  tv: { width: 1920, height: 1080, mock: { ui: "tv", pads: true } },
};
for (const [pageName, re] of Object.entries(QM475_PAGES))
  for (const game of ["gba", "nds", "gb"])
    for (const [size, s] of Object.entries(QM475_SIZES))
      for (const [walk, actions] of [
        ["", []],
        ["-walk", Array(24).fill("down")],
        [
          "-step",
          ["down", "down", "down", "right", "confirm", "right", "confirm"],
        ],
        // From the foot back up through every row (a page that starts on its foot).
        ["-up", Array(14).fill("up")],
      ])
        // The steps at one desktop size, the phone upright and TV; the GB game for its palette only.
        if (
          (walk !== "-up" || (game === "gba" && size === "d1280")) &&
          (walk !== "-step" || (size !== "d1920" && size !== "l780")) &&
          (game !== "gb" || pageName === "screens")
        )
          quickMenuScenarios[`qm475-${pageName}-${game}-${size}${walk}`] = {
            mock: {
              game,
              lang: "it",
              theme: "dark",
              qmRows: true,
              wiredSettings: true,
              nativeVideo: true,
              ...s.mock,
            },
            steps: [
              controllerMenu,
              ...phonePage(re),
              focusLog,
              ...actions.map(navStep),
            ],
            focus: true,
            stepMs: 400,
            width: s.width,
            height: s.height,
            ...(s.touch ? { touch: true } : {}),
          };

// #475 fix round: «Sfondo ai lati» stepped with the controller on a DS game, its `show_if` cards
// («Sfondo», «Oscuramento») appearing and going away, the focus kept on the arrow pressed:
// `qm475fix-surround-<size>-<n>` after n presses (› › then ‹ ‹). The d-pad walks down to the
// card, then ▶ / ◀ to its arrow; `window.__walk` logs every focus and the cards after each press.
const cardNames = `[...document.querySelectorAll('[data-slot=ed-qset__name]')].map(n => n.textContent.trim()).join(' | ')`;
const toSurround = (arrow) =>
  `(async () => { const w = (window.__walk ??= []); const wait = () => new Promise(r => setTimeout(r, 150)); const card = () => document.activeElement?.closest('[data-slot=ed-qset__item]')?.querySelector('[data-slot=ed-qset__name]')?.textContent.trim() ?? ''; for (let i = 0; i < 30 && !/^Sfondo ai lati/.test(card()); i++) { window.__emit('emu://nav', { action: 'down' }); await wait() } for (let i = 0; i < 3 && !new RegExp('${arrow}').test(document.activeElement?.getAttribute('aria-label') ?? ''); i++) { window.__emit('emu://nav', { action: /successivo/.test('${arrow}') ? 'right' : 'left' }); await wait() } w.push('at:' + (document.activeElement?.getAttribute('aria-label') ?? '')); return /^Sfondo ai lati/.test(card()) })()`;
const pressKept = `(async () => { window.__emit('emu://nav', { action: 'confirm' }); await new Promise(r => setTimeout(r, 400)); window.__walk.push('pressed; focus: ' + (document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.tagName) + '; cards: ' + ${cardNames}); return true })()`;
for (const size of ["p780", "d1280"]) {
  const s = QM475_SIZES[size];
  const presses = [
    [toSurround("successivo")],
    [pressKept],
    [pressKept],
    [toSurround("precedente"), pressKept],
    [pressKept],
  ];
  for (let n = 0; n <= 4; n++)
    quickMenuScenarios[`qm475fix-surround-${size}-${n}`] = {
      mock: {
        game: "nds",
        lang: "it",
        theme: "dark",
        qmRows: true,
        wiredSettings: true,
        nativeVideo: true,
        ...s.mock,
      },
      steps: [
        controllerMenu,
        ...phonePage(QM475_PAGES.screens),
        focusLog,
        `((window.__walk ??= []).push('cards: ' + ${cardNames}), true)`,
        ...presses.slice(0, n + 1).flat(),
      ],
      focus: true,
      stepMs: 400,
      width: s.width,
      height: s.height,
      ...(s.touch ? { touch: true } : {}),
    };
}
