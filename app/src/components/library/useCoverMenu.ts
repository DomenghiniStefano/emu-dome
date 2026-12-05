// The «…» menu of a cover (CoverMenu): one open at a time, the focus back on its button when it
// closes (or when the rename dialog it opened closes), favourite and hide through
// `library.setFlags`, «Rinomina…» (GameRenameDialog, `renaming`) and «Separa dal gruppo» /
// «Ripristina il raggruppamento automatico» (#192) through `library.setSeparated`.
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

  function toggleMenu(g: LibraryGame, e: Event) {
    menuButton = e.currentTarget instanceof HTMLElement ? e.currentTarget : null
    menuFor.value = menuFor.value === g.id ? null : g.id
  }
  function closeMenu() {
    menuFor.value = null
    void nextTick(() => menuButton?.focus())
  }
  async function setFlags(g: LibraryGame, flags: { favourite?: boolean; hidden?: boolean }) {
    closeMenu()
    try {
      await emu.library.setFlags(g.id, flags)
    } catch (e) {
      onError(e)
    }
  }

  /** `separate` says how it ended (toast), see `useSeparateGame`. */
  async function setSeparated(g: LibraryGame, separated: boolean) {
    closeMenu()
    await separate(g, separated)
  }
  /** «Rinomina…»: the menu closes, the dialog takes the focus. */
  function rename(g: LibraryGame) {
    menuFor.value = null
    renaming.value = g
  }
  /** The rename dialog closed: the focus back on the «…» it came from. */
  function closeRename() {
    renaming.value = null
    void nextTick(() => menuButton?.focus())
  }

  return { menuFor, toggleMenu, closeMenu, setFlags, setSeparated, renaming, rename, closeRename }
}
