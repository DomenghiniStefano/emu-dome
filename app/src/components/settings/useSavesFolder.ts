// «Cartella dei salvataggi» (`saves.savedir`, #511): where this device's saves are, and their move
// to another folder, for SavesFolderRow and its Dialog. While the saves cannot be used where they
// are said to be (their folder gone, the file saying where they are unreadable: `problem`), the
// Dialog asks where they are instead (`saves_relocate`, nothing copied). A refusal or a failure
// stays in the Dialog, said in its note under the action that retries it; a move or a choice that
// ended says so in a toast and closes the Dialog. Only the newest request's answer is applied
// (engineering rule 7).
import { computed, ref } from 'vue'
import { useI18n } from '@/i18n/typed'
import { emu, type SavesLocation, type SavesMoved, type SavesMoveProgress } from '@/emu'
import { useErrorSink, useToasts } from '@/composables/useToasts'
import { ignore } from '@/lib/errors'
import { folderMode, movedNotice, SavesFolderMode, SavesFolderStep } from './savesFolder'

export function useSavesFolder() {
  const { t } = useI18n()
  const toasts = useToasts()
  const failWith = useErrorSink()
  const location = ref<SavesLocation | null>(null)
  const open = ref(false)
  const step = ref<SavesFolderStep>(SavesFolderStep.Where)
  /** Move the saves, or tell where they are (their folder gone). */
  const mode = computed(() => folderMode(location.value))
  /** The folder asked for; null: EmuDome's own. */
  const target = ref<string | null>(null)
  /** The system's folder dialog is open. */
  const picking = ref(false)
  /** The folder chosen is being taken as where the saves are. */
  const finding = ref(false)
  const progress = ref<SavesMoveProgress | null>(null)
  /** Why the last move or choice did not happen (an `ErrorCode`), shown in the Dialog's note. */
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
    // move, a disk plugged in or out): read again, the row shows meanwhile what it had.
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

  /** The toast once the saves moved: where they went, then what stayed behind. */
  function movedText(moved: SavesMoved): string {
    const notice = movedNotice(moved)
    const parts = [t(notice.key)]
    if (notice.left) parts.push(t('savesFolder.left', { n: notice.left }, notice.left))
    if (notice.others) parts.push(t('savesFolder.others', { n: notice.others }, notice.others))
    if (notice.setAside) parts.push(t('savesFolder.setAside'))
    return parts.join(' ')
  }

  async function moveSaves(): Promise<void> {
    if (step.value === SavesFolderStep.Moving) return
    step.value = SavesFolderStep.Moving
    progress.value = null
    failed.value = null
    let stop: (() => void) | null = null
    try {
      stop = await emu.saves.onMoveProgress(p => (progress.value = p))
      const moved = await emu.saves.move(target.value)
      toasts.notify(movedText(moved))
      open.value = false
      ++asked
      location.value = {
        folder: moved.folder,
        custom: moved.custom,
        unfinished: null,
        movable: true,
        problem: null,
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

  async function findSaves(): Promise<void> {
    if (finding.value) return
    finding.value = true
    failed.value = null
    try {
      const now = await emu.saves.relocate(target.value)
      toasts.notify(t(now.custom ? 'savesFolder.found' : 'savesFolder.foundHome'))
      open.value = false
      ++asked
      location.value = now
    } catch (e) {
      failed.value = e
    } finally {
      finding.value = false
    }
  }

  /** The Confirm step's action: the move, or the choice of where the saves are. */
  function move(): Promise<void> {
    return mode.value === SavesFolderMode.Find ? findSaves() : moveSaves()
  }

  return {
    location,
    open,
    step,
    mode,
    target,
    picking,
    finding,
    progress,
    failed,
    load,
    show,
    pick,
    home,
    move,
  }
}
