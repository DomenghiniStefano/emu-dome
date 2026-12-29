// The words the design system's components say on their own («Cancella» in a search, a
// CaptureField's «Premi un tasto»). The design system imports no i18n (its boundary, README «The
// boundary»), so the app hands them in once, at its mount (main.ts, from i18n's `ds.*` texts):
// `app.provide(DS_TEXTS, () => texts)`, a getter so a change of language reaches every component.
// A component reads them with `useDsTexts()`; one mounted without them is a wiring mistake, and
// says so.
import type { ComputedRef, InjectionKey } from 'vue'
import { computed, inject } from 'vue'

export interface DsTexts {
  /** A search's «Cancella» (Input, InputType.Search). */
  inputClear: string
  /** A step field's ‹ and › (InputAction): the previous and the next value. */
  inputPrevious: string
  inputNext: string
  /** A CaptureField with no key: «Nessun tasto». */
  captureEmpty: string
  /** A CaptureField listening: «Premi un tasto». */
  captureListening: string
  captureListeningPad: string
  /** The Button beside a CaptureField that holds a key: «Cambia». */
  captureChange: string
  /** The help under a CaptureField listening: Esc held on the keyboard, «Home per annullare» on
   * the controller (the button's name in `{key}`, BindingRow's `cancelKey`). */
  captureCancelKeyboard: string
  captureCancelController: string
  /* Ridisegno 05: the overlays. */
  /** The × of a Dialog on the desktop, of a Snackbar that stays, of a Banner: «Chiudi». */
  close: string
  /** A BannerStack's «N altri avvisi» for `n` notices not shown. */
  bannersMore: (n: number) => string
  // Ridisegno 08: the controls' words.
  /** A setting row changed from its default: «Modificato», and its «Ripristina» (BindingRow). */
  settingModified: string
  settingReset: string
  /** «Ripristina»'s accessible name, the row's name in `{name}`: «Ripristina: B». */
  settingResetName: string
  /** A BindingHead's pairs: «Nel gioco · Sul controller» (or «Sulla tastiera»), «Azione · Tasto». */
  bindHeadGame: string
  bindHeadController: string
  bindHeadKeyboard: string
  bindHeadAction: string
  bindHeadKey: string
  /** The one announcement while a BindingRow listens: «In ascolto: premi un tasto». */
  bindListening: string
  /** The choices for a key another row uses: «Sposta qui», «Scambia i tasti», «Annulla». */
  bindMove: string
  bindSwap: string
  bindCancel: string
  /** A row not there yet («Prossimamente»), one for DS and 3DS only («Solo DS e 3DS»). */
  bindSoon: string
  bindDsOnly: string
  /** A key the keyboard alone has, read and never changed: «solo da tastiera». */
  bindKeyboardOnly: string
  /** TesterCard: its title «Prova i pulsanti», «Nessun pulsante premuto», the last press
   * («Ultimo pulsante premuto: {button} · nel gioco: {action}», `{action}` «niente» when it does
   * nothing) and the way out with a controller («Premi {key} per uscire dalla prova»). The
   * `{…}` stay in the text: the card puts the names there. */
  testerTitle: string
  testerIdle: string
  testerLast: string
  testerNothing: string
  testerExit: string
  /** TouchControls: the quick menu's button, the one touch control a screen reader reaches. */
  padMenu: string
  // Ridisegno 07: SettingRow and ScopeBar. A row not there yet says `bindSoon` («Prossimamente»).
  /** Where an inherited value comes from: «Come in «{level}»». */
  settingInherited: string
  /** Back to the first level above with a value: «Usa il valore di «{level}»», and its accessible
   * name with the row's («Usa il valore di «{level}»: {name}»). */
  settingUseLevel: string
  settingUseLevelName: string
  /** An ordered choice: «Modifica l'elenco», the Dialog's line, each item's «…» («Altre azioni:
   * {name}») and its two moves («Sposta su», «Sposta giù»). */
  orderEdit: string
  orderHint: string
  orderMore: string
  orderUp: string
  orderDown: string
  /** ScopeBar: «Stai cambiando le impostazioni di», «Solo le modificate», the row with no levels
   * («Valgono per tutta l'app.»), the console's Select («Console: {name}»). */
  scopeAppWide: string
  scopeConsole: string
  // Ridisegno 11: the patterns (AppShell, GameHud, CommandPalette).
  /** GameHud: «In pausa»; the quick menu's hint «{keys} per il menu rapido», its keys joined by
   * «o» (`hudOr`). */
  hudPaused: string
  hudHint: string
  hudOr: string
  /** CommandPalette: the dialog's name «Cerca», the field's «Cerca giochi, azioni e impostazioni»,
   * the list's «Risultati», its groups, «Chiudi la ricerca» (the phone's back), the keys' bar
   * «Tasti» with «Invio» (the key's name), «Apri» and the shared `close`; no results «Nessun
   * risultato per {query}. Cerca…» (`{query}` stays: the palette puts it in bold); the count
   * announced after typing. */
  paletteLabel: string
  palettePlaceholder: string
  paletteResults: string
  paletteGames: string
  paletteActions: string
  paletteSettings: string
  paletteCloseSearch: string
  paletteKeys: string
  paletteEnter: string
  paletteOpen: string
  paletteEmpty: string
  paletteCount: (n: number) => string
  // Ridisegno 10: the quick menu's and the saves' words.
  /** A slot that holds nothing, in place of when it was saved: «Vuoto». */
  slotEmpty: string
  // Ridisegno 2 · 04: the slot list and row (DS.md §4 «SlotTile · SlotRow · SlotStrip»).
  /** A game's slot row, the whole row's name: «Apri {name}, {when}» («Apri Slot 1, ieri, 13:15»). */
  slotOpen: string
  /** Its ▷: «Gioca da qui: {name}». */
  slotPlayHere: string
  /** Under the game's 3 newest slots: «Mostra un altro» / «Mostra altri {n}»; open «Mostra meno». */
  slotShowMore: (n: number) => string
  slotShowLess: string
  /** A free slot in the quick menu's strip: «Libero». */
  slotFree: string
  /** «Continua a giocare»'s arrows on the computer: «Scorri indietro», «Scorri avanti». */
  carouselBack: string
  carouselForward: string
  /** A quick setting's ‹ and ›, the setting's name in `{name}`: «Valore precedente: {name}». */
  qsetPrevious: string
  qsetNext: string
  /** A quick setting changed and not saved yet: «In prova». */
  qsetTrial: string
  /** A save conflict: «Più recente» on the newer side, «Tieni questa» and its accessible name with
   * the side's («Tieni questa: {name}»). */
  conflictNewest: string
  conflictKeep: string
  conflictKeepName: string
  /** A quick-menu level's «Riprendi» and its accessible name «Riprendi il gioco». */
  qmResume: string
  qmResumeName: string
  // Ridisegno 09: the games' components. A game's «…» says `orderMore` («Altre azioni: {name}»).
  /** «Gioca», «Riprendi», and with the game's name («Gioca: {name}», «Riprendi: {name}»). */
  gamePlay: string
  gameResume: string
  gamePlayName: string
  gameResumeName: string
  /** A cover tile's link: «Apri i dettagli di {name}»; its Menu's name: «Azioni sul gioco». */
  gameOpen: string
  gameActions: string
  /** «3 versioni» for `n` regional versions of one game. */
  gameVersions: (n: number) => string
  /** A game only on Google Drive: «Su Google Drive · {size}». */
  gameRemote: string
  /** On a Drive-only game's cover: «Su Google Drive». */
  gameRemoteBadge: string
  /** Why a game cannot be reached: its folder («Cartella non raggiungibile»), its file (what to do). */
  gameFolderMissing: string
  gameFileMissing: string
  /** A continue card's link («{name}: apri la scheda del gioco») and where it resumes («Riparte da:
   * {from}»). */
  continueOpen: string
  continueFrom: string
  /** The details head: the favourites, «Altre azioni». */
  heroFavAdd: string
  heroFavRemove: string
  heroMore: string
  /** A game whose save could not be read and was moved aside: «Messo da parte». */
  savesSetAside: string
  // Ridisegno 27: the search's near misses' group «Forse cercavi» (frame r13-x02).
  paletteSuggestions: string
  /** Under «Nessun risultato per «…»» (now its own bold line, frame r13-x02): what can be searched. */
  paletteEmptyHint: string
  // UX stream 4: a two-screen shortcut that acts on the Nintendo DS alone (the microphone): «Solo DS».
  bindNdsOnly: string
  // Ridisegno 2 · 02: the shell, the navigation, the containers and the outcomes.
  /** An inner page's way back (`ed-appbar__back`): «Indietro». */
  appbarBack: string
  /** The Cloud's state (CloudStatus): its accessible name «Cloud: {state}», the state's words in it
   * (`cloudState`, «sincronizzato»), and TV's label (`cloudLabel`, «Sincronizzato»). */
  cloudName: string
  cloudState: CloudTexts
  cloudLabel: CloudTexts
  /** A section with things waiting (Navigation's badge): «{name}: {n} da leggere». */
  navBadgeName: string
  /** The full-screen Dialog's × on the phone (`ed-dialog--fullscreen`): «Annulla». */
  dialogCancel: string
  /** A Banner's × (`ed-banner__close`): «Chiudi l’avviso». */
  bannerClose: string
  // Ridisegno 2 · 03: a row that opens a page (`ed-setting__go`, its page's name in `{page}`):
  // «Cambia in {page}» as its tooltip, «{name}: cambia in {page}» as its name.
  settingGo: string
  settingGoName: string
  // Ridisegno 2 · 03: a notice of the notification centre (`ed-item--notice`): «Da leggere · »
  // before its time for a screen reader, and its two buttons (the notice's title and time in
  // `{name}` for their names).
  noticeUnread: string
  noticeRead: string
  noticeReadName: string
  noticeDelete: string
  noticeDeleteName: string
  // Ridisegno 2 · 03: the package's ScopeBar. «Valgono per», its voices («Tutti i giochi», «Un
  // gioco»; a chosen game's name in `{name}`: «Gioco: {name}», the console's `scopeConsole`), what
  // a second press does, said to a screen reader, the filter, and its pickers' names.
  scopeFor: string
  scopeAll: string
  scopeGame: string
  scopeGameName: string
  scopeConsoleAgain: string
  scopeGameOpens: string
  scopeGameAgain: string
  scopeShowChanged: string
  scopeConsoles: string
  scopeGamePick: string
  scopeGamePickText: string
  // Ridisegno 2 · 03: SpeedSlider: «Velocità», the three modes, and a range knob's name («Velocità
  // di {mode}»).
  speedLabel: string
  speedSlow: string
  speedNormal: string
  speedFast: string
  speedOf: string
  // Ridisegno 2 · 03: a category's count of changed settings, shown («2 modificate») and read
  // («2 impostazioni modificate»).
  modCount: (n: number) => string
  modCountName: (n: number) => string
  // Ridisegno 2 · 14: the phone's search field says less than its name (a13-000: «Cerca giochi e
  // impostazioni», named «Cerca giochi, azioni e impostazioni», `palettePlaceholder`).
  palettePlaceholderTouch: string
  // Ridisegno 2 · 10: the quick menu sheet's handle («Allarga il menu» / «Riduci il menu») and the
  // cue over its base («Tira su per vedere tutto» on the sheet, «Altre voci sotto»).
  qmExpand: string
  qmCollapse: string
  qmPullUp: string
  qmMoreBelow: string
  /** The quick menu's button over the game (`ed-menu-btn`): «Apri il menu rapido». */
  qmOpen: string
}

/** One text per state of the Cloud (CloudStatus' `CloudState`). */
export interface CloudTexts {
  ok: string
  sync: string
  offline: string
  attention: string
}

export const DS_TEXTS: InjectionKey<() => DsTexts> = Symbol('ds-texts')

/** The texts the app provided, kept current with its language. */
export function useDsTexts(): ComputedRef<DsTexts> {
  const texts = inject(DS_TEXTS, null)
  if (!texts) throw new Error('The design system texts are not provided (DS_TEXTS, main.ts).')
  return computed(texts)
}
