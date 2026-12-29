// What the grid shows: one tile per family of regional versions (#102, its shown version, or one
// on this device when that is only on Drive), then
// L03's «Mostra» switches and the console chips over the library, in the chosen order. The console
// chips turn on and off together (Kit «Chip»: none on means every console); a chip whose console
// left the list (filters, removal) is let go.
import { computed, reactive, ref, watch, type Ref } from 'vue'
import type { ConsoleId, LibraryGame } from '@/emu'
import { oneTilePerFamily } from '@/lib/families'
import { library, libraryFamilies } from '@/lib/library'
import { SHOW_KEYS, shown, sorted, type ShowKey, type Sort } from './librarySort'
import { consoleChips, ofConsole } from './libraryView'

/** The games only on Drive as tiles (driveGames.ts), mixed in with the others in the grid
 * (`mixed`), else listed apart (`remote`): the switches and chips narrow both. */
export function useLibraryFilters(
  sort: Ref<Sort>,
  drive: Readonly<Ref<LibraryGame[]>> = ref([]),
  mixed: Readonly<Ref<boolean>> = ref(false),
) {
  const show = reactive<Record<ShowKey, boolean>>({
    favourites: false,
    unplayed: false,
    here: false,
    hidden: false,
  })
  /** The consoles whose chip is on. */
  const consoles = ref<ConsoleId[]>([])

  const driveIds = computed(() => new Set(drive.value.map(g => g.id)))
  // The tile is chosen among the versions on this device: a family whose shown one is only on
  // Drive keeps it.
  const local = computed(() =>
    oneTilePerFamily(
      library.games.filter(g => !driveIds.value.has(g.id)),
      libraryFamilies.value,
    ),
  )
  /** The Drive-only games, one per family, none of a family that has its tile here. */
  const apart = computed(() => {
    const { byGame } = libraryFamilies.value
    const here = new Set(local.value.flatMap(g => byGame.get(g.id) ?? []))
    const rest = drive.value.filter(g => {
      const f = byGame.get(g.id)
      return !f || !here.has(f)
    })
    return oneTilePerFamily(rest, libraryFamilies.value)
  })
  /** «Solo quelli su questo…» leaves every Drive-only game out. */
  const away = computed(() => (show.here ? [] : shown(apart.value, show)))
  const base = computed(() => [...shown(local.value, show), ...(mixed.value ? away.value : [])])
  const chips = computed(() => consoleChips(base.value))
  watch(chips, list => {
    const kept = consoles.value.filter(c => list.some(chip => chip.id === c))
    if (kept.length !== consoles.value.length) consoles.value = kept
  })
  const games = computed(() => sorted(ofConsole(base.value, consoles.value), sort.value))

  /** The Drive-only games listed apart (none when `mixed`). */
  const remote = computed(() => (mixed.value ? [] : ofConsole(away.value, consoles.value)))

  /** Any switch or chip narrowing the grid: «Togli i filtri» is offered. */
  const filtering = computed(() => consoles.value.length > 0 || SHOW_KEYS.some(k => show[k]))

  /** A console chip pressed: on, or off again. */
  function setConsole(c: ConsoleId, on: boolean) {
    consoles.value = on ? [...consoles.value, c] : consoles.value.filter(x => x !== c)
  }
  function toggleShow(k: ShowKey) {
    show[k] = !show[k]
  }
  function clearShow() {
    for (const k of SHOW_KEYS) show[k] = false
  }
  /** «Togli i filtri» under «Nessun gioco corrisponde…»: the switches and the console chips. */
  function clearFilters() {
    clearShow()
    consoles.value = []
  }

  return {
    show,
    consoles,
    chips,
    games,
    remote,
    filtering,
    setConsole,
    toggleShow,
    clearShow,
    clearFilters,
  }
}
