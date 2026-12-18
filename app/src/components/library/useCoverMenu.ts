// The Menu «…» of a cover (GameTileMenu): one open at a time (`menuFor`, each tile's `v-model:menu`),
// favourite and hide through `library.setFlags`, «Rinomina…» (GameRenameDialog, `renaming`) and
// «Separa dal gruppo» / «Ripristina il raggruppamento automatico» (#192) through
// `library.setSeparated`. The Menu gives the focus back to its «…» before an item acts; the rename
// dialog, once closed, gives it back there too.
import { nextTick, ref } from 'vue'
import { emu, type LibraryGame } from '@/emu'
import type { ErrorSink } from '@/i18n/labels'

export function useCoverMenu(
  onError: ErrorSink,
  separate: (g: LibraryGame, separated: boolean) => Promise<boolean>,
) {
  /** The id of the game whose menu is open. */
  const menuFor = ref<string | null>(null)
  /** The game the rename dialog is open for. */
  const renaming = ref<LibraryGame | null>(null)
  let menuButton: HTMLElement | null = null

  /** A tile's Menu opened or closed (`v-model:menu`). */
  function setMenu(g: LibraryGame, open: boolean) {
    if (open) menuFor.value = g.id
    else if (menuFor.value === g.id) menuFor.value = null
  }
  async function setFlags(g: LibraryGame, flags: { favourite?: boolean; hidden?: boolean }) {
    try {
      await emu.library.setFlags(g.id, flags)
    } catch (e) {
      onError(e)
    }
  }

  /** `separate` says how it ended (toast), see `useSeparateGame`. */
  async function setSeparated(g: LibraryGame, separated: boolean) {
    await separate(g, separated)
  }
  /** «Rinomina…»: the Menu has put the focus back on its «…»; the dialog takes it. */
  function rename(g: LibraryGame) {
    menuButton = document.activeElement instanceof HTMLElement ? document.activeElement : null
    renaming.value = g
  }
  /** The rename dialog closed: the focus back on the «…» it came from. */
  function closeRename() {
    renaming.value = null
    void nextTick(() => menuButton?.focus())
  }

  return { menuFor, setMenu, setFlags, setSeparated, renaming, rename, closeRename }
}
