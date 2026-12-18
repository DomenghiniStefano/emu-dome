// C02's table at the level being edited: «Tutti i giochi», «Giochi <console>» or «Solo questo
// gioco» (the game opened from its details, else the one open, else the last played console),
// the rows resolved there (`emu.controls.bindings`), and `pad.remap` as stored or inherited
// there, the list every change starts from. Read again when the level or a `pad.*` setting
// changes.
import { computed, onMounted, ref, watch } from 'vue'
import { emu, type ConsoleId, type PadFamily, type RemapRow, type SettingsScope } from '@/emu'
import { remapList, remapWithout } from '@/lib/controls'
import type { GameFocus } from '@/lib/gameDetails'
import type { ErrorSink } from '@/i18n/labels'
import { library } from '@/lib/library'
import { scopeConsoles } from '@/components/settings/settingsPage'
import { readSetting } from '@/lib/settingsModel'
import { settingsUnder, useSettingsChanged } from '@/composables/useSettingsChanged'
import {
  RemapLevel,
  lastPlayedConsole,
  levelScope,
  remapLevels,
  type RemapLevel as Level,
} from './levels'
import type { BindingChanges } from './remapTable'

export function useRemapLevel(options: {
  family: () => PadFamily
  /** Opened from a game's details (L07): its «Solo questo gioco», chosen on arrival. */
  game: () => GameFocus | null | undefined
  onError: ErrorSink
}) {
  const level = ref<Level>(RemapLevel.Global)
  const contextConsole = ref<ConsoleId | null>(null)
  const gameScope = ref<SettingsScope | null>(null)

  async function findContext() {
    const game = options.game()
    if (game) {
      gameScope.value = game.scope
      contextConsole.value = game.scope.console
      level.value = RemapLevel.Game
      return
    }
    gameScope.value = await emu.settings.gameScope().catch(() => null)
    const open = gameScope.value
    contextConsole.value =
      open && open.level === 'game' ? open.console : lastPlayedConsole(library.games)
  }
  const levels = computed(() => remapLevels(contextConsole.value, gameScope.value))
  /** The ScopeBar's consoles (Ridisegno 22): those with games, and the one in context. */
  const consoles = computed(() => scopeConsoles(library.games, [contextConsole.value]))
  /** A console chosen in the ScopeBar: its level too. */
  function pickConsole(id: string) {
    const c = consoles.value.find(x => x === id)
    if (!c) return
    contextConsole.value = c
    level.value = RemapLevel.Console
  }
  const scope = computed(() => levelScope(level.value, contextConsole.value, gameScope.value))

  const rows = ref<RemapRow[]>([])
  /** `pad.remap` as stored or inherited at this level. */
  const stored = ref<string[]>([])
  /** Whether this level has a `pad.remap` of its own. */
  const storedHere = ref(false)

  async function load() {
    try {
      const [b, row] = await Promise.all([
        emu.controls.bindings(options.family(), scope.value),
        readSetting('pad.remap', scope.value),
      ])
      rows.value = b.remap
      stored.value = Array.isArray(row?.value) ? row.value : []
      storedHere.value = row?.source === scope.value.level
    } catch (e) {
      options.onError(e)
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
      if (list.length === 0 && level.value === RemapLevel.Global && storedHere.value)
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
    contextConsole,
    consoles,
    pickConsole,
    levels,
    gameScope,
    rows,
    change,
    restoreDefaults,
  }
}
