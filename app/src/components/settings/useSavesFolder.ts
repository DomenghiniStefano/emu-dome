// «Cartella dei salvataggi» (`saves.savedir`, #511): where this device's saves are, and their move
// to another folder, for SavesFolderRow and its Dialog. While the saves cannot be used where they
// are said to be (their folder gone, the file saying where they are unreadable: `problem`), the
// Dialog asks where they are instead (`saves_relocate`, nothing copied). A move refused because the
// folder holds EmuDome saves of its own offers to use those (Adopt); any other refusal or failure
// goes back to the first step, said in its note. A move or a choice that ended says so in a toast
// and closes the Dialog. Only the newest request's answer is applied (engineering rule 7).
import { computed, ref, watch } from 'vue'
import { useI18n } from '@/i18n/typed'
import { emu, type SavesLocation, type SavesMoved, type SavesMoveProgress } from '@/emu'
import { useErrorSink, useToasts } from '@/composables/useToasts'
import { ignore } from '@/lib/errors'
import {
  folderMode,
  movedNotice,
  SavesFolderMode,
  SavesFolderStep,
  stepAfterFailure,
} from './savesFolder'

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

  /** A move or a choice did not happen: the offer to use the saves the folder holds, or back to
   * the first step with the reason in its note (`stepAfterFailure`). The location is read again:
   * a copy cut off, or a folder gone, changes what the first step says. */
  function failedWith(e: unknown) {
    const next = stepAfterFailure(e)
    step.value = next
    if (next === SavesFolderStep.Adopt) {
      failed.value = null
    } else {
      failed.value = e
      target.value = null
    }
    ignore(load(), 'load reports its own failure')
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
      failedWith(e)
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
      failedWith(e)
    } finally {
      finding.value = false
    }
  }

  /** The Confirm or Adopt step's action: the move, or the choice of where the saves are (their
   * folder gone, or a folder that holds saves of its own taken as it is). */
  function move(): Promise<void> {
    const find = mode.value === SavesFolderMode.Find || step.value === SavesFolderStep.Adopt
    return find ? findSaves() : moveSaves()
  }

  // What the Dialog does changed under it (the saves' folder went away or came back): back to the
  // first step, never a confirmation whose button now does something else.
  watch(mode, () => {
    if (step.value === SavesFolderStep.Moving || finding.value) return
    step.value = SavesFolderStep.Where
    target.value = null
  })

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
