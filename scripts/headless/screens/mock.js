// Tauri bridge mock for headless screenshots. The scenario placeholder is replaced by the driver.
(() => {
  const scenario = __SCENARIO__;
  const FIXED = 1795000000000;
  // `video.scale` as Rust resolves it (#105): `videoScale` fixes it, else the device's default,
  // as large as fits on a phone and whole pixels on a computer (the catalogue's default rule).
  const videoScale =
    scenario.videoScale ??
    ((scenario.device ?? (scenario.phone ? "phone" : "desktop")) === "phone"
      ? "fit"
      : "integer");
  // `lang: "en"`: the interface in English whatever the machine's locale, for steps that find
  // elements by their text.
  if (scenario.lang) {
    Object.defineProperty(navigator, "language", { get: () => scenario.lang });
    Object.defineProperty(navigator, "languages", {
      get: () => [scenario.lang],
    });
  }
  // The clock starts at FIXED and ticks 1 ms per reading: Vue drops a bubbling click whose event
  // stamp (`Date.now()`, set by a capture listener first, like Button's guard) is not newer than the
  // listener, so with a frozen clock no Button or ListItem of the new design system answers a click.
  // Counted, not real time: two runs read the same times, so relative labels («N minuti fa») do not
  // change between two shots of one screen.
  let ticks = 0;
  Date.now = () => FIXED + ++ticks;
  // A headless page never has the window's focus, so the app would hold every game ready behind
  // its opening scene until EmuDome is in front (components/game/inFront.ts): the app stands in
  // front here, as a launched app does.
  document.hasFocus = () => true;
  const day = 86400000;
  // A stand-in screenshot (#85): a `w` × `h` picture, a gradient with a grid and a sun, as an SVG
  // data URL.
  const shotSvg = (w, h, from, to) =>
    "data:image/svg+xml," +
    encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">` +
        `<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs>` +
        `<rect width="${w}" height="${h}" fill="url(#g)"/>` +
        `<circle cx="${w * 0.75}" cy="${h * 0.25}" r="${Math.min(w, h) * 0.12}" fill="#ffe9a8"/>` +
        `<rect x="0" y="${h * 0.7}" width="${w}" height="${h * 0.3}" fill="#3a7a44"/>` +
        `</svg>`,
    );
  const games = [
    ["gba:01", "gba", "Pocket Quest Advance", "#2f5d8a", 3 * 3600, FIXED - day],
    [
      "nds:02",
      "nds",
      "Dual Screen Tales",
      "#7a3b8c",
      12 * 3600,
      FIXED - 3 * day,
    ],
    ["gb:03", "gb", "Tiny Blocks", "#2b7a4b", 600, null],
    ["gbc:04", "gbc", "Colour Runner", "#a0522d", 0, null],
    ["gba:05", "gba", "Star Pilot", "#1f6f78", 7200, FIXED - 10 * day],
  ].map(([id, console_, title, colour, play, last]) => ({
    id,
    console: console_,
    title,
    path: `C:/Games/${title}.${console_}`,
    folder: "C:/Games",
    size: 4194304,
    available: true,
    playTimeSecs: play,
    playHereSecs: play,
    playElsewhere: [],
    lastPlayed: last,
    addedAt: FIXED - 20 * day,
    cover: "generated",
    coverUrl: null,
    hasIcon: false,
    colour,
    favourite: id === "gba:01",
    hidden: false,
    lastStateThumbUrl: null,
    renamed: false,
    romTitle: title,
    code: "ABCD",
    version: 0,
    region: "europe",
    core: "mgba",
    settingsGame: id,
  }));
  // `manyGames: N`: N more games after the five above (Trello #91, the windowed grid), never
  // played, titles of one to three lines, every seventh one not reachable (its «Gioca» disabled).
  // Deterministic: two runs build the same list.
  const WORDS = [
    "Pocket",
    "Quest",
    "Star",
    "Tiny",
    "Colour",
    "Runner",
    "Tales",
    "Advance",
  ];
  // `hiddenGame` (#132): «Star Pilot» is hidden (the library leaves it out until L03 shows it).
  if (scenario.hiddenGame) games[4].hidden = true;
  // `android` (#239): the games are documents of a picked folder «ROMs» (`content://` URIs, as
  // Android sends them), «Tiny Blocks» one added as a file (no folder).
  const TREE =
    "content://com.android.externalstorage.documents/tree/primary%3AROMs";
  const docOf = (g) =>
    `${TREE}/document/primary%3AROMs%2F${encodeURIComponent(g.title)}.${g.console}`;
  const androidGame = (g) => {
    const file = g.id === "gb:03";
    g.path = file
      ? `content://com.android.providers.downloads.documents/document/msf%3A1042`
      : docOf(g);
    g.folder = file ? null : TREE;
  };
  if (scenario.android) games.forEach(androidGame);
  for (let n = 0; n < (scenario.manyGames ?? 0); n++) {
    const consoles = ["gba", "nds", "gb", "gbc"];
    const console_ = consoles[n % consoles.length];
    const words = 1 + (n % 5);
    const title = [
      ...Array.from(
        { length: words },
        (_, w) => WORDS[(n + w * 3) % WORDS.length],
      ),
      String(n + 1),
    ].join(" ");
    const id = `${console_}:${(1000 + n).toString(16)}`;
    games.push({
      ...games[2],
      id,
      console: console_,
      title,
      romTitle: title,
      settingsGame: id,
      path: `C:/Games/${title}.${console_}`,
      colour: ["#2f5d8a", "#7a3b8c", "#2b7a4b", "#a0522d", "#1f6f78"][n % 5],
      favourite: false,
      available: n % 7 !== 6,
      playTimeSecs: 0,
      lastPlayed: null,
    });
  }
  // `unreachableFolder`: the last game lives in a folder that is gone (E01).
  if (scenario.unreachableFolder) {
    const last = games[games.length - 1];
    last.folder = "D:/Old games";
    last.path = `D:/Old games/${last.title}.${last.console}`;
    last.available = false;
  }
  // The regional versions grouped (#102), as Rust sends them. `versions`: «Dual Screen Tales»
  // (nds:02, American, played 3 days ago: the tile) in three versions, the European one played a
  // month ago, the Japanese one never. `manyFamilies`: the generated games two by two, the first of
  // each pair the tile.
  const families = [];
  if (scenario.versions) {
    Object.assign(games[1], { region: "usa", code: "ADAE" });
    games.push(
      {
        ...games[1],
        id: "nds:21",
        settingsGame: "nds:21",
        title: "Dual Screen Tales",
        region: "europe",
        code: "ADAP",
        playTimeSecs: 2 * 3600,
        lastPlayed: FIXED - 30 * day,
      },
      {
        ...games[1],
        id: "nds:22",
        settingsGame: "nds:22",
        title: "Futari no Monogatari",
        romTitle: "Futari no Monogatari",
        region: "japan",
        code: "ADAJ",
        playTimeSecs: 0,
        lastPlayed: null,
      },
    );
    families.push({
      id: "nds:ADA",
      shown: "nds:02",
      versions: ["nds:02", "nds:21", "nds:22"],
      pinned: false,
    });
  }
  if (scenario.android) games.forEach(androidGame);
  if (scenario.manyFamilies)
    for (let i = 5; i + 1 < games.length; i += 2)
      families.push({
        id: `many:${i}`,
        shown: games[i].id,
        versions: [games[i].id, games[i + 1].id],
        pinned: false,
      });
  // `withheld`: the last N games arrive with a scan; a step puts them back with
  // `__mockLibrary.games = __mockAllGames` between the scan's `started` and `done` events.
  const listed = games.slice(0, games.length - (scenario.withheld ?? 0));
  const library = {
    games: scenario.emptyLibrary ? [] : listed,
    folders: scenario.emptyLibrary
      ? []
      : [
          scenario.android
            ? {
                path: TREE,
                name: "ROMs",
                title: "ROMs",
                picked: true,
                access: "reachable",
              }
            : {
                path: "C:/Games",
                name: null,
                title: "Games",
                picked: false,
                access: "reachable",
              },
          ...(scenario.unreachableFolder
            ? [
                {
                  path: "D:/Old games",
                  name: null,
                  title: "Old games",
                  picked: false,
                  access: "unreachable",
                },
              ]
            : []),
        ],
    scanning: !!scenario.scanning,
    families,
  };
  // `foldersPage` (#471, «Cartelle dei giochi»): three folders, the last one not reachable (on
  // `android` three picked trees by their names); the games split between the first two.
  if (scenario.foldersPage) {
    // As Rust's `folder_dto` sends them: `title` the folder's own name, `picked` a tree.
    const tree = (name, access = "reachable") => ({
      path: `content://com.android.externalstorage.documents/tree/primary%3A${name}`,
      name,
      title: name,
      picked: true,
      access,
    });
    const disk = (path, access = "reachable") => ({
      path,
      name: path,
      title: path.split("\\").at(-1),
      picked: false,
      access,
    });
    library.folders = scenario.android
      ? [tree("Giochi"), tree("GBA"), tree("3DS", "unreachable")]
      : [
          disk("D:\\Giochi"),
          disk("E:\\ROM\\GBA"),
          disk("F:\\Emulazione\\3DS", "unreachable"),
        ];
    library.games.forEach((g, i) => {
      g.folder = library.folders[i % 3].path;
    });
  }
  window.__mockLibrary = library;
  window.__mockAllGames = games;
  const entry = (key, page, kind, def, extra = {}) => ({
    key,
    page,
    kind,
    default: def,
    levels: ["default", "global", "console", "game", "session"],
    perDevice: false,
    platform: "all",
    phase: 0,
    hiddenOptions: [],
    synonyms: [],
    mostUsed: true,
    needsNativeVideo: false,
    // `SettingEntry.unsupportedConsoles` (#78): always present in the generated type.
    unsupportedConsoles: [],
    // `SettingEntry.consoles`: every console unless restricted (Settings' console level reads it).
    consoles: ["gb", "gbc", "gba", "nds", "3ds"],
    // `wiredSettings` (the TV settings' scenarios, #30): every row has a reader, so the rows show
    // their controls usable; without it the field is absent and the rows show «Arriva…».
    ...(scenario.wiredSettings ? { wired: true } : {}),
    ...extra,
  });
  const choice = (style, options) => ({
    type: "choice",
    style,
    options,
    moreAtRuntime: false,
  });
  const entries = [
    entry(
      "general.theme",
      "general",
      choice("segments", ["system", "dark", "black", "light"]),
      "system",
    ),
    entry(
      "general.accent",
      "general",
      {
        type: "colour",
        // As catalog.rs (Trello #96): amber, the icon's, first and default.
        swatches: ["#faa40f", "#7152f7", "#2f7ae5", "#1f9d8a", "#c2417a"],
      },
      "#faa40f",
    ),
    entry(
      "general.ui",
      "general",
      choice("cards", ["auto", "desktop", "tv"]),
      "auto",
    ),
    // Trello #240: the desktop interface's size (Automatica grows it with the window).
    entry(
      "general.uiscale",
      "general",
      choice("segments", ["auto", "100", "125", "150"]),
      "auto",
      {
        levels: ["default", "global"],
        perDevice: true,
        platform: "desktop",
        wired: true,
      },
    ),
    entry(
      "general.lang",
      "general",
      choice("list", ["system", "it", "en"]),
      "system",
    ),
    entry("general.bgpause", "general", { type: "toggle" }, true),
    entry("general.confirmdel", "general", { type: "toggle" }, false),
    entry("general.streamer", "general", { type: "toggle" }, false),
    entry(
      "general.start",
      "general",
      choice("segments", ["library", "last_game"]),
      "library",
    ),
    entry(
      "a11y.textsize",
      "a11y",
      { type: "slider", min: 80, max: 150, step: 10, unit: "percent" },
      100,
    ),
    entry(
      "a11y.motion",
      "a11y",
      choice("segments", ["system", "on", "off"]),
      "system",
    ),
    entry(
      "a11y.cblind",
      "a11y",
      { type: "multi", options: ["protan", "deutan", "tritan"] },
      ["deutan"],
    ),
    // The library as a list or a grid (#29): per device, the list by default on a phone (the
    // catalogue's default rule). `libraryView` fixes it; the toolbar's switch writes it.
    entry(
      "library.view",
      "library",
      choice("segments", ["list", "grid"]),
      (scenario.device ?? (scenario.phone ? "phone" : "desktop")) === "phone"
        ? "list"
        : "grid",
      { levels: ["default", "global"], perDevice: true },
    ),
  ];
  // Controls (C01–C04): the `pad` page, only in the scenarios with a controller connected.
  if (scenario.pads) {
    const pct = (min, max, step) => ({
      type: "slider",
      min,
      max,
      step,
      unit: "percent",
    });
    entries.push(
      entry(
        "pad.ab",
        "pad",
        choice("segments", ["nintendo", "printed"]),
        "nintendo",
      ),
      entry("pad.mod", "pad", choice("list", ["l3", "r3", "select"]), "l3"),
      entry("pad.dead", "pad", pct(0, 50, 1), 15),
      entry("pad.stickdpad", "pad", pct(20, 90, 5), 50),
      entry("pad.trig", "pad", pct(10, 90, 5), 50),
      entry("pad.rumble", "pad", pct(0, 100, 10), 70, { phase: 2 }),
      entry(
        "pad.confirm",
        "pad",
        choice("segments", ["right", "bottom"]),
        "right",
      ),
      entry(
        "pad.repeat",
        "pad",
        choice("list", ["slow", "normal", "fast"]),
        "normal",
      ),
    );
  }
  // In game (quick menu scenarios, quick-menu.mjs): the rows the quick menu reads.
  if (scenario.game) {
    entries.push(
      // As large as fits on a phone, whole pixels on a computer (the catalogue's default rule,
      // #105); `videoScale` fixes it.
      entry(
        "video.scale",
        "video",
        choice("segments", ["fit", "integer", "fill"]),
        videoScale,
      ),
      entry(
        "video.filter",
        "video",
        choice("segments", ["none", "light", "soft"]),
        "light",
      ),
      // The effects work on the Accelerated method only (X05); «Effetto da file» stays hidden
      // until a file is chosen.
      entry(
        "fx.fxpick",
        "fx",
        choice("cards", [
          "none",
          "lcd",
          "lcd_grid",
          "crt",
          "crt_curved",
          "soft_pixels",
          "file",
        ]),
        "none",
        { needsNativeVideo: true },
      ),
      entry(
        "audio.ff",
        "audio",
        choice("segments", ["mute", "pitch_up", "same_pitch"]),
        "mute",
      ),
      entry(
        "speed.ffval",
        "speed",
        choice("segments", ["2", "3", "4", "max"]),
        "4",
      ),
      entry(
        "speed.slow",
        "speed",
        choice("segments", ["0.25", "0.5", "0.75"]),
        "0.5",
      ),
      entry("saves.slots", "saves", choice("segments", ["3", "5", "10"]), "10"),
      entry("saves.undo", "saves", { type: "toggle" }, true),
      entry(
        "touch.topac",
        "touch",
        { type: "slider", min: 10, max: 100, step: 5, unit: "percent" },
        60,
        { phase: 4 },
      ),
      // `rewind` (the phone quick menu's «Riavvolgi», owner 2026-11-22): `speed.rew` on for the
      // game; off by default, as Rust resolves it on a phone.
      entry("speed.rew", "speed", { type: "toggle" }, !!scenario.rewind),
    );
  }
  // `qmRows` (#475): the rows the quick menu gained, as the catalogue has them (the DS / 3DS
  // screens about those consoles only, the background's set and dimming behind `show_if`).
  if (scenario.game && scenario.qmRows) {
    const slider = (min, max, step, unit = "percent") => ({
      type: "slider",
      min,
      max,
      step,
      unit,
    });
    const two = { consoles: ["nds", "3ds"], perDevice: true };
    entries.push(
      entry(
        "video.aspect",
        "video",
        choice("list", ["original", "4_3", "16_9"]),
        "original",
      ),
      entry(
        "video.surround",
        "video",
        choice("cards", ["black", "cover", "blur", "builtin", "image"]),
        "black",
      ),
      entry(
        "video.surroundSet",
        "video",
        choice("cards", [
          "aurora",
          "sunset",
          "night",
          "forest",
          "graphite",
          "grid",
        ]),
        "aurora",
        { showIf: { key: "video.surround", values: ["builtin"], not: false } },
      ),
      entry("video.surroundImg", "video", { type: "file" }, "", {
        showIf: { key: "video.surround", values: ["image"], not: false },
      }),
      entry("video.surroundDim", "video", slider(0, 80, 5), 40, {
        showIf: { key: "video.surround", values: ["black"], not: true },
      }),
      entry("fx.fxint", "fx", slider(0, 100, 5), 60, {
        needsNativeVideo: true,
      }),
      entry("fx.fxbright", "fx", slider(80, 150, 5), 110, {
        needsNativeVideo: true,
      }),
      entry("screens.ratio", "screens", slider(50, 90, 5), 70, two),
      entry("screens.gap", "screens", slider(0, 120, 1, "px"), 0, two),
      entry(
        "screens.rot",
        "screens",
        choice("segments", ["none", "left", "right", "flip"]),
        "none",
        {
          ...two,
          levels: ["default", "game", "session"],
        },
      ),
      // «Controlli»: the controller's rows «in prova», the touch controls' set for the device.
      entry("pad.rumble", "pad", slider(0, 100, 10), 70, {
        levels: ["default", "global", "game", "session"],
      }),
      entry(
        "pad.gyro",
        "pad",
        choice("list", ["controller", "phone", "mouse", "right_stick", "off"]),
        "controller",
        {
          levels: ["default", "console", "game", "session"],
          hiddenOptions: scenario.phone ? ["mouse"] : ["phone"],
        },
      ),
      entry(
        "pad.pointer",
        "pad",
        choice("list", ["mouse", "right_stick", "touch"]),
        "mouse",
        {
          levels: ["default", "console", "game", "session"],
          hiddenOptions: scenario.phone ? [] : ["touch"],
          unavailableOptions: [{ option: "right_stick", consoles: ["3ds"] }],
        },
      ),
      entry(
        "touch.tskin",
        "touch",
        choice("cards", ["smoke", "outline"]),
        "smoke",
        { levels: ["default", "global"], platform: "phone" },
      ),
      entry("touch.tvib", "touch", { type: "toggle" }, true, {
        levels: ["default", "global"],
        platform: "phone",
      }),
      entry(
        "touch.thide",
        "touch",
        choice("segments", ["never", "5s", "10s"]),
        "never",
        {
          levels: ["default", "global"],
          platform: "phone",
        },
      ),
      // The saves' period and the Game Boy palette, set for the game at once (G3).
      entry(
        "saves.autoq",
        "saves",
        choice("segments", ["1min", "5min", "never"]),
        "5min",
      ),
      entry(
        "consoles.gbpal",
        "consoles",
        choice("list", ["green", "pocket", "light", "gbc"]),
        "green",
        {
          levels: ["default", "console", "game", "session"],
          consoles: ["gb", "gbc"],
        },
      ),
    );
  }
  // Changes «in prova» (Session level) in the quick menu.
  // `trial: "crt"`: the quick pick «TV CRT» applied (fit, no smoothing, the CRT effect).
  const trial =
    scenario.trial === "crt"
      ? { "video.scale": "fit", "video.filter": "none", "fx.fxpick": "crt" }
      : scenario.trial
        ? { "video.filter": "soft", "speed.ffval": "2" }
        : {};
  const schema = {
    // `device` (the shell's phone first run) or `phone` (the quick menu's sheet).
    device: scenario.device ?? (scenario.phone ? "phone" : "desktop"),
    // `qmRows`: the app's phase (3), so the quick menu shows what a build shows (`pad.rumble` is phase 2).
    currentPhase: scenario.qmRows ? 3 : 1,
    pages: ["general", "a11y"],
    groups: [{ id: "app", pages: ["general", "a11y"] }],
    sections: [
      {
        page: "general",
        id: "look",
        keys: [
          "general.theme",
          "general.accent",
          "general.ui",
          "general.uiscale",
          "general.lang",
        ],
      },
      {
        page: "general",
        id: "behaviour",
        keys: ["general.bgpause", "general.confirmdel", "general.start"],
      },
      {
        page: "a11y",
        id: "a11y",
        keys: ["a11y.textsize", "a11y.motion", "a11y.cblind"],
      },
    ],
    entries,
  };
  // `cloud` (#31): the Cloud page of the catalogue (Settings › Cloud: what and when to sync).
  if (scenario.cloud) {
    const g = { levels: ["default", "global"], mostUsed: false, wired: true };
    const phone = { ...g, platform: "phone" };
    const segments = (options) => choice("segments", options);
    entries.push(
      entry("cloud.acct", "cloud", { type: "action" }, null, g),
      entry("cloud.ssaves", "cloud", { type: "toggle" }, true, g),
      entry("cloud.squick", "cloud", segments(["all", "last", "none"]), "all", {
        ...g,
        levels: ["default", "global", "console"],
        consoles: ["gb", "gbc", "gba", "nds", "3ds"],
      }),
      entry("cloud.ssettings", "cloud", { type: "toggle" }, true, g),
      entry("cloud.spull", "cloud", { type: "toggle" }, true, g),
      entry("cloud.spush", "cloud", { type: "toggle" }, true, g),
      entry(
        "cloud.speriod",
        "cloud",
        segments(["off", "5min", "10min", "30min"]),
        "10min",
        g,
      ),
      entry("cloud.sbg", "cloud", { type: "toggle" }, true, phone),
      entry("cloud.sstart", "cloud", { type: "toggle" }, true, g),
      entry("cloud.swifi", "cloud", { type: "toggle" }, true, {
        ...phone,
        perDevice: true,
      }),
    );
    schema.pages.push("cloud");
    schema.sections.push(
      { page: "cloud", id: "account", keys: ["cloud.acct"] },
      {
        page: "cloud",
        id: "what",
        keys: ["cloud.ssaves", "cloud.squick", "cloud.ssettings"],
      },
      {
        page: "cloud",
        id: "when",
        keys: [
          "cloud.spull",
          "cloud.spush",
          "cloud.speriod",
          "cloud.sbg",
          "cloud.sstart",
          "cloud.swifi",
        ],
      },
    );
  }
  // `layoutRows` (Trello #111): the pages of the two editor rows (their entries are added below).
  if (scenario.layoutRows) {
    schema.pages.unshift("screens", "touch");
    schema.groups.unshift(
      { id: "game", pages: ["screens"] },
      { id: "controls", pages: ["touch"] },
    );
    schema.sections.push(
      { page: "screens", id: "layout", keys: ["screens.custom"] },
      { page: "touch", id: "layout", keys: ["touch.tedit"] },
    );
  }
  // `search` (X01, #32): a Video page with the rows the search scenarios find, their synonyms as
  // the catalogue has them («tearing» finds nothing by name and suggests V-Sync).
  if (scenario.search) {
    entries.push(
      entry("video.vsync", "video", { type: "toggle" }, true, {
        synonyms: ["tearing", "strappo"],
      }),
      entry(
        "video.path",
        "video",
        choice("cards", ["accelerated", "compatible"]),
        "accelerated",
        {
          synonyms: [
            "schermo nero",
            "black screen",
            "nativo",
            "native",
            "webview",
          ],
        },
      ),
    );
    schema.pages.push("video");
    schema.groups.push({ id: "game", pages: ["video"] });
    schema.sections.push({
      page: "video",
      id: "gpu",
      // In game (the search in the quick menu): two rows G09 shows «in prova» beside two it does not.
      keys: scenario.game
        ? ["video.scale", "video.filter", "video.vsync", "video.path"]
        : ["video.vsync", "video.path"],
    });
  }
  // `rtc` (#102): a Saves page with the game clock's rows, `saves.rtc` set to `rtc` ("offset" or
  // "fixed"), so its offset sliders or its date and time show.
  if (scenario.rtc) {
    const GM = ["default", "global", "game", "session"];
    const clock = { levels: GM, mostUsed: false, wired: true };
    const offset = {
      ...clock,
      showIf: { key: "saves.rtc", values: ["offset"], not: false },
    };
    const slider = (min, max, unit) => ({
      type: "slider",
      min,
      max,
      step: 1,
      unit,
    });
    entries.push(
      entry(
        "saves.rtc",
        "saves",
        choice("segments", ["real", "offset", "fixed"]),
        "real",
        clock,
      ),
      entry("saves.rtcdays", "saves", slider(-364, 364, "days"), 0, offset),
      entry("saves.rtchours", "saves", slider(-23, 23, "hours"), 0, offset),
      entry("saves.rtcminutes", "saves", slider(-59, 59, "minutes"), 0, offset),
      entry(
        "saves.rtcdate",
        "saves",
        { type: "dateTime", minYear: 2000, maxYear: 2099 },
        "2004-01-01T00:00",
        {
          ...clock,
          showIf: { key: "saves.rtc", values: ["fixed"], not: false },
        },
      ),
    );
    schema.pages.push("saves");
    schema.groups.push({ id: "game", pages: ["saves"] });
    schema.sections.push({
      page: "saves",
      id: "ingame",
      keys: [
        "saves.rtc",
        "saves.rtcdays",
        "saves.rtchours",
        "saves.rtcminutes",
        "saves.rtcdate",
      ],
    });
  }
  // `spaceRow` (#29): a Saves page with «Gestisci lo spazio» (`saves.space`, a link row).
  if (scenario.spaceRow) {
    entries.push(
      entry("saves.space", "saves", { type: "action", style: "link" }, null, {
        levels: ["default", "global"],
        mostUsed: false,
        wired: true,
      }),
    );
    schema.pages.push("saves");
    schema.groups.push({ id: "game", pages: ["saves"] });
    schema.sections.push({
      page: "saves",
      id: "folder",
      keys: ["saves.space"],
    });
  }
  // `notifications` (X03, #386): what the bell shows, newest first, as mockup A: three to do
  // (saves not uploaded, two versions, an update), today's (played elsewhere, games found),
  // yesterday's (news, no audio, read).
  const minutes = (m) => Date.now() - m * 60_000;
  const notifications = scenario.notifications
    ? [
        {
          id: 7,
          at: minutes(12),
          read: false,
          notice: {
            kind: "savesNotUploaded",
            game: "gba:01",
            title: "Pocket Quest Advance",
          },
        },
        {
          id: 6,
          at: minutes(60),
          read: false,
          notice: {
            kind: "savesConflict",
            game: "nds:02",
            title: "Dual Screen Tales",
          },
        },
        {
          id: 5,
          at: minutes(120),
          read: false,
          notice: { kind: "updateReady", version: "0.0.33" },
        },
        {
          id: 4,
          at: minutes(140),
          read: false,
          notice: {
            kind: "playedElsewhere",
            game: "gba:05",
            title: "Star Pilot",
            device: "Pixel 8",
            minutes: 40,
          },
        },
        {
          id: 3,
          at: minutes(200),
          read: true,
          notice: { kind: "gamesFound", count: 3 },
        },
        {
          id: 2,
          at: minutes(26 * 60),
          read: true,
          notice: { kind: "news", version: "0.0.31" },
        },
        {
          id: 1,
          at: minutes(28 * 60),
          read: true,
          notice: { kind: "problem", part: "audio" },
        },
      ]
    : [];
  const values = { "general.bgpause": true, "general.confirmdel": false };
  // `confirmDelete`: «Chiedi prima di eliminare» on, so deleting a save asks first (X04).
  if (scenario.confirmDelete) values["general.confirmdel"] = true;
  // `streamer: true` (#243): streamer mode on (`general.streamer`).
  if (scenario.streamer) values["general.streamer"] = true;
  // TV mode (#30): `ui` fixes `general.ui` ("tv" / "desktop"; Automatica otherwise).
  if (scenario.ui) values["general.ui"] = scenario.ui;
  // `uiscale` fixes `general.uiscale` ("100" / "125" / "150"; Automatica otherwise, #240).
  if (scenario.uiscale) values["general.uiscale"] = scenario.uiscale;
  if (scenario.libraryView) values["library.view"] = scenario.libraryView;
  // `librarySort` fixes `library.sort` ("name": no wide «Ultima partita» tile in the grid, #223).
  if (scenario.librarySort) {
    entries.push(
      entry(
        "library.sort",
        "library",
        choice("select", ["last_played", "name", "play_time", "added"]),
        "last_played",
        { levels: ["default", "global"] },
      ),
    );
    values["library.sort"] = scenario.librarySort;
  }
  // «Sfondo ai lati del gioco» (#105): `surround` gives the video page that row with this value
  // ("builtin", "cover"…; the built-in background is the first, Aurora).
  if (scenario.surround && !scenario.richSettings) {
    entries.push(
      entry(
        "video.surround",
        "video",
        choice("cards", ["black", "cover", "blur", "builtin", "image"]),
        "black",
      ),
    );
    values["video.surround"] = scenario.surround;
  }
  // The touch controls (#29): `touchRows` gives the touch page's values (`touch.tskin`,
  // `touch.tlost`, `touch.tland`…), each a row of the page.
  for (const [key, value] of Object.entries(scenario.touchRows ?? {}))
    entries.push(entry(key, "touch", { type: "text" }, value, { phase: 4 }));
  // `volumeRow: <percent>` (#379): the game's «Volume» row of the quick menu (the main screen on a
  // computer, «Altro» on the phone), a Game level row, with the open game's scope answered.
  if (scenario.volumeRow !== undefined) {
    entries.push(
      entry(
        "audio.vol",
        "audio",
        { type: "slider", min: 0, max: 100, step: 5, unit: "percent" },
        80,
        {
          levels: ["default", "global", "game", "session"],
          phase: 1,
          wired: true,
          mostUsed: true,
          consoles: ["gb", "gbc", "gba", "nds", "3ds"],
        },
      ),
    );
    values["audio.vol"] = scenario.volumeRow;
  }
  // `layoutRows` (Trello #111): the two editor rows of the catalogue in phase 1, on their pages
  // (Schermi di DS e 3DS, Controlli touch), as Rust's schema has them.
  if (scenario.layoutRows) {
    const wired = { wired: true, mostUsed: false, phase: 1 };
    entries.push(
      entry("screens.custom", "screens", { type: "screenLayout" }, [], {
        ...wired,
        levels: ["default", "console", "game", "session"],
      }),
      entry("touch.tedit", "touch", { type: "touchLayout" }, [], {
        ...wired,
        levels: ["default", "console"],
        perDevice: true,
        platform: "phone",
      }),
    );
  }
  // `inputDisplay: { buttons, left, right }` (#242): the input display on, showing this state (the
  // key table off, so the two never share a shot). `inputDisplayPlace` is `pad.idplace`.
  if (scenario.inputDisplay) {
    entries.push(
      entry("pad.inputdisp", "pad", { type: "toggle" }, false),
      entry("pad.keytable", "pad", { type: "toggle" }, true),
      entry("pad.idplace", "pad", { type: "keyTable" }, ""),
    );
    values["pad.inputdisp"] = true;
    values["pad.keytable"] = false;
    if (scenario.inputDisplayPlace)
      values["pad.idplace"] = JSON.stringify(scenario.inputDisplayPlace);
  }
  // `keyTablePlace` (#382): the key table on, at this `pad.ktplace` (a low one shows its list shrunk
  // to fit, never a scrollbar).
  if (scenario.keyTablePlace) {
    entries.push(
      entry("pad.keytable", "pad", { type: "toggle" }, true),
      entry("pad.ktplace", "pad", { type: "keyTable" }, ""),
    );
    values["pad.keytable"] = true;
    values["pad.ktplace"] = JSON.stringify(scenario.keyTablePlace);
  }
  // `toolbar: { mode, edge, locked, tools }` (#245): the in-game toolbar's four per-device rows (the
  // key table off, so the two never share a shot).
  if (scenario.toolbar) {
    const tb = scenario.toolbar;
    const TOOLS = [
      "keytable",
      "inputdisplay",
      "pause",
      "save",
      "load",
      "slots",
      "screenshot",
      "mute",
      "ff",
      "speed",
      "fullscreen",
      "menu",
      "rewind",
      "prev_slot",
      "next_slot",
      "restart",
      "swap",
      "layout",
      "lid",
    ];
    const pc = { perDevice: true, platform: "desktop" };
    const DEFAULT_PINS = TOOLS.slice(0, 12);
    entries.push(
      entry("pad.keytable", "pad", { type: "toggle" }, true),
      entry(
        "pad.toolbar",
        "pad",
        choice("segments", ["always", "hover", "never"]),
        "hover",
        pc,
      ),
      entry(
        "pad.tbedge",
        "pad",
        choice("segments", ["top", "bottom", "left", "right"]),
        "top",
        pc,
      ),
      entry("pad.tblock", "pad", { type: "toggle" }, false, pc),
      entry(
        "pad.tbtools",
        "pad",
        { type: "multi", options: TOOLS },
        DEFAULT_PINS,
        pc,
      ),
    );
    values["pad.keytable"] = false;
    values["pad.toolbar"] = tb.mode ?? "hover";
    values["pad.tbedge"] = tb.edge ?? "top";
    values["pad.tblock"] = !!tb.locked;
    values["pad.tbtools"] = tb.tools ?? DEFAULT_PINS;
  }
  if (scenario.rtc) {
    values["saves.rtc"] = scenario.rtc;
    values["saves.rtcdays"] = -3;
    values["saves.rtchours"] = 5;
    values["saves.rtcdate"] = "2024-02-29T07:05";
  }
  const rows = (page) =>
    entries
      .filter((e) => e.page === page)
      .map((e) => ({
        key: e.key,
        value:
          e.key in trial
            ? trial[e.key]
            : e.key in values
              ? values[e.key]
              : e.default,
        source:
          e.key in trial
            ? "session"
            : e.key === "general.bgpause"
              ? "global"
              : "default",
        changed: e.key === "general.bgpause" || e.key in trial,
      }));
  // `richSettings`: every kind of setting row on a few pages (the Settings stream's scenarios),
  // with values set per level so changed, inherited and locked rows show. Off by default, so the
  // other scenarios keep the small schema above.
  // `fullCatalog` (the Settings round, #225): the REAL catalogue, built by the driver from
  // generated/settings-catalog.json and catalog.rs (settings-pages.mjs) and handed over as
  // `scenario.catalog`; every row wired, slider ranges 0-100 (the fixture holds none), a default
  // per kind, the page's rows at their defaults.
  const full = scenario.catalog ? fullCatalog(scenario.catalog) : null;
  function fullCatalog(c) {
    const G = ["default", "global"];
    const kindOf = (e) => {
      switch (e.kind) {
        case "choice":
          // The widget the app draws (`c.styles`, read from catalog.rs).
          return choice(c.styles[e.key], e.options);
        case "multi":
          return { type: "multi", options: e.options };
        case "slider":
          return { type: "slider", min: 0, max: 100, step: 5, unit: "percent" };
        case "colour":
          return { type: "colour", swatches: c.swatches };
        case "apply":
          return { type: "apply", options: e.options };
        case "action":
          return { type: "action", style: "button" };
        case "bindings":
          return { type: "bindings", table: "remap" };
        case "dateTime":
          return { type: "dateTime", minYear: 1990, maxYear: 2099 };
        default:
          return { type: e.kind };
      }
    };
    const defaultOf = (e, kind) => {
      switch (kind.type) {
        case "toggle":
          return false;
        case "choice":
          return kind.options[0];
        case "multi":
          return [];
        case "slider":
          // The text size is the interface's zoom: 50 would draw every screen at half size.
          return e.key === "a11y.textsize" ? 100 : 50;
        case "colour":
          return c.swatches[0];
        case "text":
        case "file":
          return "";
        case "folders":
          return [];
        case "dateTime":
          return "2024-02-29T07:05";
        default:
          return null;
      }
    };
    // The fixture does not say which rows are «Usate più spesso»: a few, for the overview.
    const MOST_USED = [
      "video.scale",
      "video.filter",
      "audio.vol",
      "speed.ffval",
      "saves.slots",
      "general.theme",
      "general.accent",
    ];
    const all = c.entries.map((e) => {
      const kind = kindOf(e);
      return entry(e.key, e.page, kind, defaultOf(e, kind), {
        levels: ["default", ...e.levels],
        consoles: e.consoles,
        mostUsed: MOST_USED.includes(e.key),
        wired: true,
        needsNativeVideo: e.needsNativeVideo,
        phase: 0,
      });
    });
    const schema_ = {
      device: schema.device,
      currentPhase: 2,
      pages: c.pages,
      groups: c.groups,
      sections: c.sections,
      entries: all,
    };
    // A value the scenario asked for (`ui`, `uiscale`, `libraryView`…) holds here too; the two every
    // scenario sets (`general.bgpause`, `general.confirmdel`) stay at the catalogue's default.
    const asked = (k) =>
      k in values && k !== "general.bgpause" && k !== "general.confirmdel";
    const rowsAt = (page) =>
      all
        .filter((e) => e.page === page)
        .map((e) => ({
          key: e.key,
          value: asked(e.key) ? values[e.key] : e.default,
          source: asked(e.key) ? "global" : "default",
          changed: asked(e.key),
        }));
    return { schema: schema_, recent: [], rowsAt };
  }
  const rich = scenario.richSettings ? richSettings() : full;
  function richSettings() {
    const G = ["default", "global"];
    const ALL = ["default", "global", "console", "game", "session"];
    const more = [
      entry(
        "video.scale",
        "video",
        choice("segments", ["fit", "integer", "fill"]),
        "fit",
      ),
      entry(
        "video.aspect",
        "video",
        choice("list", ["original", "4_3", "16_9"]),
        "original",
        { mostUsed: false },
      ),
      entry(
        "video.surround",
        "video",
        choice("cards", ["black", "cover", "blur", "builtin", "image"]),
        "black",
        { mostUsed: false },
      ),
      entry("video.surroundImg", "video", { type: "file" }, "", {
        mostUsed: false,
        showIf: { key: "video.surround", values: ["image"], not: false },
      }),
      entry(
        "video.surroundDim",
        "video",
        { type: "slider", min: 0, max: 80, step: 5, unit: "percent" },
        40,
        {
          mostUsed: false,
          showIf: { key: "video.surround", values: ["black"], not: true },
        },
      ),
      entry("video.fps", "video", { type: "toggle" }, false, {
        levels: G,
        mostUsed: false,
      }),
      entry(
        "video.window",
        "video",
        choice("segments", ["windowed", "fullscreen", "borderless"]),
        "windowed",
        { levels: G, perDevice: true, platform: "desktop", mostUsed: false },
      ),
      entry("video.vsync", "video", { type: "toggle" }, true, {
        perDevice: true,
        mostUsed: false,
        needsNativeVideo: true,
      }),
      entry(
        "fx.fxpick",
        "fx",
        choice("cards", [
          "none",
          "lcd",
          "lcd_grid",
          "crt",
          "crt_curved",
          "soft_pixels",
        ]),
        "lcd",
        { needsNativeVideo: true },
      ),
      entry(
        "fx.fxint",
        "fx",
        { type: "slider", min: 0, max: 100, step: 5, unit: "percent" },
        60,
        { mostUsed: false, needsNativeVideo: true },
      ),
      entry("fx.fxfile", "fx", { type: "action", style: "button" }, null, {
        needsNativeVideo: true,
        levels: G,
        mostUsed: false,
      }),
      entry(
        "presets.preset",
        "presets",
        {
          type: "apply",
          options: ["faithful", "performance", "quality", "battery"],
        },
        null,
        { levels: G, mostUsed: false },
      ),
      entry(
        "presets.export",
        "presets",
        { type: "action", style: "button" },
        null,
        { levels: G, mostUsed: false },
      ),
      entry("library.folders", "library", { type: "folders" }, [], {
        levels: G,
        perDevice: true,
        mostUsed: false,
      }),
      // «Ricerca», drawn on «Cartelle dei giochi» (#471).
      entry("library.scanstart", "library", { type: "toggle" }, true, {
        levels: G,
        perDevice: true,
        mostUsed: false,
      }),
      entry("library.watch", "library", { type: "toggle" }, false, {
        levels: G,
        perDevice: true,
        mostUsed: false,
        platform: "desktop",
      }),
      entry("pad.remap", "pad", { type: "bindings", table: "remap" }, null, {
        mostUsed: false,
      }),
      entry("online.wfc", "online", { type: "text" }, "", {
        levels: G,
        mostUsed: false,
      }),
      entry("bios.bgba", "bios", { type: "file" }, "", {
        levels: G,
        perDevice: true,
        mostUsed: false,
      }),
    ];
    // `inGame`: the quick menu's speed rows (G16), shown at the Session level.
    const speed = scenario.inGame
      ? [
          entry(
            "speed.ffval",
            "speed",
            choice("segments", ["2", "3", "4", "max"]),
            "4",
          ),
          entry(
            "speed.slow",
            "speed",
            choice("segments", ["0.25", "0.5", "0.75"]),
            "0.5",
            {
              levels: G,
            },
          ),
          entry(
            "audio.ff",
            "speed",
            choice("segments", ["mute", "pitch_up", "same_pitch"]),
            "mute",
          ),
        ]
      : [];
    // The rows of the Controls section's shortcuts and sticks tabs (C03, C04).
    const pad = [
      entry("pad.mod", "pad", choice("list", ["l3", "r3", "select"]), "l3", {
        levels: G,
        mostUsed: false,
      }),
      entry(
        "pad.dead",
        "pad",
        { type: "slider", min: 0, max: 50, step: 1, unit: "percent" },
        15,
        { levels: G, mostUsed: false },
      ),
      entry(
        "pad.stickdpad",
        "pad",
        { type: "slider", min: 20, max: 90, step: 5, unit: "percent" },
        50,
        { mostUsed: false },
      ),
      entry(
        "pad.trig",
        "pad",
        { type: "slider", min: 10, max: 90, step: 5, unit: "percent" },
        50,
        { levels: G, mostUsed: false },
      ),
      entry(
        "pad.rumble",
        "pad",
        { type: "slider", min: 0, max: 100, step: 10, unit: "percent" },
        70,
        { mostUsed: false, phase: 2 },
      ),
      entry(
        "pad.confirm",
        "pad",
        choice("segments", ["right", "bottom"]),
        "right",
        { levels: G, mostUsed: false },
      ),
      entry(
        "pad.repeat",
        "pad",
        choice("list", ["slow", "normal", "fast"]),
        "normal",
        { levels: G, mostUsed: false },
      ),
      // Settings › Libreria (#132): «Mostra i giochi nascosti» (wired) over «Copertine generate»,
      // a list nothing reads yet (its field faded with the row).
      entry(
        "library.hidden",
        "library",
        { type: "action", style: "link" },
        null,
        {
          levels: G,
          mostUsed: false,
          wired: true,
        },
      ),
      entry(
        "library.covers",
        "library",
        choice("list", ["color_title", "rom_icon", "title_only"]),
        "color_title",
        { levels: G, mostUsed: false },
      ),
    ];
    const all = [...entries, ...more, ...speed, ...pad];
    const pages = [
      "video",
      "fx",
      "pad",
      "general",
      "library",
      "a11y",
      "presets",
      "bios",
      "online",
    ];
    const s = {
      // The same device as the plain schema: a phone scenario gets the phone's Settings (#124).
      device: schema.device,
      currentPhase: 1,
      pages,
      groups: [
        { id: "game", pages: ["video", "fx"] },
        { id: "controls", pages: ["pad"] },
        { id: "app", pages: ["general", "library", "a11y", "presets"] },
        { id: "system", pages: ["bios", "online"] },
      ],
      sections: [
        ...schema.sections,
        {
          page: "video",
          id: "image",
          keys: [
            "video.scale",
            "video.aspect",
            "video.surround",
            "video.surroundImg",
            "video.surroundDim",
          ],
        },
        {
          page: "video",
          id: "window",
          keys: ["video.fps", "video.window", "video.vsync"],
        },
        { page: "fx", id: "effect", keys: ["fx.fxpick", "fx.fxfile"] },
        { page: "fx", id: "adjust", keys: ["fx.fxint"] },
        { page: "pad", id: "buttons", keys: ["pad.remap"] },
        { page: "library", id: "folders", keys: ["library.folders"] },
        {
          page: "library",
          id: "search",
          keys: ["library.scanstart", "library.watch"],
        },
        {
          page: "library",
          id: "view",
          keys: ["library.hidden", "library.covers"],
        },
        { page: "presets", id: "ready", keys: ["presets.preset"] },
        { page: "presets", id: "file", keys: ["presets.export"] },
        { page: "bios", id: "gba", keys: ["bios.bgba"] },
        { page: "online", id: "online", keys: ["online.wfc"] },
      ],
      entries: all,
    };
    const vals = {
      ...values,
      "video.surround": "image",
      "video.scale": "integer",
      "fx.fxint": 75,
      "library.folders": scenario.foldersPage
        ? library.folders.map((f) => f.path)
        : ["C:/Games", "D:/Emulation/Handhelds"],
      "library.watch": true,
      // The interface scale (CSS zoom on <html>): 100% unless the scenario asks for another.
      "a11y.textsize": scenario.textsize ?? 100,
      "a11y.cblind": ["deutan", "protan"],
      "speed.ffval": "3",
      "pad.dead": 20,
    };
    // Where each value comes from, per level edited: changed here, inherited from another level.
    const sources = {
      global: {
        "pad.dead": "global",
        "general.bgpause": "global",
        "video.fps": "global",
        "fx.fxint": "global",
      },
      session: { "speed.ffval": "session", "speed.slow": "global" },
      console: {
        "video.scale": "console",
        "video.fps": "global",
        "fx.fxint": "global",
        "general.bgpause": "global",
      },
    };
    const recent = [
      {
        key: "video.scale",
        level: "console",
        console: "gba",
        game: null,
        at: FIXED - 3600000,
      },
      {
        key: "fx.fxint",
        level: "global",
        console: null,
        game: null,
        at: FIXED - day,
      },
      {
        key: "general.theme",
        level: "global",
        console: null,
        game: null,
        at: FIXED - 4 * day,
      },
    ];
    const rowsAt = (page, scope) => {
      const src = sources[scope?.level] ?? {};
      return all
        .filter((e) => e.page === page)
        .map((e) => ({
          key: e.key,
          value: e.key in vals ? vals[e.key] : e.default,
          source: src[e.key] ?? "default",
          changed: !!src[e.key],
        }));
    };
    return { schema: s, recent, rowsAt };
  }
  const remapButtons = [
    "a",
    "b",
    "x",
    "y",
    "l",
    "r",
    "start",
    "select",
    "up",
    "down",
    "left",
    "right",
  ];
  const bindings = {
    remap: remapButtons.map((b) => ({
      button: b,
      source: b === "a" ? "east" : "south",
      default: "south",
      changed: b === "a",
    })),
    combos: [
      {
        hotkey: "menu",
        pos: "start",
        default: "start",
        status: "active",
        toRemember: true,
      },
      {
        hotkey: "save",
        pos: "r1",
        default: "r1",
        status: "active",
        toRemember: true,
      },
      {
        hotkey: "load",
        pos: "l1",
        default: "l1",
        status: "active",
        toRemember: true,
      },
      {
        hotkey: "swap",
        pos: "north",
        default: "north",
        status: "dualScreen",
        toRemember: false,
      },
    ],
    modifier: "l3",
  };
  const KEYS = {
    a: "KeyX",
    b: "KeyZ",
    x: "KeyS",
    y: "KeyA",
    l: "KeyQ",
    r: "KeyW",
    start: "Enter",
    select: "Backspace",
    up: "ArrowUp",
    down: "ArrowDown",
    left: "ArrowLeft",
    right: "ArrowRight",
  };
  const keyboardRemap = remapButtons.map((b) => ({
    button: b,
    source: KEYS[b],
    default: KEYS[b],
    changed: false,
  }));
  // Saves (scenario.saves): three games with saves, one with quick saves, backups and a broken
  // in-game save (V01–V05). The thumbnails are inline SVG, so no request leaves the page.
  const thumb = (a, b) =>
    "data:image/svg+xml," +
    encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="16" shape-rendering="crispEdges"><rect width="24" height="16" fill="${a}"/><rect x="4" y="9" width="16" height="4" fill="${b}"/><rect x="10" y="3" width="4" height="4" fill="${b}"/></svg>`,
    );
  const savesOf = {
    "Pocket Quest Advance": {
      summary: {
        inGame: true,
        quickCount: 3,
        bytes: 1310720,
        lastChange: FIXED - 3600000,
        broken: true,
      },
      game: {
        inGame: { size: 131072, modified: FIXED - 3600000 },
        quick: [
          {
            slot: 0,
            size: 393216,
            savedAt: FIXED - 3600000,
            thumbUrl: thumb("#2f5d8a", "#f5a524"),
            outdated: false,
          },
          {
            slot: 1,
            size: 393216,
            savedAt: FIXED - 2 * day,
            thumbUrl: thumb("#1f6f78", "#eceef3"),
            outdated: true,
          },
          {
            slot: 3,
            size: 393216,
            savedAt: null,
            thumbUrl: null,
            outdated: false,
          },
        ],
        backups: [
          { name: "b2", at: FIXED - day, reason: "launch", size: 131072 },
          { name: "b1", at: FIXED - 5 * day, reason: "import", size: 131072 },
        ],
        broken: ["Pocket Quest Advance.sav.broken"],
      },
    },
    "Dual Screen Tales": {
      summary: {
        inGame: true,
        quickCount: 0,
        bytes: 524288,
        lastChange: FIXED - 3 * day,
        broken: false,
      },
      game: {
        inGame: { size: 524288, modified: FIXED - 3 * day },
        quick: [],
        backups: [],
        broken: [],
      },
    },
    "Star Pilot": {
      summary: {
        inGame: false,
        quickCount: 1,
        bytes: 393216,
        lastChange: FIXED - 10 * day,
        broken: false,
      },
      game: {
        inGame: null,
        quick: [
          {
            slot: 2,
            size: 393216,
            savedAt: FIXED - 10 * day,
            thumbUrl: thumb("#2b3a8c", "#3ed68e"),
            outdated: false,
          },
        ],
        backups: [],
        broken: [],
      },
    },
  };
  // The saves are keyed by the game's id (`saves_summary { games }`, `saves_game { game }`); the
  // table above names them by title.
  const titleOf = (id) => games.find((g) => g.id === id)?.title ?? "";
  const savesAnswer = (cmd, args) => {
    if (cmd === "saves_summary")
      return args.games
        .filter((id) => savesOf[titleOf(id)])
        .map((id) => ({ game: id, ...savesOf[titleOf(id)].summary }));
    if (cmd === "saves_game")
      return (
        savesOf[titleOf(args.game)]?.game ?? {
          inGame: null,
          quick: [],
          backups: [],
          broken: [],
        }
      );
    if (cmd === "saves_import_pick")
      return {
        path: "C:/Saves/Pocket Quest Advance.dsv",
        fileName: "Pocket Quest Advance.dsv",
        format: "desmume",
        size: 131072,
      };
    return undefined;
  };
  const hour = 3600000;
  const slotThumb = (colour) =>
    `data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='6' height='4'><rect width='6' height='4' fill='%23${colour}'/><rect width='3' height='2' fill='%23ffffff'/></svg>`;
  const slotColours = ["2f5d8a", "7a3b8c", "2b7a4b", "a0522d", "1f6f78"];
  const listSlots = (count) =>
    Array.from({ length: count + 1 }, (_, slot) => {
      const full =
        scenario.slots === "full"
          ? slot < 6
          : scenario.slots === "some" && slot === 0;
      return {
        slot,
        savedAt: full ? FIXED - (slot + 1) * 5 * hour : null,
        thumbUrl: full
          ? slotThumb(slotColours[slot % slotColours.length])
          : null,
      };
    });
  const gameInfo = {
    // The library's game of the same title (the search in the quick menu: «Ci stai giocando ora»).
    id: scenario.game === "nds" ? "nds:02" : "gba:01",
    title:
      scenario.game === "nds" ? "Dual Screen Tales" : "Pocket Quest Advance",
    console: scenario.game === "nds" ? "NDS" : "GBA",
    // `game: "gb"` / `"3ds"` (the touch controls' scenarios, #29): the GBA game as that console.
    consoleId:
      scenario.game === "nds" ||
      scenario.game === "gb" ||
      scenario.game === "3ds"
        ? scenario.game
        : "gba",
    core: scenario.game === "nds" ? "melondsds" : "mgba",
    resumable: false,
    // `noAutoExit`: `saves.autoexit` off («Chiudere senza salvare?» says the progress is lost).
    autosaveOnExit: !scenario.noAutoExit,
    quickSlot: 1,
    // Loading states works (Trello #93: none of these games is blocked).
    stateLoadBlock: null,
    // `speed.spstart`: the speed the game starts at.
    speed: { kind: "factor", value: 1 },
  };
  const answers = {
    // `game` (the quick menu's, named by console) or `inGame` (the settings' row hosts): a game
    // opens at startup.
    startup_game: scenario.game
      ? `C:/Games/${gameInfo.title}.${gameInfo.consoleId}`
      : scenario.inGame
        ? "C:/Games/Pocket Quest Advance.gba"
        : null,
    open_game: scenario.inGame
      ? {
          // The game's identity, as `GameInfo.id` (the library's game of the same title).
          id: "gba:01",
          title: "Pocket Quest Advance",
          console: "Game Boy Advance",
          consoleId: "gba",
          core: "mgba",
          resumable: false,
          autosaveOnExit: false,
          stateLoadBlock: null,
          speed: { kind: "factor", value: 1 },
          quickSlot: 1,
        }
      : gameInfo,
    // `nativeVideo`: the Accelerated method in use (the screen effects can change).
    video_mode: scenario.nativeVideo ? ["native", true] : ["webview", false],
    // `fullscreen`: the window is full screen (with `pads`, TV mode turns on by itself, #30).
    is_fullscreen: !!scenario.fullscreen,
    current_slot: 1,
    first_run_show: !!scenario.firstRun,
    // `game: true`: a game opens at startup (the shell's in-game screens). The quick menu's
    // scenarios name the console (`game: "gba"`) and take `gameInfo` above.
    ...(scenario.game === true
      ? {
          startup_game: "C:/Games/Pocket Quest Advance.gba",
          open_game: {
            id: "gba:01",
            title: "Pocket Quest Advance",
            console: "Game Boy Advance",
            consoleId: "gba",
            core: "mgba",
            resumable: false,
            autosaveOnExit: true,
            stateLoadBlock: null,
            speed: { kind: "factor", value: 1 },
            quickSlot: 1,
          },
          stats: {
            running: false,
            emuFps: 59.7,
            targetFps: 59.7,
            measuredSpeed: null,
            rewindSeconds: scenario.rewind ? 42 : 0,
            speed: { kind: "factor", value: 1 },
            paused: false,
            frames: 600,
            autoSavedAt: null,
            unsaved: false,
          },
        }
      : {}),
    // The game's cheats (#287): none, or with `cheats: true` two, the second one off and with a
    // code of two lines (the quick menu's «Cheat» page). The 3DS's core takes none.
    cheats_get: {
      supported: scenario.game !== "3ds",
      formats: ["auto", "gameShark", "actionReplay", "codeBreaker"],
      cheats: scenario.cheats
        ? [
            {
              name: "Vite infinite",
              code: "02000000 00000063",
              enabled: true,
              format: "gameShark",
            },
            {
              name: "Tutti gli oggetti",
              code: "82000010 000003E7\n82000014 000003E7",
              enabled: false,
              format: "codeBreaker",
            },
          ]
        : [],
    },
    cheats_check: [],
    library_get: library,
    // «Licenze» and the engines rows of «Informazioni» (Ridisegno 25f): Rust always answers a list
    // (`about_licences`), EmuDome, the cores this build ships and the other components.
    about_licences: [
      {
        id: "emudome",
        kind: "app",
        name: "EmuDome",
        consoles: "",
        spdx: "GPL-3.0-or-later",
        version: "0.0.34",
        source: "https://github.com/",
        files: ["LICENSE"],
      },
      {
        id: "mgba",
        kind: "core",
        name: "mGBA",
        consoles: "GB, GBC, GBA",
        spdx: "MPL-2.0",
        version: "0.11-212-7a12d6d",
        source: "https://github.com/libretro/mgba",
        files: ["LICENSE"],
      },
      {
        id: "melondsds",
        kind: "core",
        name: "melonDS DS",
        consoles: "NDS",
        spdx: "GPL-3.0-or-later",
        version: "1.2.0",
        source: "https://github.com/JesseTG/melonds-ds",
        files: ["LICENSE"],
      },
      {
        id: "components",
        kind: "components",
        name: "",
        consoles: "",
        spdx: "",
        version: "",
        source: "",
        files: ["THIRD_PARTY.md"],
      },
    ],
    notifications_list: notifications,
    notifications_remove: null,
    notifications_clear_read: null,
    notifications_clear_all: null,
    // A build that cannot update itself (#44), as a dev build: no update card, no failure.
    updates_status: {
      state: { state: "unavailable" },
      checkedAt: null,
      prompt: false,
    },
    // `screenshots: true` (#85): a GBA and a DS screenshot (both screens stacked), drawn as SVG
    // so no image file is needed; «Immagine tua» picks a tall picture.
    library_screenshots: scenario.screenshots
      ? [
          {
            name: "2026-11-22_10-11-12.png",
            url: shotSvg(240, 160, "#1e5d8c", "#86c0a0"),
            takenAt: FIXED - 3600000,
            width: 240,
            height: 160,
          },
          {
            name: "2026-11-21_09-00-00.png",
            url: shotSvg(256, 384, "#2b1d4a", "#e39a5b"),
            takenAt: FIXED - day,
            width: 256,
            height: 384,
          },
        ]
      : [],
    library_pick_cover_image: {
      token: 1,
      url: shotSvg(900, 1600, "#3b2d5c", "#faa40f"),
      width: 900,
      height: 1600,
    },
    library_set_cover_image: null,
    settings_schema: rich ? rich.schema : schema,
    settings_recent: rich ? rich.recent : [],
    settings_game_overrides: [],
    settings_game_scope:
      scenario.volumeRow !== undefined
        ? {
            level: "game",
            console: scenario.game ?? "gba",
            game: `${scenario.game ?? "gba"}:0`,
          }
        : null,
    saves_summary: [],
    // `pads` (Controls) or `pad` (first run S04): one controller connected.
    gamepad_list:
      scenario.pads || scenario.pad
        ? [
            {
              id: 1,
              name: "Xbox Wireless Controller",
              family: "xbox",
              vendor: 1118,
              product: 2835,
              battery: scenario.pads ? 80 : null,
            },
          ]
        : [],
    controls_bindings: bindings,
    theme: scenario.theme ?? "dark",
    bench_active: false,
    // NDS screens (#28): `swapped`, `lid` (closed: G15) and `lidless` (a core without one) set
    // the status; the editor starts from a vertical stack and has no layout saved.
    screens_status: {
      dualScreen: scenario.game === "nds" || scenario.game === "3ds",
      // On a phone a two-screen game opens on `auto` (`screens.cycle`'s phone default).
      layout: scenario.phone ? "auto" : "vertical",
      cycle: scenario.phone
        ? ["auto", "big_small", "top_only"]
        : ["vertical", "side", "big_small", "top_only"],
      swapped: !!scenario.swapped,
      swapHold: false,
      hasCustom: false,
      lidSupported: !scenario.lidless,
      lidClosed: !!scenario.lid,
      // #134: the phone's own placement of the screens (the touch layout's, or C06's while open).
      // `phoneHeld` (#140): a touch placement saved in C06 is in use (G09 says so).
      phonePlacement: !!scenario.phoneHeld,
    },
    screens_custom: { screens: [] },
    screens_preset_custom: {
      screens: [
        { id: "top", x: 0.3125, y: 0, w: 0.375, h: 0.5 },
        { id: "bottom", x: 0.3125, y: 0.5, w: 0.375, h: 0.5 },
      ],
    },
    "plugin:app|version": "0.0.1",
    ...cloudAnswers(),
  };
  // Google Drive sync (#31). `cloud`: "in" (signed in, synced), "conflict" (one game with two
  // versions), "offline" (E07 in the status), "folder" (just signed in: the Drive folder question,
  // two folders found), "notConfigured" (a build without the Google client); anything else, or
  // none, is signed out on a build that can sign in.
  function cloudAnswers() {
    const GB = 1024 ** 3;
    const HOUR = 3600000;
    const mode = scenario.cloud ?? "out";
    // Ridisegno 23: "expired" (E08) and "full" (E09, Drive with no room left) too.
    const signedIn = [
      "in",
      "conflict",
      "offline",
      "folder",
      "expired",
      "full",
    ].includes(mode);
    const offline = { code: "cloudOffline" };
    const failure = {
      offline,
      expired: { code: "cloudAccessExpired" },
      full: {
        code: "cloudQuotaFull",
        params: { needed: 524288, available: 0 },
      },
    };
    const status = {
      configured: mode !== "notConfigured",
      supported: true,
      signedIn,
      account: signedIn ? { name: "Stefano D.", email: null } : null,
      quota: signedIn
        ? { limit: 15 * GB, usage: mode === "full" ? 15 * GB : 5.6 * GB }
        : null,
      emudomeBytes: signedIn ? 2.1 * GB : null,
      syncing: false,
      lastSync: signedIn ? FIXED - HOUR : null,
      syncedGames: signedIn ? 12 : 0,
      conflicts: mode === "conflict" ? ["nds:02"] : [],
      pending: [],
      error: failure[mode] ?? null,
      folder:
        signedIn && mode !== "folder"
          ? {
              id: "f1",
              name: "EmuDome",
              url: "https://drive.google.com/drive/folders/f1",
            }
          : null,
      chooseFolder: mode === "folder",
      opensLinks: true,
    };
    const cloudGame = (id, title, console_, size, state) => ({
      id,
      title,
      console: console_,
      size,
      state,
      here: state !== "driveOnly",
      onDrive: state !== "localOnly",
      savesOnDrive: true,
      devices: ["Galaxy A71"],
    });
    const version = (device, modified, playTime) => ({
      device,
      modified,
      playTime,
      size: 524288,
      thumb: null,
    });
    const dsState = mode === "conflict" ? "conflict" : "both";
    return {
      cloud_status: status,
      cloud_games: signedIn
        ? [
            cloudGame("gba:01", "Pocket Quest Advance", "gba", 4194304, "both"),
            cloudGame("nds:02", "Dual Screen Tales", "nds", 134217728, dsState),
            cloudGame("gb:03", "Tiny Blocks", "gb", 1048576, "localOnly"),
            cloudGame("3ds:0a", "Coral Orbit", "3ds", 1.8 * GB, "driveOnly"),
          ]
        : [],
      cloud_cancel: true,
      cloud_conflict: {
        id: "nds:02",
        title: "Dual Screen Tales",
        files: [],
        local: version(null, FIXED - 20 * 60000, 31 * 3600 + 12 * 60),
        remote: version("Galaxy A71", FIXED - day, 30 * 3600 + 48 * 60),
      },
      cloud_launch_check: { kind: "free" },
      cloud_folders: {
        defaultName: "EmuDome",
        folders: signedIn
          ? [
              {
                id: "f1",
                name: "EmuDome",
                modified: FIXED - day,
                devices: ["DESKTOP-SALOTTO"],
                current: mode !== "folder",
              },
              {
                id: "f2",
                name: "Giochi",
                modified: FIXED - HOUR,
                devices: [],
                current: false,
              },
            ]
          : [],
      },
    };
  }
  // Game details (L05, L06) with something in them: quick saves, an in-game save with backups
  // and a set-aside broken one, settings of the game's own.
  if (scenario.gameSaves) {
    answers.saves_game = {
      inGame: { size: 65536, modified: FIXED - 2 * 3600000 },
      quick: [
        {
          slot: 0,
          size: 1024,
          savedAt: FIXED - 3600000,
          thumbUrl: null,
          outdated: false,
        },
        {
          slot: 1,
          size: 1024,
          savedAt: FIXED - day,
          thumbUrl: null,
          outdated: false,
        },
        {
          slot: 2,
          size: 1024,
          savedAt: FIXED - 5 * day,
          thumbUrl: null,
          outdated: true,
        },
        { slot: 3, size: 0, savedAt: null, thumbUrl: null, outdated: false },
      ],
      backups: [
        { name: "b2", at: FIXED - day, reason: "launch", size: 65536 },
        { name: "b1", at: FIXED - 4 * day, reason: "import", size: 65536 },
      ],
      broken: ["Pocket Quest Advance.sav.broken"],
    };
  }
  if (scenario.gameOverrides) {
    answers.settings_game_overrides = [
      {
        key: "general.bgpause",
        page: "general",
        value: false,
        without: true,
        withoutLevel: "default",
      },
      {
        key: "a11y.textsize",
        page: "a11y",
        value: 120,
        without: 100,
        withoutLevel: "global",
      },
    ];
  }
  // The details' Cloud row (#190): from the sync's mode (`cloud`), or one state (`gameCloud`:
  // "synced", "pending", "conflict", "never", "signedOut", "hidden").
  {
    const mode = scenario.cloud ?? "out";
    const signedIn = ["in", "conflict", "offline"].includes(mode);
    const fallback =
      mode === "notConfigured" ? "hidden" : signedIn ? "synced" : "signedOut";
    const state = scenario.gameCloud ?? fallback;
    const at =
      { synced: FIXED - 5 * 60000, pending: FIXED - 2 * 3600000 }[state] ??
      null;
    answers.cloud_game_saves = {
      state,
      at,
      device: state === "conflict" ? "Galaxy A71" : null,
    };
  }
  const callbacks = new Map();
  /** event name -> the callback ids listening to it, for `__mockEmit`. */
  const listeners = new Map();
  let next = 1;
  window.__mockCalls = [];
  // The G06 hint shows on the first few games only (a count in localStorage): off, so two runs
  // in the same Chrome profile draw the same thing. A scenario shows it on purpose.
  try {
    localStorage.setItem("emudome.menuHintShown", "99");
  } catch {}
  // A scenario step fires a backend event (`emu://gamepad-state`, …) to the page's listeners.
  // `__mockEmit` (Controls) and `__emit` (the shell, the quick menu: `__emit('emu://menu')`)
  // are the same.
  window.__mockEmit = window.__emit = (event, payload = null) => {
    for (const id of listeners.get(event) ?? [])
      callbacks.get(id)?.({ event, id: 0, payload });
  };
  // `frame: true` (#29, the phone's layouts): the webview canvas gets a game picture, a GBA frame
  // (240 × 160, a magenta field with a lighter border) from `emu://frame`, placed where Rust's
  // `screens::compose` would put it (`screens_placements`: sized by `video.scale`, as large as
  // fits on a phone by default, in the part the inset leaves, centred or against its bottom;
  // `videoScale: "integer"` floors it as the desktop does). The fit is worked out at `frameDpr`
  // device pixels per CSS pixel (default 2.625, the Galaxy S23) as the native video does on a phone, so
  // the picture has the size it has there. `window.__lastArea` keeps the last area.
  //
  // A DS or 3DS game (`game: "nds" | "3ds"`) gets its two-screen frame instead (DS 256 × 384, 3DS
  // 400 × 480 with the touch screen centred under the top one): the top screen magenta, the touch
  // screen teal, each with a lighter border, placed as `screens::compose` places them on a phone
  // (the `auto` layout filling its room: stacked upright with the inset's `between` and
  // `apart`, side by side on its side; crates/emudome-core/src/screens.rs, its phone tests).
  // `frameConsole` (Trello #111): the console whose screens `screens_phone_start` places with no
  // game open (the C06 editor from Settings, #134); a game open places its own.
  const framed = scenario.game ?? scenario.frameConsole;
  const dual = framed === "nds" || framed === "3ds";
  const n3ds = framed === "3ds";
  const TOP = n3ds ? { w: 400, h: 240 } : { w: 256, h: 192 };
  const BOTTOM = n3ds ? { w: 320, h: 240 } : { w: 256, h: 192 };
  const FRAME = dual ? { w: TOP.w, h: TOP.h + BOTTOM.h } : { w: 240, h: 160 };
  const BOTTOM_SRC = {
    x: (TOP.w - BOTTOM.w) / 2,
    y: TOP.h,
    w: BOTTOM.w,
    h: BOTTOM.h,
  };
  const frameBytes = () => {
    const px = new Uint8ClampedArray(FRAME.w * FRAME.h * 4);
    for (let y = 0; y < FRAME.h; y++)
      for (let x = 0; x < FRAME.w; x++) {
        const lower = dual && y >= TOP.h;
        const [x0, y0, w, h] = lower
          ? [BOTTOM_SRC.x, BOTTOM_SRC.y, BOTTOM.w, BOTTOM.h]
          : [0, 0, dual ? TOP.w : FRAME.w, dual ? TOP.h : FRAME.h];
        const edge =
          x < x0 + 4 || y < y0 + 4 || x >= x0 + w - 4 || y >= y0 + h - 4;
        const colour = lower
          ? edge
            ? [200, 255, 245, 255]
            : [40, 170, 160, 255]
          : edge
            ? [255, 220, 255, 255]
            : [220, 110, 230, 255];
        px.set(colour, (y * FRAME.w + x) * 4);
      }
    return px;
  };
  const insetShares = (inset) =>
    typeof inset === "number"
      ? { left: 0, top: 0, right: 0, bottom: inset, align: "centre" }
      : inset;
  const placements = (area) => {
    window.__lastArea = area;
    const i = insetShares(area.inset);
    const axis = (a, b) => {
      const c = (v) => (Number.isFinite(v) ? Math.min(Math.max(v, 0), 0.9) : 0);
      const [s, e] = [c(a), c(b)];
      return s + e > 0.9 ? [(s * 0.9) / (s + e), (e * 0.9) / (s + e)] : [s, e];
    };
    const [l, r] = axis(i.left, i.right);
    const [t, b] = axis(i.top, i.bottom);
    const k = scenario.frameDpr ?? 2.625;
    const free = {
      x: area.width * k * l,
      y: area.height * k * t,
      w: area.width * k * (1 - l - r),
      h: area.height * k * (1 - t - b),
    };
    if (dual) return dualPlacements(area, i, free, k);
    // `video.scale` (`screens::Scale`): fit at any scale, integer floored from 1×, fill stretched.
    const fit = Math.min(free.w / FRAME.w, free.h / FRAME.h);
    const scale = videoScale === "integer" && fit >= 1 ? Math.floor(fit) : fit;
    const [w, h] =
      videoScale === "fill"
        ? [free.w, free.h]
        : [FRAME.w * scale, FRAME.h * scale];
    const y =
      i.align === "bottom" ? free.y + free.h - h : free.y + (free.h - h) / 2;
    const whole = (v) => Math.floor(v + 1e-3);
    const dst = {
      x: whole(free.x + (free.w - w) / 2) / k,
      y: whole(y) / k,
      w: w / k,
      h: h / k,
    };
    return {
      frameWidth: FRAME.w,
      frameHeight: FRAME.h,
      placements: [
        {
          id: "main",
          src: { x: 0, y: 0, w: FRAME.w, h: FRAME.h },
          dst,
          rotation: "none",
        },
      ],
    };
  };
  const dualPlacements = (area, i, free, k) => {
    const between =
      Math.min(Math.max(i.between ?? 0, 0), 0.5) * area.height * k;
    const portrait = area.height > area.width;
    const tops = { x: 0, y: 0, w: TOP.w, h: TOP.h };
    let top;
    let bottom;
    if (portrait) {
      const wide = Math.max(TOP.w, BOTTOM.w);
      const s = Math.min(
        free.w / wide,
        (free.h - between) / (TOP.h + BOTTOM.h),
      );
      const total = (TOP.h + BOTTOM.h) * s + between;
      let y0 =
        i.align === "top"
          ? free.y
          : i.align === "centre"
            ? free.y + (free.h - total) / 2
            : free.y + free.h - total;
      let room = between;
      if (i.align === "apart") {
        room += free.h - total;
        y0 = free.y;
      }
      const x0 = Math.floor(free.x + (free.w - wide * s) / 2);
      y0 = Math.floor(y0);
      top = {
        x: x0 + ((wide - TOP.w) / 2) * s,
        y: y0,
        w: TOP.w * s,
        h: TOP.h * s,
      };
      bottom = {
        x: x0 + ((wide - BOTTOM.w) / 2) * s,
        y: y0 + TOP.h * s + room,
        w: BOTTOM.w * s,
        h: BOTTOM.h * s,
      };
    } else {
      const tall = Math.max(TOP.h, BOTTOM.h);
      const s = Math.min(
        (free.w - between) / (TOP.w + BOTTOM.w),
        free.h / tall,
      );
      const total = (TOP.w + BOTTOM.w) * s + between;
      const x0 = Math.floor(free.x + (free.w - total) / 2);
      const y0 = Math.floor(
        i.align === "top"
          ? free.y
          : i.align === "centre"
            ? free.y + (free.h - tall * s) / 2
            : free.y + free.h - tall * s,
      );
      top = {
        x: x0,
        y: y0 + ((tall - TOP.h) / 2) * s,
        w: TOP.w * s,
        h: TOP.h * s,
      };
      bottom = {
        x: x0 + TOP.w * s + between,
        y: y0 + ((tall - BOTTOM.h) / 2) * s,
        w: BOTTOM.w * s,
        h: BOTTOM.h * s,
      };
    }
    const css = (r) => ({ x: r.x / k, y: r.y / k, w: r.w / k, h: r.h / k });
    window.__placements = [css(top), css(bottom)];
    return {
      frameWidth: FRAME.w,
      frameHeight: FRAME.h,
      placements: [
        { id: "top", src: tops, dst: css(top), rotation: "none" },
        { id: "bottom", src: BOTTOM_SRC, dst: css(bottom), rotation: "none" },
      ],
    };
  };
  if (scenario.frame) {
    const realFetch = window.fetch.bind(window);
    window.fetch = async (url, init) => {
      if (!String(url).includes("emu.localhost/frame"))
        return realFetch(url, init);
      if (!String(url).endsWith("since=-1")) {
        await new Promise((r) => setTimeout(r, 200));
        return new Response(null, { status: 204 });
      }
      return new Response(frameBytes(), {
        status: 200,
        headers: {
          "x-width": String(FRAME.w),
          "x-height": String(FRAME.h),
          "x-seq": "1",
        },
      });
    };
  }
  // A pointer press as a user makes it (Reka's tabs act on mousedown, not on click).
  window.__press = (el) => {
    const opts = {
      bubbles: true,
      cancelable: true,
      button: 0,
      pointerType: "mouse",
    };
    el.dispatchEvent(new PointerEvent("pointerdown", opts));
    el.dispatchEvent(new MouseEvent("mousedown", opts));
    el.focus();
    el.dispatchEvent(new PointerEvent("pointerup", opts));
    el.dispatchEvent(new MouseEvent("mouseup", opts));
    el.dispatchEvent(new MouseEvent("click", opts));
  };
  window.__TAURI_INTERNALS__ = {
    metadata: {
      currentWindow: { label: "main" },
      currentWebview: { windowLabel: "main", label: "main" },
    },
    transformCallback(cb, once) {
      const id = next++;
      callbacks.set(id, cb);
      return id;
    },
    unregisterCallback(id) {
      callbacks.delete(id);
    },
    convertFileSrc(path, protocol = "asset") {
      return `http://${protocol}.localhost/${encodeURIComponent(path)}`;
    },
    async invoke(cmd, args) {
      window.__mockCalls.push(cmd);
      // A command still running (its loader on screen): `pending` names the ones never answered.
      if (scenario.pending?.includes(cmd)) return new Promise(() => {});
      if (cmd === "plugin:event|listen") {
        const ids = listeners.get(args.event) ?? [];
        listeners.set(args.event, [...ids, args.handler]);
        // The input display is sent its state once it asks (#242).
        if (args.event === "emu://input-display" && scenario.inputDisplay)
          setTimeout(
            () => window.__emit("emu://input-display", scenario.inputDisplay),
            30,
          );
        return next++;
      }
      if (cmd === "list_slots") return listSlots(args.count);
      // A cheat switched, added or removed: saved as sent, so the page opened again reads it.
      if (cmd === "cheats_set") {
        answers.cheats_get.cheats = JSON.parse(JSON.stringify(args.list));
        return args.list;
      }
      // A settings preset (E12's «Prestazioni massime»): it would turn the smoothing off.
      if (cmd === "settings_preset_plan" || cmd === "settings_preset_apply")
        return [{ key: "video.filter", from: "light", to: "none" }];
      if (cmd === "save_state")
        setTimeout(
          () =>
            window.__emit("emu://session", {
              type: "stateSaved",
              slot: args.slot,
            }),
          50,
        );
      if (cmd === "plugin:event|unlisten") return null;
      // The library's Lista / Griglia (#29) reads back what it wrote.
      if (cmd === "settings_set" && args.key === "library.view")
        values["library.view"] = args.value;
      // `qmRows` (#475): a quick menu change «in prova» is kept and told, as Rust does.
      if (cmd === "settings_set" && scenario.qmRows) {
        if (args.scope?.level === "session") trial[args.key] = args.value;
        else values[args.key] = args.value;
        const level = args.scope?.level ?? "global";
        setTimeout(
          () => window.__emit("settings://changed", { key: args.key, level }),
          10,
        );
        return null;
      }
      if (cmd === "settings_page")
        return rich ? rich.rowsAt(args.page, args.scope) : rows(args.page);
      if (cmd === "library_scan") return null;
      // «Elimina tutte» (#470): the list empties, as Rust's `notifications://changed` says.
      if (cmd === "notifications_clear_all") {
        answers.notifications_list = [];
        setTimeout(() => window.__emit("notifications://changed", []), 30);
        return null;
      }
      if (cmd === "screens_placements")
        // No game picture: nothing to place (never null: Rust always answers placements).
        return scenario.frame
          ? placements(args.area)
          : { frameWidth: 0, frameHeight: 0, placements: [] };
      // C06 (#134): where the editor starts the screens, as Rust's `screens_phone_start`: where
      // the open game shows its screens (its layout now, `ScreenSession::phone_start`), else where
      // `frameConsole`'s would go, in the area with its inset, as fractions of the whole window.
      // The mock's game is never cycled and its pictures never move when `swapped`, so both are
      // its placements.
      if (cmd === "screens_phone_start") {
        const { width, height } = args.area;
        if (!(width > 0 && height > 0)) return [];
        return placements(args.area).placements.map(({ id, dst }) => ({
          id,
          x: dst.x / width,
          y: dst.y / height,
          w: dst.w / width,
          h: dst.h / height,
        }));
      }
      // C09's «Parti da» «Affiancati» (#156): the two screens side by side in the middle band;
      // the other layouts one above the other (the static answer).
      if (cmd === "screens_preset_custom" && args.layout === "side")
        return {
          screens: [
            { id: "top", x: 0, y: 0.3, w: 0.5, h: 0.4 },
            { id: "bottom", x: 0.5, y: 0.3, w: 0.5, h: 0.4 },
          ],
        };
      // The phone's own placement sent (the touch layer's, or C06's while open) with the inset it
      // is fitted in: the status says it is in use while it holds screens.
      if (cmd === "screens_set_phone") {
        window.__phonePlacement = args.screens;
        window.__videoInset = { inset: args.inset };
        return {
          ...answers.screens_status,
          phonePlacement: args.screens.length > 0,
        };
      }
      // A game open (`game`): its stats (#124: a null answer read as a stats object threw in
      // gameFlow.ts). Not `running`, so the frame count that never moves is no hang (E11).
      // `unsaved: true`: running with progress not in a quick save, so «Chiudi il gioco» asks
      // «Chiudere senza salvare?» (no hang either while the quick menu is open).
      if (cmd === "stats" && !("stats" in answers))
        return {
          running: !!scenario.unsaved,
          emuFps: 59.7,
          targetFps: 59.7,
          measuredSpeed: null,
          rewindSeconds: scenario.rewind ? 42 : 0,
          speed: { kind: "factor", value: 1 },
          paused: false,
          frames: 600,
          autoSavedAt: null,
          unsaved: !!scenario.unsaved,
        };
      if (cmd === "set_video_inset") window.__videoInset = args;
      // The touch controls (#29): a console's controls as `ControlId::of`, no layout saved
      // unless the scenario gives one (`touchSaved`: a landscape layout).
      if (cmd === "touch_layouts") {
        const of = {
          gb: ["dpad", "b", "a", "select", "start", "menu"],
          gbc: ["dpad", "b", "a", "select", "start", "menu"],
          gba: ["l", "r", "dpad", "b", "a", "select", "start", "menu"],
          nds: [
            "l",
            "r",
            "dpad",
            "y",
            "x",
            "b",
            "a",
            "select",
            "start",
            "menu",
          ],
          "3ds": [
            "l",
            "r",
            "circlePad",
            "dpad",
            "y",
            "x",
            "b",
            "a",
            "select",
            "start",
            "menu",
            "zl",
            "zr",
            "cStick",
          ],
        }[args.console];
        return {
          available: of,
          buttons: of.filter(
            (id) => !["dpad", "circlePad", "cStick", "menu"].includes(id),
          ),
          portrait: { controls: [] },
          landscape: { controls: scenario.touchSaved ?? [] },
          sizeMin: 50,
          sizeMax: 200,
          opacityMin: 20,
          opacityMax: 100,
        };
      }
      // The shell asks both at start (useShellEvents.ts): nothing moving, nothing broken.
      if (cmd === "saves_migration_status")
        return { running: false, problem: null };
      if (cmd === "diagnostics") return [];
      // EmuDome's own update: nothing to say (no X06 card).
      if (cmd === "updates_status")
        return scenario.update
          ? {
              state: { state: "ready", version: "0.0.12" },
              checkedAt: null,
              prompt: true,
              store: false,
            }
          : { state: { state: "idle" }, checkedAt: null, prompt: false };
      // E13 (#29): the data folder's room; `storage: "low"` leaves 380 MB of 128 GB.
      if (cmd === "storage_status")
        return scenario.storage === "low"
          ? { free: 380 * 1024 * 1024, total: 128 * 1024 ** 3, low: true }
          : { free: 40 * 1024 ** 3, total: 128 * 1024 ** 3, low: false };
      // «Gestisci lo spazio» (#29): two games EmuDome downloaded that Drive has with `cloud: "in"`
      // («Coral Orbit», «Dual Screen Tales»), one it downloaded that Drive has not, two in the
      // user's folders (openable on the desktop), quick saves, screenshots and temporary files.
      // Every deletion answers as if it went.
      if (cmd.startsWith("storage_")) {
        const GiB = 1024 ** 3;
        const MiB = 1024 ** 2;
        const desk =
          (scenario.device ?? (scenario.phone ? "phone" : "desktop")) !==
          "phone";
        const free = scenario.storage === "low" ? 380 * MiB : 40 * GiB;
        const own = { games: 3.3 * GiB, quick: 3.1 * GiB, other: 2.4 * GiB };
        const app = { kind: "app" };
        const game = (id, title, console_, size, location) => ({
          id,
          title,
          console: console_,
          size,
          location,
        });
        const storage = {
          storage_breakdown: {
            free,
            total: 128 * GiB,
            gamesBytes: own.games,
            quickBytes: own.quick,
            otherBytes: own.other,
            otherAppsBytes:
              128 * GiB - free - own.games - own.quick - own.other,
            games: [
              game("3ds:0a", "Coral Orbit", "3ds", 1.8 * GiB, app),
              game("nds:02", "Dual Screen Tales", "nds", 1.2 * GiB, app),
              game("gba:01", "Pocket Quest Advance", "gba", 256 * MiB, {
                kind: "folder",
                name: desk ? "Games" : "Download",
                openable: desk,
              }),
              game("gba:05", "Star Pilot", "gba", 64 * MiB, {
                kind: "folder",
                name: null,
                openable: false,
              }),
              game("gb:03", "Tiny Blocks", "gb", 1 * MiB, app),
            ],
            quickSlots: 46,
            quickGames: 12,
            screenshotBytes: 420 * MiB,
            screenshotCount: 318,
            screenshotGames: [
              { id: "gba:01", count: 2 },
              { id: "nds:02", count: 2 },
            ],
            tempBytes: 1.9 * GiB,
          },
          storage_quick_saves: [
            {
              id: "nds:02",
              slots: [
                { slot: 0, size: 12 * MiB, savedAt: FIXED - 3600000 },
                { slot: 1, size: 12 * MiB, savedAt: FIXED - 2 * day },
                { slot: 2, size: 11 * MiB, savedAt: FIXED - 9 * day },
              ],
            },
            {
              id: "gba:01",
              slots: [
                { slot: 0, size: 450 * 1024, savedAt: FIXED - day },
                { slot: 3, size: 448 * 1024, savedAt: null },
              ],
            },
          ],
          storage_delete_quick: (args.picked ?? []).length,
          storage_delete_screenshots: (args.names ?? []).length,
          storage_clear_temp: 1.9 * GiB,
          storage_remove_game: 1.2 * GiB,
          storage_open_folder: null,
        };
        if (cmd in storage) return JSON.parse(JSON.stringify(storage[cmd]));
      }
      // Android's back at the shell's root (#29): the app went to the background.
      if (cmd === "leave_to_background") return true;
      if (scenario.saves && cmd.startsWith("saves_")) {
        const a = savesAnswer(cmd, args);
        if (a !== undefined) return JSON.parse(JSON.stringify(a));
      }
      // A document's display name, as the provider tells it (no extension): `android`.
      if (cmd === "game_file_title" && scenario.android)
        return (
          window.__mockAllGames.find((g) => g.path === args.path)?.title ?? null
        );
      // The keyboard's remap (E05, «Tastiera»): key codes, as Rust sends them, not a pad's positions.
      if (cmd === "controls_bindings" && args.family === "keyboard")
        return {
          ...JSON.parse(JSON.stringify(bindings)),
          remap: keyboardRemap,
        };
      // «Scollega» and its «Annulla» (#471): the folder leaves and comes back at its place, as
      // Rust says it.
      if (cmd === "library_remove_folder" || cmd === "library_restore_folder") {
        const lib = window.__mockLibrary;
        if (cmd === "library_remove_folder") {
          const at = lib.folders.findIndex((f) => f.path === args.path);
          window.__mockUnlinked = { folder: lib.folders[at], at };
          lib.folders = lib.folders.filter((f) => f.path !== args.path);
        } else if (window.__mockUnlinked) {
          const { folder, at } = window.__mockUnlinked;
          lib.folders = [...lib.folders];
          lib.folders.splice(Math.min(at, lib.folders.length), 0, folder);
        }
        setTimeout(() =>
          window.__emit("library://changed", {
            kind: "all",
            library: JSON.parse(JSON.stringify(lib)),
          }),
        );
        return null;
      }
      if (cmd in answers) return JSON.parse(JSON.stringify(answers[cmd]));
      return null;
    },
  };
  window.__TAURI_EVENT_PLUGIN_INTERNALS__ = { unregisterListener() {} };
})();
