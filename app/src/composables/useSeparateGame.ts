// «Separa dal gruppo» / «Ripristina il raggruppamento automatico» (#192, #235): one call to
// `library.setSeparated` for the library's «…» menu and the game details, that says how it ended:
// a toast when it went through, the failure's own toast when it did not.
import { useI18n } from '@/i18n/typed'
import { emu, type LibraryGame } from '@/emu'
import { useErrorSink, useToasts } from './useToasts'

export function useSeparateGame() {
  const { t } = useI18n()
  const toasts = useToasts()
  const failWith = useErrorSink()

  /** Resolves `true` when the change was made (the rows come back as `library://changed`). */
  return async function setSeparated(g: LibraryGame, separated: boolean): Promise<boolean> {
    try {
      await emu.library.setSeparated(g.id, separated)
    } catch (e) {
      failWith(e)
      return false
    }
    toasts.notify(
      t(separated ? 'library.toast.separated' : 'library.toast.regrouped', { title: g.title }),
    )
    return true
  }
}
