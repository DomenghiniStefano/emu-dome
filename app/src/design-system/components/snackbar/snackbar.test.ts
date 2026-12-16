import { afterEach, describe, expect, it, vi } from 'vitest'
import { h, nextTick, ref } from 'vue'
import { dispatchNav } from '@/nav'
import { scope, useNavHarness } from '@/design-system/components/navHarness'
import SnackbarHost from './SnackbarHost.vue'
import {
  EMPTY_QUEUE,
  type SnackbarItem,
  SnackbarTone,
  dequeue,
  enqueue,
  snackbarDuration,
} from './snackbar'
import { SnackbarHostForm } from './variants'

useNavHarness()

const undo = { label: 'Annulla', run: () => {} }

describe('the queue', () => {
  it('shows one at a time, the others waiting in order', () => {
    const a = { text: 'Slot 2 eliminato' }
    const b = { text: '3 giochi aggiunti' }
    const q = enqueue(enqueue(EMPTY_QUEUE, a), b)
    expect(q.current).toBe(a)
    expect(q.waiting).toEqual([b])
    expect(dequeue(q).current).toBe(b)
    expect(dequeue(dequeue(q)).current).toBeNull()
  })

  it('an item with the key of one shown or waiting updates it in place', () => {
    const q = enqueue(enqueue(EMPTY_QUEUE, { key: 'scan', text: '1 gioco aggiunto' }), {
      key: 'sync',
      text: 'Copia in corso',
    })
    const three = { key: 'scan', text: '3 giochi aggiunti' }
    expect(enqueue(q, three).current).toBe(three)
    const done = { key: 'sync', text: 'Copia completata' }
    expect(enqueue(q, done).waiting).toEqual([done])
  })

  it('a system event replaces one with no action and waits only behind those with one', () => {
    const plain = { text: '3 giochi aggiunti' }
    const pad = { text: 'Controller collegato', system: true }
    expect(enqueue(enqueue(EMPTY_QUEUE, plain), pad).current).toBe(pad)
    const withAction = { text: 'Slot 2 eliminato', action: undo }
    const q = enqueue(enqueue(enqueue(EMPTY_QUEUE, withAction), plain), pad)
    expect(q.current).toBe(withAction)
    expect(q.waiting).toEqual([pad, plain])
  })

  it('a system event waits behind an outcome in progress or an error, never replacing it', () => {
    const saving = { text: 'Salvataggio in corso · non spegnere', busy: true }
    const pad = { text: 'Controller collegato', system: true }
    const q = enqueue(enqueue(EMPTY_QUEUE, saving), pad)
    expect(q.current).toBe(saving)
    expect(q.waiting).toEqual([pad])
    const failed = { text: 'Sincronizzazione non riuscita', tone: SnackbarTone.Error }
    expect(enqueue(enqueue(EMPTY_QUEUE, failed), pad).current).toBe(failed)
  })

  it('stays 4 s (over the game 3), 8 s with an action or an error, until closed for an error with «Riprova» or one in progress', () => {
    expect(snackbarDuration({ text: 't' })).toBe(4000)
    expect(snackbarDuration({ text: 't' }, { game: true })).toBe(3000)
    expect(snackbarDuration({ text: 't', action: undo })).toBe(8000)
    expect(snackbarDuration({ text: 't', action: undo }, { hold: true })).toBeNull()
    expect(snackbarDuration({ text: 't', tone: SnackbarTone.Error, action: undo })).toBeNull()
    // An error with no «Riprova» leaves after the longest time, over the game too.
    expect(snackbarDuration({ text: 't', tone: SnackbarTone.Error })).toBe(8000)
    expect(snackbarDuration({ text: 't', tone: SnackbarTone.Error }, { game: true })).toBe(8000)
    expect(snackbarDuration({ text: 't', busy: true })).toBeNull()
    // In TV it has no action to wait for.
    expect(snackbarDuration({ text: 't', action: undo }, { tv: true })).toBe(4000)
  })
})

describe('SnackbarHost', () => {
  afterEach(() => vi.useRealTimers())

  async function host(form: SnackbarHostForm = SnackbarHostForm.Desk) {
    const api = ref<{ show: (i: SnackbarItem) => void } | null>(null)
    const root = await scope(() => [
      h('button', { 'data-before': '' }, 'Elimina'),
      h(SnackbarHost, { ref: api, form }),
    ])
    // After the mount: navHarness `scope()` waits for the real clock to tick.
    vi.useFakeTimers()
    const show = async (item: SnackbarItem) => {
      api.value!.show(item)
      await nextTick()
    }
    const text = () => root.querySelector('[data-slot="ed-snackbar"]')?.textContent?.trim()
    return { root, show, text }
  }
  const later = async (ms: number) => {
    vi.advanceTimersByTime(ms)
    await nextTick()
  }

  it('shows them one at a time, each for its time', async () => {
    const { show, text } = await host()
    await show({ text: 'Slot 2 eliminato' })
    await show({ text: '3 giochi aggiunti' })
    expect(text()).toBe('Slot 2 eliminato')
    await later(3999)
    expect(text()).toBe('Slot 2 eliminato')
    await later(1)
    await later(200)
    expect(text()).toBe('3 giochi aggiunti')
  })

  it('held while the pointer is on it, then the time left', async () => {
    const { root, show, text } = await host()
    await show({ text: 'Caricato lo slot 2', action: undo })
    await later(5000)
    const bar = root.querySelector('[data-slot="ed-snackbar-host"]')!
    bar.dispatchEvent(new Event('pointerenter'))
    await later(10000)
    expect(text()).toContain('Caricato lo slot 2')
    bar.dispatchEvent(new Event('pointerleave'))
    await later(2999)
    expect(text()).toContain('Caricato lo slot 2')
    await later(1)
    await later(200)
    expect(text()).toBeUndefined()
  })

  it('its action is reached with the d-pad and run with A; it leaves and the focus goes back', async () => {
    const { root, show, text } = await host()
    const run = vi.fn()
    await show({ text: 'Slot 2 eliminato', action: { label: 'Annulla', run } })
    const before = root.querySelector<HTMLElement>('[data-before]')!
    expect(document.activeElement).toBe(before)
    const action = [...root.querySelectorAll('button')].find(
      b => b.textContent?.trim() === 'Annulla',
    )!
    action.focus()
    await later(20000)
    expect(text()).toContain('Slot 2 eliminato')
    dispatchNav('confirm')
    await later(200)
    expect(run).toHaveBeenCalledTimes(1)
    expect(text()).toBeUndefined()
    expect(document.activeElement).toBe(before)
  })

  it('a recoverable error stays, as an alert, until closed with its ×', async () => {
    const { root, show, text } = await host()
    await show({ text: 'Sincronizzazione non riuscita', tone: SnackbarTone.Error, action: undo })
    await later(60000)
    expect(root.querySelector('[role="alert"]')?.textContent).toContain('non riuscita')
    root.querySelector<HTMLElement>('button[aria-label="Close"]')!.click()
    await later(200)
    expect(text()).toBeUndefined()
  })

  it('in TV it has no action and nothing to focus, and leaves after 4 s', async () => {
    const { root, show, text } = await host(SnackbarHostForm.Tv)
    await show({ text: 'Slot 2 eliminato', action: undo })
    expect(root.querySelector('[data-slot="ed-snackbar"] button')).toBeNull()
    await later(4000)
    await later(200)
    expect(text()).toBeUndefined()
  })
})
