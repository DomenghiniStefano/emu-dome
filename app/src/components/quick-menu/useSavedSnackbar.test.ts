// @vitest-environment node
import { effectScope, nextTick, ref } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import type { ToastOptions } from '@/components/toasts/toasts'
import { SAVE_UNDO_KEY, useSavedSnackbar } from './useSavedSnackbar'

function setup(initial: string | undefined) {
  const text = ref(initial)
  const notify = vi.fn<(text: string, options: ToastOptions) => void>()
  const undo = vi.fn()
  const scope = effectScope()
  scope.run(() =>
    useSavedSnackbar({
      text: () => text.value,
      notify,
      label: () => 'Annulla',
      name: () => 'Annulla il salvataggio',
      undo,
      game: () => 'gba:01',
    }),
  )
  return { text, notify, undo, scope }
}

describe('the phone Snackbar of a save made in the quick menu', () => {
  it('says nothing at mount, even with a line already there (no repeat at every open)', async () => {
    const { notify } = setup('Salvato nello slot 2')
    await nextTick()
    expect(notify).not.toHaveBeenCalled()
  })

  it('posts the line when it appears, for this game, with the named «Annulla»', async () => {
    const { text, notify } = setup(undefined)
    text.value = 'Salvato nello slot 2'
    await nextTick()
    expect(notify).toHaveBeenCalledOnce()
    const [said, options] = notify.mock.calls[0]!
    expect(said).toBe('Salvato nello slot 2')
    expect(options.game).toBe('gba:01')
    // A newer save takes the place of the one shown: the backend undoes only the last.
    expect(options.key).toBe(SAVE_UNDO_KEY)
    expect(options.action).toMatchObject({ label: 'Annulla', name: 'Annulla il salvataggio' })
  })

  it('undoes from the Snackbar after the menu has closed', async () => {
    const { text, notify, undo, scope } = setup(undefined)
    text.value = 'Salvato nello slot 2'
    await nextTick()
    scope.stop()
    notify.mock.calls[0]![1].action!.run()
    expect(undo).toHaveBeenCalledOnce()
  })
})
