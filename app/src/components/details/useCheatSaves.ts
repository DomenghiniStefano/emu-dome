// Saving a game's cheats one change after another (the details' «Cheat» tab, the quick menu's
// «Trucchi»): the list shows each change at once, so a second press starts from it and never sends
// the first one undone; the saves go to the backend in order; when the last one is done the list
// shows what the backend kept, after a failure what it has (`reload`).
import type { Ref } from 'vue'
import { emu, type Cheat, type GameId } from '@/emu'
import type { ErrorSink } from '@/i18n/labels'

export function useCheatSaves(o: {
  gameId: () => GameId
  list: Ref<Cheat[] | null>
  onError: ErrorSink
  reload: () => Promise<void>
}) {
  /** The saves go to the backend one after another; the last one's answer is what the list shows. */
  let tail: Promise<unknown> = Promise.resolve()
  let queued = 0

  /** Saves `next` as the game's cheats; true when saved. */
  async function save(next: Cheat[]): Promise<boolean> {
    const id = o.gameId()
    o.list.value = next
    queued++
    const run = tail.then(() => emu.cheats.set(id, next))
    // A failed save does not stop the ones after it; its error is reported below.
    tail = run.catch(() => undefined)
    try {
      const saved = await run
      queued--
      if (o.gameId() === id && queued === 0) o.list.value = saved
      return true
    } catch (e) {
      queued--
      if (o.gameId() === id) {
        o.onError(e)
        if (queued === 0) await o.reload()
      }
      return false
    }
  }

  return { save }
}
