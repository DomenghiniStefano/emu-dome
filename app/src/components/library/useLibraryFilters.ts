// What the grid shows: one tile per family of regional versions (#102, its shown version), then
// L03's «Mostra» switches and the console chips over the library, in the chosen order. The console
// chips turn on and off together (Kit «Chip»: none on means every console); a chip whose console
// left the list (filters, removal) is let go.
import { computed, reactive, ref, watch, type Ref } from 'vue'
import type { ConsoleId } from '@/emu'
import { oneTilePerFamily } from '@/lib/families'
import { library, libraryFamilies } from '@/lib/library'
import { SHOW_KEYS, shown, sorted, type ShowKey, type Sort } from './librarySort'
import { consoleChips, ofConsole } from './libraryView'

export function useLibraryFilters(sort: Ref<Sort>) {
  const show = reactive<Record<ShowKey, boolean>>({
    favourites: false,
    unplayed: false,
    here: false,
    hidden: false,
  })
  /** The consoles whose chip is on. */
  const consoles = ref<ConsoleId[]>([])

  const tiles = computed(() => oneTilePerFamily(library.games, libraryFamilies.value))
  const base = computed(() => shown(tiles.value, show))
  const chips = computed(() => consoleChips(base.value))
  watch(chips, list => {
    const kept = consoles.value.filter(c => list.some(chip => chip.id === c))
    if (kept.length !== consoles.value.length) consoles.value = kept
  })
  const games = computed(() => sorted(ofConsole(base.value, consoles.value), sort.value))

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
    filtering,
    setConsole,
    toggleShow,
    clearShow,
    clearFilters,
  }
}
