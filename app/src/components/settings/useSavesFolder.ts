// «Cartella dei salvataggi» (`saves.savedir`, #511): where this device's saves are, and their move
// to another folder, for SavesFolderRow and its Dialog. A refusal or a failure stays in the
// Dialog, said in its note under the action that retries it; a move that ended says so in a toast
// and closes the Dialog. Only the newest request's answer is applied (engineering rule 7).
import { ref } from 'vue'
import { useI18n } from '@/i18n/typed'
import { emu, type SavesLocation, type SavesMoveProgress } from '@/emu'
import { useErrorSink, useToasts } from '@/composables/useToasts'
import { ignore } from '@/lib/errors'
import { movedNotice, SavesFolderStep } from './savesFolder'

export function useSavesFolder() {
  const { t } = useI18n()
  const toasts = useToasts()
  const failWith = useErrorSink()
  const location = ref<SavesLocation | null>(null)
  const open = ref(false)
  const step = ref<SavesFolderStep>(SavesFolderStep.Where)
  /** The folder asked for; null: back to EmuDome's own. */
  const target = ref<string | null>(null)
  /** The system's folder dialog is open. */
  const picking = ref(false)
  const progress = ref<SavesMoveProgress | null>(null)
  /** Why the last move did not happen (an `ErrorCode`), shown in the Dialog's note. */
  const failed = ref<unknown>(null)
  let asked = 0

  async function load(): Promise<void> {
    const mine = ++asked
    try {
      const now = await emu.saves.location()
      if (mine === asked) location.value = now
    } catch (e) {
      if (mine === asked) failWith(e)
    }
  }

  function show() {
    step.value = SavesFolderStep.Where
    failed.value = null
    open.value = true
    // The folder may have changed since the row read it (another window, a start that finished a
    // move): read again, the row shows meanwhile what it had.
    ignore(load(), 'load reports its own failure')
  }

  async function pick(): Promise<void> {
    if (picking.value) return
    picking.value = true
    try {
      const folder = await emu.saves.pickFolder()
      if (folder === null) return
      target.value = folder
      failed.value = null
      step.value = SavesFolderStep.Confirm
    } catch (e) {
      failed.value = e
    } finally {
      picking.value = false
    }
  }

  function home() {
    target.value = null
    failed.value = null
    step.value = SavesFolderStep.Confirm
  }

  async function move(): Promise<void> {
    if (step.value === SavesFolderStep.Moving) return
    step.value = SavesFolderStep.Moving
    progress.value = null
    failed.value = null
    let stop: (() => void) | null = null
    try {
      stop = await emu.saves.onMoveProgress(p => (progress.value = p))
      const moved = await emu.saves.move(target.value)
      const notice = movedNotice(moved)
      const left = notice.left ? ` ${t('savesFolder.left', { n: notice.left }, notice.left)}` : ''
      toasts.notify(`${t(notice.key)}${left}`)
      open.value = false
      ++asked
      location.value = {
        folder: moved.folder,
        custom: moved.custom,
        unfinished: null,
        movable: true,
      }
    } catch (e) {
      failed.value = e
      step.value = SavesFolderStep.Confirm
      // A copy cut off leaves its folder to go on with: the note of the first step says so.
      ignore(load(), 'load reports its own failure')
    } finally {
      stop?.()
    }
  }

  return { location, open, step, target, picking, progress, failed, load, show, pick, home, move }
}
