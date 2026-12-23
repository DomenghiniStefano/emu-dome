// The Library's first focus. The shell autofocuses on mount, before the library has loaded: then
// the focus sits on the rail's current item. Once the library is there, the view's own first
// control takes it (once); back from a game's details, that game's cover does.
import { nextTick, onMounted, watch, type Ref } from 'vue'
import type { GameId } from '@/emu'
import { library } from '@/lib/library'
import { focusInitial } from '@/nav'
import { PART_SELECTOR, TILE_OF } from './useCoverWindow'

/**
 * `back`: the game whose details the view comes back from (the shell's route), read once.
 * `shown`: whether the view shows its games yet (`library.view` read, #29), checked with the
 * library's own load.
 */
export function useLibraryFocus(
  root: Ref<HTMLElement | null>,
  back: GameId | null,
  shown: () => boolean = () => true,
) {
  let focused = false
  async function focusOnce() {
    if (focused || !library.loaded || !shown()) return
    focused = true
    await nextTick()
    const cover = back
      ? root.value
          ?.querySelector(`[${TILE_OF}="${CSS.escape(back)}"]`)
          ?.querySelector<HTMLElement>(PART_SELECTOR.cover)
      : null
    if (cover) {
      cover.focus({ preventScroll: true })
      cover.scrollIntoView({ block: 'nearest' })
      return
    }
    if (root.value) focusInitial(root.value, { unlessMoved: true })
  }
  watch(() => library.loaded && shown(), focusOnce)
  onMounted(() => void focusOnce())
}
