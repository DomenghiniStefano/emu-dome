// C02's table at the voice of «Valgono per» being edited (the package's ScopeBar): «Tutti i
// giochi», a console (the one in context: the game's, else the one open, else the last played,
// else the first with games) or «Un gioco» (the game opened from its details, else the one open,
// else the one chosen in the bar's picker), the rows resolved there (`emu.controls.bindings`), and
// `pad.remap` as stored or inherited there, the list every change starts from. Read again when
// the voice or a `pad.*` setting changes.
import { computed, onMounted, ref, watch } from 'vue'
import {
  emu,
  type ConsoleId,
  type LibraryGame,
  type PadFamily,
  type RemapRow,
  type SettingsScope,
} from '@/emu'
import { remapList, remapWithout } from '@/lib/controls'
import { reportError } from '@/lib/errors'
import { gameScopeOf, type GameFocus } from '@/lib/gameDetails'
import type { ErrorSink } from '@/i18n/labels'
import { latest } from '@/lib/latest'
import { library } from '@/lib/library'
import { scopeConsoles } from '@/components/settings/settingsPage'
import { readSetting } from '@/lib/settingsModel'
import { settingsUnder, useSettingsChanged } from '@/composables/useSettingsChanged'
import { ScopeKind } from '@/design-system/components/scope-bar'
import { lastPlayedConsole, levelScope } from './levels'
import type { BindingChanges } from './remapTable'

export function useRemapLevel(options: {
  family: () => PadFamily
  /** Opened from a game's details (L07): its «Un gioco», chosen on arrival. */
  game: () => GameFocus | null | undefined
  onError: ErrorSink
}) {
  const level = ref<ScopeKind>(ScopeKind.All)
  const contextConsole = ref<ConsoleId | null>(null)
  const gameScope = ref<SettingsScope | null>(null)
  /** The game's name on «Un gioco»; none until a game is known. */
  const gameTitle = ref<string | undefined>(undefined)

  function setGame(scope: SettingsScope & { level: 'game' }, title: string) {
    gameScope.value = scope
    gameTitle.value = title
    contextConsole.value = scope.console
  }
  async function findContext() {
    const game = options.game()
    if (game) {
      setGame(game.scope, game.title)
      level.value = ScopeKind.Game
      return
    }
    const open = await emu.settings.gameScope().catch((e: unknown) => {
      reportError(e)
      return null
    })
    const openGame =
      open && open.level === 'game' ? library.games.find(g => g.id === open.game) : undefined
    if (open && open.level === 'game' && openGame) setGame(open, openGame.title)
    else contextConsole.value = lastPlayedConsole(library.games)
  }
  /** The bar's consoles: those with games, and the one in context. */
  const consoles = computed(() => scopeConsoles(library.games, [contextConsole.value]))
  /** The bar's voices: a console with one to show, a game with games to choose from. */
  const kinds = computed(() => [
    ScopeKind.All,
    ...(consoles.value.length > 0 ? [ScopeKind.Console] : []),
    ...(library.games.length > 0 || gameTitle.value !== undefined ? [ScopeKind.Game] : []),
  ])
  /** A voice chosen in the bar; the console's needs one in context. «Un gioco» puts the console
   * back on the game's (the bar keeps `console` on the game's, ScopeBar's header). */
  function setLevel(k: ScopeKind) {
    if (k === ScopeKind.Game && gameScope.value?.level === 'game')
      contextConsole.value = gameScope.value.console
    if (k === ScopeKind.Console && !contextConsole.value)
      contextConsole.value = consoles.value[0] ?? null
    level.value = k
  }
  /** A console chosen in the bar's picker: its voice too. */
  function pickConsole(id: string) {
    const c = consoles.value.find(x => x === id)
    if (!c) return
    contextConsole.value = c
    level.value = ScopeKind.Console
  }
  /** A game chosen in the bar's picker: its voice too. */
  function pickGame(g: LibraryGame) {
    setGame(gameScopeOf(g), g.title)
    level.value = ScopeKind.Game
  }
  const scope = computed(() => levelScope(level.value, contextConsole.value, gameScope.value))

  const rows = ref<RemapRow[]>([])
  /** `pad.remap` as stored or inherited at this level. */
  const stored = ref<string[]>([])
  /** Whether this level has a `pad.remap` of its own. */
  const storedHere = ref(false)

  // Rule 7: an answer for another voice (L2 / R2 steps quickly) is dropped, so a write never
  // starts from another level's `stored` list.
  const requests = latest()
  async function load() {
    const fresh = requests.next()
    try {
      const [b, row] = await Promise.all([
        emu.controls.bindings(options.family(), scope.value),
        readSetting('pad.remap', scope.value),
      ])
      if (!fresh()) return
      rows.value = b.remap
      stored.value = Array.isArray(row?.value) ? row.value : []
      storedHere.value = row?.source === scope.value.level
    } catch (e) {
      if (fresh()) options.onError(e)
    }
  }
  watch(scope, () => void load(), { deep: true })
  onMounted(async () => {
    await findContext()
    await load()
  })
  useSettingsChanged(settingsUnder('pad.'), () => void load())

  async function write(list: string[]) {
    try {
      if (list.length === 0 && level.value === ScopeKind.All && storedHere.value)
        await emu.settings.reset('pad.remap', scope.value)
      else await emu.settings.set('pad.remap', scope.value, list)
    } catch (e) {
      options.onError(e)
    }
  }

  /** Writes these rows' new sources at this level. */
  const change = (changes: BindingChanges<RemapRow['button'], string>) =>
    write(remapList(stored.value, options.family(), rows.value, changes))
  /** «Ripristina i predefiniti»: this family's overrides gone from this level. */
  const restoreDefaults = () => write(remapWithout(stored.value, options.family()))

  return {
    level,
    setLevel,
    contextConsole,
    consoles,
    kinds,
    gameTitle,
    pickConsole,
    pickGame,
    rows,
    change,
    restoreDefaults,
  }
}
