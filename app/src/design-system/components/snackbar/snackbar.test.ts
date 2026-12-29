import { afterEach, describe, expect, it, vi } from 'vitest'
import { h, nextTick, ref } from 'vue'
import { dispatchNav } from '@/nav'
import { scope, useNavHarness } from '@/design-system/components/navHarness'
import Snackbar from './Snackbar.vue'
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
  it('Ridisegno 2 · 02: one at a time, the new replaces a plain one', () => {
    const a = { text: 'Copertina cambiata' }
    const b = { text: '3 giochi aggiunti' }
    const q = enqueue(enqueue(EMPTY_QUEUE, a), b)
    expect(q.current).toBe(b)
    expect(q.waiting).toEqual([])
    expect(dequeue(q).current).toBeNull()
  })

  it('fix round: one with «Annulla», in progress or an error is never replaced: the new one waits', () => {
    const later = { text: '3 giochi aggiunti' }
    for (const shown of [
      { text: 'Slot 2 eliminato', action: undo },
      { text: 'Salvataggio in corso', busy: true },
      { text: 'Audio non disponibile', tone: SnackbarTone.Error },
    ]) {
      const q = enqueue(enqueue(EMPTY_QUEUE, shown), later)
      expect(q.current).toBe(shown)
      expect(q.waiting).toEqual([later])
    }
  })

  it('fix round: one not drawn yet (`fresh`) is not replaced: both are shown, in order', () => {
    const a = { text: 'Copertina cambiata' }
    const b = { text: '3 giochi aggiunti' }
    const q = enqueue(enqueue(EMPTY_QUEUE, a), b, true)
    expect(q.current).toBe(a)
    expect(dequeue(q).current).toBe(b)
  })

  it('an item with the key of one shown or waiting updates it in place', () => {
    const saving = { key: 'save', text: 'Salvataggio in corso', busy: true }
    const pad = { key: 'pad', text: 'Controller collegato', system: true }
    const q = enqueue(enqueue(EMPTY_QUEUE, saving), pad)
    const saved = { key: 'save', text: 'Salvato' }
    expect(enqueue(q, saved).current).toBe(saved)
    const gone = { key: 'pad', text: 'Controller scollegato', system: true }
    expect(enqueue(q, gone).waiting).toEqual([gone])
  })

  it('a system event replaces one with no action and waits behind one with an action', () => {
    const plain = { text: '3 giochi aggiunti' }
    const pad = { text: 'Controller collegato', system: true }
    expect(enqueue(enqueue(EMPTY_QUEUE, plain), pad).current).toBe(pad)
    const withAction = { text: 'Slot 2 eliminato', action: undo }
    const q = enqueue(enqueue(EMPTY_QUEUE, withAction), pad)
    expect(q.current).toBe(withAction)
    expect(q.waiting).toEqual([pad])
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
    // Fix round: in TV too, 4 s, 8 s with «Annulla» (its key).
    expect(snackbarDuration({ text: 't' }, { tv: true })).toBe(4000)
    expect(snackbarDuration({ text: 't', action: undo }, { tv: true })).toBe(8000)
    // Its «Annulla» elsewhere (the menu, a key): the same 8 s with no button.
    expect(snackbarDuration({ text: 't', undoable: true }, { tv: true })).toBe(8000)
    expect(snackbarDuration({ text: 't', undoable: true })).toBe(8000)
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
    // Several in one tick, as a source that tells all its news at once.
    const showAll = async (...items: SnackbarItem[]) => {
      items.forEach(i => api.value!.show(i))
      await nextTick()
    }
    return { root, show, showAll, text }
  }
  const later = async (ms: number) => {
    vi.advanceTimersByTime(ms)
    await nextTick()
  }

  it('shows one at a time for its time; a new one takes its place at once', async () => {
    const { show, text } = await host()
    const first = vi.fn()
    await show({ text: 'Slot 2 eliminato', gone: first })
    await later(1000)
    await show({ text: '3 giochi aggiunti' })
    await later(200)
    expect(text()).toBe('3 giochi aggiunti')
    expect(first).toHaveBeenCalledTimes(1)
    // Its own full time from now: 4 s.
    await later(3799)
    expect(text()).toBe('3 giochi aggiunti')
    await later(1)
    await later(200)
    expect(text()).toBeUndefined()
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

  it('fix round: two health errors told together are both shown, in turn', async () => {
    const { showAll, text } = await host()
    await showAll(
      { text: 'Nessun dispositivo audio', tone: SnackbarTone.Error },
      { text: 'Controller non disponibili', tone: SnackbarTone.Error },
    )
    expect(text()).toContain('Nessun dispositivo audio')
    await later(8000)
    await later(200)
    expect(text()).toContain('Controller non disponibili')
  })

  it('fix round: two plain outcomes told together are both shown, in order', async () => {
    const { showAll, text } = await host()
    await showAll({ text: 'Copertina cambiata' }, { text: '3 giochi aggiunti' })
    expect(text()).toBe('Copertina cambiata')
    await later(4000)
    await later(200)
    expect(text()).toBe('3 giochi aggiunti')
  })

  it('fix round: the focused one updated by its key loses its button: the focus goes back', async () => {
    const { root, show } = await host()
    const before = root.querySelector<HTMLElement>('[data-before]')!
    await show({ key: 'sync', text: 'Copia non riuscita', tone: SnackbarTone.Error, action: undo })
    ;[...root.querySelectorAll<HTMLElement>('button')]
      .find(b => b.textContent?.trim() === 'Annulla')!
      .focus()
    await show({ key: 'sync', text: 'Copia completata' })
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

  it('says it is gone once, after its time or its action (#471)', async () => {
    const { root, show } = await host()
    const gone = vi.fn()
    const run = vi.fn()
    await show({ text: 'Cartella scollegata', action: { label: 'Annulla', run }, gone })
    await later(7999)
    expect(gone).not.toHaveBeenCalled()
    await later(1)
    expect(gone).toHaveBeenCalledTimes(1)
    await later(200)
    const second = vi.fn()
    await show({
      text: 'Cartella scollegata: GBA',
      action: { label: 'Annulla', run },
      gone: second,
    })
    ;[...root.querySelectorAll<HTMLElement>('button')]
      .find(b => b.textContent?.trim() === 'Annulla')!
      .focus()
    await later(1)
    dispatchNav('confirm')
    await later(200)
    expect(run).toHaveBeenCalledTimes(1)
    expect(second).toHaveBeenCalledTimes(1)
  })

  it('one replaced by another with its key is gone at once; updated with the same `gone`, not (#471)', async () => {
    const { show, text } = await host()
    const first = vi.fn()
    const second = vi.fn()
    await show({ key: 'unlink', text: 'Cartella scollegata: A', action: undo, gone: first })
    await show({ key: 'unlink', text: 'Cartella scollegata: B', action: undo, gone: second })
    expect(text()).toContain('B')
    expect(first).toHaveBeenCalledTimes(1)
    expect(second).not.toHaveBeenCalled()
    // A waiting one (behind one with «Annulla») updated in place bringing its own `gone` again,
    // then replaced by its key.
    const updated = vi.fn()
    await show({ key: 'w', text: 'Copia in corso', gone: updated })
    await show({ key: 'w', text: 'Copia completata', gone: updated })
    expect(updated).not.toHaveBeenCalled()
    await show({ key: 'w', text: 'Copia non riuscita', gone: vi.fn() })
    expect(updated).toHaveBeenCalledTimes(1)
    expect(second).not.toHaveBeenCalled()
  })

  it('unmounted with one shown and one waiting: both are gone (#471)', async () => {
    const on = ref(true)
    const api = ref<{ show: (i: SnackbarItem) => void } | null>(null)
    await scope(() => (on.value ? [h(SnackbarHost, { ref: api })] : []))
    const shown = vi.fn()
    const waiting = vi.fn()
    api.value!.show({ text: 'Cartella scollegata', action: undo, gone: shown })
    api.value!.show({ text: 'Slot 2 eliminato', action: undo, gone: waiting })
    await nextTick()
    on.value = false
    await nextTick()
    expect(shown).toHaveBeenCalledTimes(1)
    expect(waiting).toHaveBeenCalledTimes(1)
  })

  it('in TV it has no button and nothing to focus; with «Annulla» it leaves after 8 s', async () => {
    const { root, show, text } = await host(SnackbarHostForm.Tv)
    await show({ text: 'Slot 2 eliminato', action: undo })
    expect(root.querySelector('[data-slot="ed-snackbar"] button')).toBeNull()
    await later(4000)
    expect(text()).toContain('Slot 2 eliminato')
    await later(4000)
    await later(200)
    expect(text()).toBeUndefined()
  })
})

describe('Ridisegno 17: a lasting Snackbar (the Drive push after a game)', () => {
  const bar = (props: Record<string, unknown>) => {
    const onAction = vi.fn()
    const onClose = vi.fn()
    return {
      onAction,
      onClose,
      root: scope(() => [h(Snackbar, { ...props, lasting: true, onAction, onClose })]),
    }
  }
  const named = (root: HTMLElement, name: string) =>
    [...root.querySelectorAll<HTMLElement>('button')].find(
      b => b.textContent?.trim() === name || b.getAttribute('aria-label') === name,
    )

  it('in TV keeps its «Riprova» and its ×, reached and pressed with the controller', async () => {
    const { onAction, onClose, root } = bar({
      text: 'Salvataggi non caricati',
      tone: SnackbarTone.Error,
      action: { label: 'Riprova', run: () => {} },
      form: SnackbarHostForm.Tv,
    })
    const el = await root
    const retry = named(el, 'Riprova')!
    expect(document.activeElement).toBe(retry)
    dispatchNav('confirm')
    expect(onAction).toHaveBeenCalledTimes(1)
    // Its × keeps the bar's ink in TV, where a Low icon alone would take the light one.
    const x = named(el, 'Close')!.className.split(/\s+/)
    expect(x).toContain('tv:text-ink-inverse')
    expect(x).not.toContain('tv:text-ink')
    // happy-dom has no layout for a spatial step: the × is focused, then confirmed by the pad.
    named(el, 'Close')!.focus()
    expect(document.activeElement).toBe(named(el, 'Close'))
    dispatchNav('confirm')
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(el.querySelector('[role="alert"]')).toBeNull()
  })

  it('working again after «Riprova»: its button turns and the × stays', async () => {
    const el = await bar({
      text: 'Invio dei salvataggi a Google Drive',
      busy: true,
      action: { label: 'Riprova', busy: true, run: () => {} },
    }).root
    expect(named(el, 'Riprova')?.getAttribute('aria-busy')).toBe('true')
    expect(named(el, 'Close')).toBeDefined()
  })

  it('going up the first time: no action, no ×', async () => {
    const el = await bar({ text: 'Invio dei salvataggi a Google Drive', busy: true }).root
    expect(el.querySelectorAll('button')).toHaveLength(0)
  })
})
