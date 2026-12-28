import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import { dispatchNav, useNavScope } from '@/nav'
import { place, track, useNavHarness } from '@/design-system/components/navHarness'
import { mount } from '@vue/test-utils'
import { ButtonEmphasis, ButtonTone } from '@/design-system/components/button'
import Dialog from './Dialog.vue'
import DialogPanel from './DialogPanel.vue'
import ImagePick from './ImagePick.vue'
import ImagePickAdd from './ImagePickAdd.vue'
import ImagePickOption from './ImagePickOption.vue'
import {
  type DialogAction,
  dialogHandoff,
  initialAction,
  orderActions,
  orderBasicActions,
} from './dialog'
import { NoteTone } from '@/design-system/components/field'
import { SheetStop, sheetStop } from './useSheetDrag'
import { DialogForm, DialogTone } from './variants'

useNavHarness()

const settle = async () => {
  for (let i = 0; i < 6; i++) await nextTick()
}
const all = (sel: string) => [...document.querySelectorAll<HTMLElement>(sel)]
const button = (text: string) => all('button').find(b => b.textContent?.trim() === text)

const act = (label: string, more: Partial<DialogAction> = {}): DialogAction => ({
  label,
  emphasis: ButtonEmphasis.Low,
  run: vi.fn(),
  ...more,
})
// «Eliminare lo slot 3?»: «Annulla» Low, «Elimina lo slot» High·Danger, which loses something.
const cancel = () => act('Annulla')
const remove = () =>
  act('Elimina lo slot', { emphasis: ButtonEmphasis.High, tone: ButtonTone.Danger, loses: true })

afterEach(() => {
  delete document.documentElement.dataset.density
  vi.restoreAllMocks()
})
// The phone: upright, or on its side (`side`, the window's orientation as matchMedia answers it).
// `turn(side)` turns it, telling the listeners as the browser does; `listening()`: how many.
function phone(side = false) {
  document.documentElement.dataset.density = 'touch'
  const listeners = new Set<() => void>()
  vi.spyOn(window, 'matchMedia').mockImplementation(
    q =>
      ({
        get matches() {
          return side && q === '(orientation: landscape)'
        },
        addEventListener: (_: string, f: () => void) => listeners.add(f),
        removeEventListener: (_: string, f: () => void) => listeners.delete(f),
      }) as unknown as MediaQueryList,
  )
  return {
    turn(now: boolean) {
      side = now
      for (const f of listeners) f()
    },
    listening: () => listeners.size,
  }
}

describe('orderActions', () => {
  const resume = act('Riprendi', { emphasis: ButtonEmphasis.High })
  const back = act('Torna alla libreria')
  it('keeps the desktop order (way out first, High last) off the phone', () => {
    expect(orderActions([back, resume], false)).toEqual([back, resume])
  })
  it('on the phone puts the High first, or the safe action last beside one that loses', () => {
    expect(orderActions([back, resume], true)).toEqual([resume, back])
    const [c, r] = [cancel(), remove()]
    expect(orderActions([c, r], true)).toEqual([r, c])
    // The safe one may be the High («Salva e chiudi» under «Chiudi senza salvare»).
    const save = act('Salva e chiudi', { emphasis: ButtonEmphasis.High })
    const lose = act('Chiudi senza salvare', { loses: true })
    expect(orderActions([lose, save], true)).toEqual([lose, save])
  })
})

describe('initialAction', () => {
  it('beside an action that loses something, the safe one; else the High; else the first available', () => {
    const [c, r] = [cancel(), remove()]
    expect(initialAction([c, r])?.action).toBe(c)
    const high = act('Usa questa copertina', { emphasis: ButtonEmphasis.High })
    expect(initialAction([c, high])?.action).toBe(high)
    const off = act('Usa questa copertina', { emphasis: ButtonEmphasis.High, disabled: true })
    expect(initialAction([c, off])?.action).toBe(c)
    expect(initialAction([{ ...c, disabled: true }])).toBeUndefined()
    // Never an action that loses something, even with the safe one unavailable.
    const lose = act('Chiudi senza salvare', { emphasis: ButtonEmphasis.High, loses: true })
    expect(initialAction([lose, { ...high, disabled: true }])).toBeUndefined()
    // Every action loses something (the only way out): the first available one, as the card draws.
    expect(initialAction([lose])?.action).toBe(lose)
    expect(initialAction([{ ...lose, disabled: true }])).toBeUndefined()
  })

  it('an action marked `first` is the safe one, over the High; not while unavailable', () => {
    const later = act('Decidi dopo', { first: true })
    const high = act('Usa questa copertina', { emphasis: ButtonEmphasis.High })
    expect(initialAction([later, high])).toEqual({ action: later, why: 'safe' })
    expect(initialAction([{ ...later, disabled: true }, high])?.action).toBe(high)
  })
})

// A screen (its own nav scope, `back` spied) with an opener and the Dialog.
async function screen(props: Record<string, unknown>, slots: Record<string, () => unknown> = {}) {
  const open = ref(false)
  const exit = vi.fn()
  const screenBack = vi.fn()
  track(
    mount(
      defineComponent({
        setup() {
          const root = ref<HTMLElement | null>(null)
          useNavScope(root, { back: screenBack })
          return () =>
            h('main', { ref: root }, [
              h('button', { 'data-opener': '', onClick: () => (open.value = true) }, 'Open'),
              h(
                Dialog,
                {
                  title: 'Eliminare lo slot 3?',
                  text: 'Il salvataggio non si può recuperare.',
                  open: open.value,
                  'onUpdate:open': (v: boolean) => (open.value = v),
                  onExit: exit,
                  ...props,
                },
                slots,
              ),
            ])
        },
      }),
      { attachTo: document.body },
    ),
  )
  await settle()
  const opener = document.querySelector<HTMLElement>('[data-opener]')!
  opener.focus()
  dispatchNav('confirm')
  await settle()
  return { open, exit, screenBack, opener }
}

describe('Dialog', () => {
  it('a destructive confirmation focuses the safe action; B is the safe exit, the screen gets nothing, the focus goes back', async () => {
    const [c, r] = [cancel(), remove()]
    const { open, exit, screenBack, opener } = await screen({
      tone: DialogTone.Danger,
      icon: false,
      actions: [c, r],
    })
    expect(open.value).toBe(true)
    expect(document.activeElement).toBe(button('Annulla'))
    // The Kit draws a destructive confirmation as an alertdialog (preview «Eliminare lo slot 3?»).
    expect(document.querySelector('[role="alertdialog"]')).not.toBeNull()
    dispatchNav('back')
    await settle()
    expect(exit).toHaveBeenCalledTimes(1)
    expect(open.value).toBe(false)
    expect(screenBack).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(opener)
  })

  it('the d-pad moves between its actions and stays inside; A runs the focused one', async () => {
    const [c, r] = [cancel(), remove()]
    await screen({ actions: [c, r] })
    const [x, annulla, elimina] = [button(''), button('Annulla')!, button('Elimina lo slot')!]
    place(x!, 400, 0)
    place(annulla, 200, 100)
    place(elimina, 300, 100)
    dispatchNav('right')
    expect(document.activeElement).toBe(elimina)
    dispatchNav('down')
    expect(document.activeElement).toBe(elimina)
    expect(all('[data-opener]')[0]).not.toBe(document.activeElement)
    dispatchNav('confirm')
    expect(r.run).toHaveBeenCalledTimes(1)
  })

  it('the × is a safe exit, and a Warning is an alertdialog described by its text', async () => {
    const { exit, open } = await screen({ tone: DialogTone.Warning, actions: [cancel()] })
    const dialog = document.querySelector('[role="alertdialog"]')!
    const text = document.querySelector('[data-slot="ed-dialog__text"]')!
    expect(dialog.getAttribute('aria-describedby')).toBe(text.id)
    expect(dialog.getAttribute('aria-labelledby')).toBe(
      document.querySelector('[data-slot="ed-dialog__title"]')!.id,
    )
    all('button')
      .find(b => b.getAttribute('aria-label') === 'Close')!
      .click()
    await settle()
    expect(exit).toHaveBeenCalledTimes(1)
    expect(open.value).toBe(false)
  })

  it('locked (no safe exit): no ×, and neither B nor Esc closes it; its action does', async () => {
    const choose = act('Usa il backup', {
      emphasis: ButtonEmphasis.High,
      run: vi.fn(),
    })
    const { open, exit, screenBack } = await screen({
      tone: DialogTone.Danger,
      locked: true,
      actions: [choose],
    })
    expect(all('button').some(b => b.getAttribute('aria-label') === 'Close')).toBe(false)
    dispatchNav('back')
    document.activeElement?.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Escape',
        code: 'Escape',
        bubbles: true,
        cancelable: true,
      }),
    )
    await settle()
    expect(open.value).toBe(true)
    expect(exit).not.toHaveBeenCalled()
    expect(screenBack).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(button('Usa il backup'))
  })

  // A press on the scrim: Reka reads a pointerdown outside the panel.
  const scrim = async (on: Element = document.body) => {
    await new Promise(r => setTimeout(r, 10))
    on.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
    await settle()
  }

  it('a press on a Snackbar over the scrim leaves it open; one on the scrim still closes it', async () => {
    const { open, exit } = await screen({ actions: [cancel()] })
    const host = document.createElement('div')
    host.dataset.slot = 'ed-snackbar-host'
    host.innerHTML = '<div data-slot="ed-snackbar"><button>Chiudi</button></div>'
    document.body.append(host)
    await scrim(host.querySelector('button')!)
    expect(exit).not.toHaveBeenCalled()
    expect(open.value).toBe(true)
    await scrim()
    expect(exit).toHaveBeenCalledTimes(1)
    expect(open.value).toBe(false)
  })

  it('a press on the scrim is the way out of a Dialog away from the game', async () => {
    const { open, exit } = await screen({ actions: [cancel()] })
    await scrim()
    expect(exit).toHaveBeenCalledTimes(1)
    expect(open.value).toBe(false)
  })

  it('Ridisegno 17: overGame stays open on Esc and on the scrim; B is still its way out', async () => {
    const { open, exit } = await screen({ overGame: true, actions: [cancel()] })
    const esc = () =>
      document.activeElement?.dispatchEvent(
        new KeyboardEvent('keydown', {
          key: 'Escape',
          code: 'Escape',
          bubbles: true,
          cancelable: true,
        }),
      )
    esc()
    await scrim()
    expect(open.value).toBe(true)
    expect(exit).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(button('Annulla'))
    dispatchNav('back')
    await settle()
    expect(exit).toHaveBeenCalledTimes(1)
    expect(open.value).toBe(false)
  })

  it('Ridisegno 17: the texts slot sits in the titles column and describes the Dialog', async () => {
    await screen(
      { text: undefined, actions: [cancel()] },
      { texts: () => [h('p', 'Pocket Quest Advance.gba'), h('p', 'Il file non si legge.')] },
    )
    const dialog = document.querySelector('[role="dialog"]')!
    const texts = document.querySelector('[data-slot="ed-dialog__texts"]')!
    expect(texts.parentElement?.dataset.slot).toBe('ed-dialog__titles')
    expect(dialog.getAttribute('aria-describedby')).toBe(texts.id)
    expect(texts.textContent).toContain('Il file non si legge.')
  })

  it('Ridisegno 26: a busy action turns and drops a second press', async () => {
    const r = remove()
    await screen({ tone: DialogTone.Danger, actions: [cancel(), { ...r, busy: true }] })
    const busy = button('Elimina lo slot')!
    expect(busy.getAttribute('aria-busy')).toBe('true')
    busy.click()
    expect(r.run).not.toHaveBeenCalled()
  })

  it('an error note is an alert', async () => {
    await screen({ note: 'Non riuscito.', noteTone: NoteTone.Error })
    expect(document.querySelector('[data-slot="ed-dialog__note"]')?.getAttribute('role')).toBe(
      'alert',
    )
  })

  it('an unavailable action is aria-disabled, tied to the note, and does nothing', async () => {
    const use = act('Usa questa copertina', { emphasis: ButtonEmphasis.High, disabled: true })
    await screen({ actions: [cancel(), use], note: 'Scegli prima una copertina.' })
    const off = button('Usa questa copertina')!
    expect(off.getAttribute('aria-disabled')).toBe('true')
    const note = document.getElementById(off.getAttribute('aria-describedby')!)
    expect(note?.textContent).toContain('Scegli prima una copertina.')
    // The first focus skips it for the first available action.
    expect(document.activeElement).toBe(button('Annulla'))
    off.click()
    expect(use.run).not.toHaveBeenCalled()
  })

  it('on the phone the safe action goes last in the DOM, under the thumb, with the focus on it', async () => {
    phone()
    await screen({ actions: [cancel(), remove()] })
    const foot = document.querySelector('[data-slot="ed-dialog__foot"]')!
    expect([...foot.querySelectorAll('button')].map(b => b.textContent?.trim())).toEqual([
      'Elimina lo slot',
      'Annulla',
    ])
    expect(document.activeElement).toBe(button('Annulla'))
  })

  it('on the phone on its side it is the landscape window: no handle, the actions in the desktop order', async () => {
    phone(true)
    await screen({ actions: [cancel(), remove()] })
    expect(document.querySelector('[data-slot="ed-dialog__handle"]')).toBeNull()
    const foot = document.querySelector('[data-slot="ed-dialog__foot"]')!
    expect([...foot.querySelectorAll('button')].map(b => b.textContent?.trim())).toEqual([
      'Annulla',
      'Elimina lo slot',
    ])
    expect(document.activeElement).toBe(button('Annulla'))
  })

  it('on the phone upright, the focus the dialog takes after its mount is not sent back behind it', async () => {
    // Reka moves the focus in once the panel is mounted; a browser can do that after the panel's
    // own first tick. The panel reading «phone» at its mount is no turn of the phone: it must not
    // give the focus back to what had it then («Riprendi» behind the sheet).
    phone()
    const behind = document.createElement('button')
    behind.textContent = 'Riprendi'
    document.body.append(behind)
    behind.focus()
    track(
      mount(
        defineComponent({
          setup: () => () => h(DialogPanel, { title: 'Adatta la copertina', actions: [cancel()] }),
        }),
        { attachTo: document.body },
      ),
    )
    await Promise.resolve()
    button('Annulla')!.focus()
    await settle()
    expect(document.activeElement).toBe(button('Annulla'))
    behind.remove()
  })

  it('on its side the title, the text and the body scroll together, the actions stay out of it (UX 57)', async () => {
    phone(true)
    await screen({ actions: [cancel(), remove()] }, { default: () => [h('p', 'Corpo')] })
    const scroll = document.querySelector('[data-slot="ed-dialog__scroll"]')!
    expect(scroll.querySelector('[data-slot="ed-dialog__title"]')).not.toBeNull()
    expect(scroll.querySelector('[data-slot="ed-dialog__body"]')?.textContent).toBe('Corpo')
    expect(scroll.querySelector('[data-slot="ed-dialog__foot"]')).toBeNull()
    expect(document.querySelector('[data-slot="ed-dialog__foot"]')).not.toBeNull()
    // The first focus still lands on the safe action in the fixed foot.
    expect(document.activeElement).toBe(button('Annulla'))
  })

  it('turning the phone while it is open switches between the sheet and the landscape window', async () => {
    const { turn, listening } = phone(false)
    const { open } = await screen({ drag: true, actions: [cancel(), remove()] })
    const order = () =>
      [...document.querySelectorAll('[data-slot="ed-dialog__foot"] button')].map(b =>
        b.textContent?.trim(),
      )
    const handle = () => document.querySelector('[data-slot="ed-dialog__handle"]')
    expect(handle()).not.toBeNull()
    expect(order()).toEqual(['Elimina lo slot', 'Annulla'])
    turn(true)
    await settle()
    expect(handle()).toBeNull()
    expect(order()).toEqual(['Annulla', 'Elimina lo slot'])
    expect(document.activeElement).toBe(button('Annulla'))
    turn(false)
    await settle()
    expect(handle()).not.toBeNull()
    expect(order()).toEqual(['Elimina lo slot', 'Annulla'])
    expect(document.activeElement).toBe(button('Annulla'))
    open.value = false
    await settle()
    expect(listening()).toBe(0)
  })

  it('a choice in the body takes the first focus on its chosen value', async () => {
    const value = ref('b')
    await screen(
      {
        title: 'Copertina',
        actions: [act('Usa questa copertina', { emphasis: ButtonEmphasis.High })],
      },
      {
        default: () =>
          h(
            ImagePick,
            {
              label: 'Copertina',
              modelValue: value.value,
              'onUpdate:modelValue': (v: string) => (value.value = v),
            },
            {
              default: () =>
                ['a', 'b'].map(v => h(ImagePickOption, { key: v, value: v, caption: v })),
              add: () => h(ImagePickAdd, () => 'Scegli un’immagine…'),
            },
          ),
      },
    )
    const chosen = document.querySelector('[data-slot="ed-imagepick__opt"][data-state="checked"]')
    expect(document.activeElement).toBe(chosen)
  })
})

describe('ImagePick', () => {
  async function pick() {
    const value = ref('a')
    const add = vi.fn()
    await screen(
      { title: 'Copertina', actions: [cancel()] },
      {
        default: () =>
          h(
            ImagePick,
            {
              label: 'Copertina',
              modelValue: value.value,
              'onUpdate:modelValue': (v: string) => (value.value = v),
            },
            {
              default: () =>
                ['a', 'b', 'c'].map(v =>
                  h(ImagePickOption, { key: v, value: v, caption: `c-${v}`, detail: 'd' }),
                ),
              add: () => h(ImagePickAdd, { onClick: add }, () => 'Scegli un’immagine…'),
            },
          ),
      },
    )
    const opts = all('[data-slot="ed-imagepick__opt"]')
    const addButton = document.querySelector<HTMLElement>('[data-slot="ed-imagepick__add"]')!
    opts.forEach((o, i) => place(o, i * 100, 100))
    place(addButton, 300, 100)
    return { value, opts, add, addButton }
  }

  it('the d-pad moves the focus without choosing; A chooses the focused image', async () => {
    const { value, opts } = await pick()
    expect(opts[0]?.getAttribute('role')).toBe('radio')
    expect(document.activeElement).toBe(opts[0])
    dispatchNav('right')
    expect(document.activeElement).toBe(opts[1])
    expect(value.value).toBe('a')
    dispatchNav('confirm')
    await settle()
    expect(value.value).toBe('b')
    expect(opts[1]?.getAttribute('aria-checked')).toBe('true')
  })

  it('the place for one’s own image is after the group, reached by the d-pad and pressed with A', async () => {
    const { add, addButton } = await pick()
    expect(document.querySelector('[role="radiogroup"]')?.contains(addButton)).toBe(false)
    dispatchNav('right')
    dispatchNav('right')
    dispatchNav('right')
    expect(document.activeElement).toBe(addButton)
    dispatchNav('confirm')
    expect(add).toHaveBeenCalledTimes(1)
  })
})

describe('Dialog, first focus and description', () => {
  it('with the safe action unavailable, the panel itself takes the first focus, never the action that loses', async () => {
    const lose = act('Chiudi senza salvare', { emphasis: ButtonEmphasis.High, loses: true })
    const save = act('Salva e chiudi', { emphasis: ButtonEmphasis.High, disabled: true })
    await screen({ tone: DialogTone.Warning, actions: [lose, save] })
    const panel = document.querySelector('[data-slot="ed-dialog"]')
    expect(document.activeElement).toBe(panel)
    expect(panel?.getAttribute('aria-labelledby')).toBe(
      document.querySelector('[data-slot="ed-dialog__title"]')!.id,
    )
  })

  it('a body with no chosen value gives its first control the focus before a non-High action', async () => {
    await screen(
      {
        title: 'Ordina e filtra',
        text: undefined,
        actions: [act('Ripristina', { emphasis: ButtonEmphasis.Medium })],
      },
      { default: () => [h('button', { 'data-first': '' }, 'Mostra i nascosti')] },
    )
    expect(document.activeElement).toBe(document.querySelector('[data-first]'))
  })

  it('an alert with no text is described by its body', async () => {
    await screen(
      { tone: DialogTone.Danger, text: undefined, actions: [cancel()] },
      { default: () => [h('p', 'Il file è danneggiato.')] },
    )
    const dialog = document.querySelector('[role="alertdialog"]')!
    const body = document.querySelector('[data-slot="ed-dialog__body"]')!
    expect(dialog.getAttribute('aria-describedby')).toBe(body.id)
  })
})

describe('the phone’s sheet', () => {
  // A pointer event at a time (ms): the release's speed is the last move's.
  const at = (type: string, clientY: number, t: number) => {
    const e = new PointerEvent(type, { clientY, bubbles: true })
    Object.defineProperty(e, 'timeStamp', { value: t })
    return e
  }
  /** Drags by `dy` in `ms` (slow by default: no fling). */
  const drag = (handle: Element, dy: number, ms = 1000) => {
    handle.dispatchEvent(at('pointerdown', 0, 0))
    handle.dispatchEvent(at('pointermove', dy, ms))
    handle.dispatchEvent(at('pointerup', dy, ms))
  }
  const sheet = () => document.querySelector<HTMLElement>('[data-slot="ed-dialog"]')!
  const handle = () => document.querySelector('[data-slot="ed-dialog__handle"]')!

  it('dragged by its handle past a quarter of its height is a safe exit; short of it, it stays', async () => {
    phone()
    const { open, exit } = await screen({ drag: true, actions: [cancel()] })
    // The stubbed layout makes the sheet 10 tall: 2 is short of a quarter, 5 past it.
    drag(handle(), 2)
    await settle()
    expect(exit).not.toHaveBeenCalled()
    drag(handle(), 5)
    await settle()
    expect(exit).toHaveBeenCalledTimes(1)
    expect(open.value).toBe(false)
  })

  it('dragged up it goes to its full height, and back down to rest', async () => {
    phone()
    const { exit } = await screen({ drag: true, actions: [cancel()] })
    // The full height is the window's here (768, no max-height computed); at rest 10 tall.
    const full = `${window.innerHeight}px`
    drag(handle(), -500)
    await settle()
    expect(sheet().style.height).toBe(full)
    expect(sheet().style.transform).toBe('')
    // Short of half way back down it stays full; past it, back to its resting height.
    drag(handle(), 300)
    await settle()
    expect(sheet().style.height).toBe(full)
    drag(handle(), 500)
    await settle()
    expect(sheet().style.height).toBe('')
    expect(exit).not.toHaveBeenCalled()
  })

  it('a fling of 0.5 px/ms goes on the way it was thrown, however short', async () => {
    phone()
    const { exit } = await screen({ drag: true, actions: [cancel()] })
    drag(handle(), -3, 6)
    await settle()
    expect(sheet().style.height).toBe(`${window.innerHeight}px`)
    expect(exit).not.toHaveBeenCalled()
    // From full, a fling down lands at rest; from rest, it closes.
    drag(handle(), 3, 6)
    await settle()
    expect(sheet().style.height).toBe('')
    drag(handle(), 3, 6)
    await settle()
    expect(exit).toHaveBeenCalledTimes(1)
  })

  it('without `drag` a sheet has no handle', async () => {
    phone()
    await screen({ actions: [cancel()] })
    expect(document.querySelector('[data-slot="ed-dialog__handle"]')).toBeNull()
  })

  it('a cancelled pointer puts it back and never closes it', async () => {
    phone()
    const { open, exit } = await screen({ drag: true, actions: [cancel()] })
    const handle = document.querySelector('[data-slot="ed-dialog__handle"]')!
    handle.dispatchEvent(new PointerEvent('pointerdown', { clientY: 0, bubbles: true }))
    handle.dispatchEvent(new PointerEvent('pointermove', { clientY: 9, bubbles: true }))
    handle.dispatchEvent(new PointerEvent('pointercancel', { clientY: 9, bubbles: true }))
    await settle()
    expect(exit).not.toHaveBeenCalled()
    expect(open.value).toBe(true)
  })

  it('locked, it has no handle', async () => {
    phone()
    await screen({ locked: true, drag: true, actions: [cancel()] })
    expect(document.querySelector('[data-slot="ed-dialog__handle"]')).toBeNull()
  })

  // The layout a real browser computes: the settle's transition takes time, the page is zoomed.
  function computed({ settle = '0s', zoom = '1' }: { settle?: string; zoom?: string }) {
    const real = window.getComputedStyle.bind(window)
    vi.spyOn(window, 'getComputedStyle').mockImplementation((el, pseudo) => {
      const style = real(el, pseudo)
      return new Proxy(style, {
        get(target, key) {
          if (key === 'transitionDuration' && el.getAttribute('data-slot') === 'ed-dialog')
            return settle
          if (key === 'zoom' && el === document.documentElement) return zoom
          const value = Reflect.get(target, key) as unknown
          return typeof value === 'function' ? value.bind(target) : value
        },
      })
    })
  }

  it('fix round: a tap on its handle, which moves nothing, does not leave it stuck', async () => {
    phone()
    computed({ settle: '0.3s' })
    const { exit } = await screen({ drag: true, actions: [cancel()] })
    handle().dispatchEvent(at('pointerdown', 0, 0))
    handle().dispatchEvent(at('pointerup', 0, 10))
    await settle()
    // Dragged away now: it waits for its transition, then closes.
    drag(handle(), 5)
    await settle()
    sheet().dispatchEvent(new Event('transitionend'))
    await settle()
    expect(exit).toHaveBeenCalledTimes(1)
  })

  it('fix round: at a page zoom its full height is in CSS px', async () => {
    phone()
    computed({ zoom: '2' })
    await screen({ drag: true, actions: [cancel()] })
    drag(handle(), -500)
    await settle()
    expect(sheet().style.height).toBe(`${window.innerHeight / 2}px`)
  })

  it('fix round: a pause before letting go is no fling', async () => {
    phone()
    const { exit } = await screen({ drag: true, actions: [cancel()] })
    // 2 down in 2 ms is a fling (1 px/ms), short of a quarter: held 300 ms, it stays.
    handle().dispatchEvent(at('pointerdown', 0, 0))
    handle().dispatchEvent(at('pointermove', 2, 2))
    handle().dispatchEvent(at('pointerup', 2, 300))
    await settle()
    expect(exit).not.toHaveBeenCalled()
  })
})

describe('sheetStop', () => {
  // Full height 400, at rest 100: its resting place 300 under the full one.
  it('slow: closes past a quarter of its rest under it, goes full above half way, else rests', () => {
    expect(sheetStop(326, 300, 100, 0)).toBe(SheetStop.Close)
    expect(sheetStop(324, 300, 100, 0)).toBe(SheetStop.Rest)
    expect(sheetStop(160, 300, 100, 0)).toBe(SheetStop.Rest)
    expect(sheetStop(140, 300, 100, 0)).toBe(SheetStop.Full)
  })
  it('a fling of 0.5 px/ms goes on the way it was thrown', () => {
    expect(sheetStop(302, 300, 100, 0.5)).toBe(SheetStop.Close)
    expect(sheetStop(100, 300, 100, 0.5)).toBe(SheetStop.Rest)
    expect(sheetStop(298, 300, 100, -0.5)).toBe(SheetStop.Full)
    expect(sheetStop(310, 300, 100, -0.5)).toBe(SheetStop.Rest)
    expect(sheetStop(302, 300, 100, 0.49)).toBe(SheetStop.Rest)
  })
  it('a sheet already at its full height only rests or closes', () => {
    expect(sheetStop(0, 0, 400, -2)).toBe(SheetStop.Rest)
    expect(sheetStop(0, 0, 400, 0)).toBe(SheetStop.Rest)
  })
})

describe('Ridisegno 2 · 02: the basic Dialog', () => {
  // «Riavviare il gioco?» (a06-017): «Annulla», then «Riavvia» in danger ink, which loses progress.
  const restart = () => act('Riavvia', { tone: ButtonTone.DangerInk, loses: true })
  const foot = () =>
    [...document.querySelectorAll('[data-slot="ed-dialog__foot"] button')].map(b =>
      b.textContent?.trim(),
    )

  it('is an alertdialog with no × and no handle; on the phone too the confirmation is last', async () => {
    phone()
    await screen({ form: DialogForm.Basic, drag: true, actions: [cancel(), restart()] })
    expect(document.querySelector('[role="alertdialog"]')).not.toBeNull()
    expect(document.querySelector('[data-slot="ed-dialog__close"]')).toBeNull()
    expect(document.querySelector('[data-slot="ed-dialog__handle"]')).toBeNull()
    expect(foot()).toEqual(['Annulla', 'Riavvia'])
    // The safe choice takes the first focus (TV too: the same rule).
    expect(document.activeElement).toBe(button('Annulla'))
  })

  it('stacked, the confirmation goes on top', async () => {
    await screen({ form: DialogForm.Basic, stack: true, actions: [cancel(), restart()] })
    expect(foot()).toEqual(['Riavvia', 'Annulla'])
    expect(orderBasicActions([cancel(), restart()], false).map(a => a.label)).toEqual([
      'Annulla',
      'Riavvia',
    ])
  })

  it('stays basic on the phone on its side (not the landscape window)', async () => {
    phone(true)
    await screen({ form: DialogForm.Basic, actions: [cancel(), restart()] })
    expect(sheetClass()).toContain('w-(--d-dialog-basic-w)')
    expect(sheetClass()).not.toContain('w-dialog-landscape')
  })

  it('the title, the text and the body scroll inside the panel, the actions stay out of it', async () => {
    await screen(
      { form: DialogForm.Basic, text: 'Lungo', actions: [cancel(), restart()] },
      { default: () => [h('p', 'Corpo')] },
    )
    const scroll = document.querySelector('[data-slot="ed-dialog__scroll"]')!
    expect(scroll.className.split(' ')).toContain('overflow-y-auto')
    expect(scroll.className.split(' ')).not.toContain('contents')
    expect(scroll.querySelector('[data-slot="ed-dialog__text"]')?.textContent?.trim()).toBe('Lungo')
    expect(scroll.querySelector('[data-slot="ed-dialog__foot"]')).toBeNull()
    const body = scroll.querySelector('[data-slot="ed-dialog__body"]')!
    expect(body.className.split(' ')).toContain('shrink-0')
  })
})

const sheetClass = () => document.querySelector('[data-slot="ed-dialog"]')!.className

describe('Ridisegno 2 · 02: the full-screen Dialog', () => {
  const add = (more: Partial<DialogAction> = {}) =>
    act('Aggiungi', { emphasis: ButtonEmphasis.High, ...more })
  const head = () =>
    [...document.querySelector('[data-slot="ed-dialog__head"]')!.children].map(
      e => e.getAttribute('aria-label') ?? e.textContent?.trim(),
    )

  it('its head: the × «Annulla» first, the title, the High action last; no foot', async () => {
    phone()
    const a = add()
    const { exit } = await screen({
      form: DialogForm.Fullscreen,
      title: 'Aggiungi un codice',
      text: undefined,
      meta: 'Pocket Quest Advance',
      actions: [cancel(), a],
    })
    expect(head()).toEqual(['Cancel', 'Aggiungi un codicePocket Quest Advance', 'Aggiungi'])
    expect(document.querySelector('[data-slot="ed-dialog__foot"]')).toBeNull()
    expect(document.querySelector('[data-slot="ed-dialog__close"]')).toBeNull()
    button('Aggiungi')!.click()
    expect(a.run).toHaveBeenCalledTimes(1)
    all('button')
      .find(b => b.getAttribute('aria-label') === 'Cancel')!
      .click()
    await settle()
    expect(exit).toHaveBeenCalledTimes(1)
  })

  it('its action unavailable until the data is there, tied to why', async () => {
    const a = add({ disabled: true })
    await screen({
      form: DialogForm.Fullscreen,
      note: 'Scrivi il codice.',
      actions: [a],
    })
    const why = document.querySelector('[data-slot="ed-dialog__note"] [id]')!
    expect(button('Aggiungi')!.getAttribute('aria-describedby')).toBe(why.id)
    button('Aggiungi')!.click()
    expect(a.run).not.toHaveBeenCalled()
  })
})

describe('Ridisegno 2 · 02: motion', () => {
  const scrim = () => document.querySelector('[data-slot="ed-scrim"]')!

  it('the window enters from 0.96, the scrim fades; the entry goes once played', async () => {
    await screen({ actions: [cancel()] })
    expect(sheetClass().split(' ')).toContain('ed-enter-dialog')
    expect(scrim().className.split(' ')).toContain('ed-enter-scrim')
    const panel = document.querySelector('[data-slot="ed-dialog"]')!
    panel.dispatchEvent(new Event('animationend'))
    await settle()
    expect(sheetClass()).not.toContain('ed-enter-dialog')
  })

  it('the phone’s sheet rises; the basic Dialog fades in there too', async () => {
    phone()
    await screen({ actions: [cancel()] })
    expect(sheetClass().split(' ')).toContain('ed-enter-sheet')
  })

  it('the basic Dialog on the phone enters as a window', async () => {
    phone()
    await screen({ form: DialogForm.Basic, actions: [cancel()] })
    expect(sheetClass().split(' ')).toContain('ed-enter-dialog')
  })

  it('fix round: closing, it takes no more presses: «Carica» twice runs once, B after it is no way out', async () => {
    const run = vi.fn()
    const holder: { open?: { value: boolean } } = {}
    const load = act('Carica', {
      emphasis: ButtonEmphasis.High,
      run: () => {
        run()
        holder.open!.value = false
      },
    })
    const { open, exit } = await screen({ actions: [cancel(), load] })
    holder.open = open
    const button = [...document.querySelectorAll<HTMLElement>('button')].find(
      b => b.textContent?.trim() === 'Carica',
    )!
    button.click()
    await nextTick()
    button.click()
    expect(run).toHaveBeenCalledTimes(1)
    dispatchNav('back')
    expect(exit).not.toHaveBeenCalled()
  })
})

describe('Ridisegno 2 · 02: never a sheet over a sheet', () => {
  it('the «…» sheet is gone before its confirmation opens', async () => {
    const menu = ref(true)
    const confirm = ref(false)
    const flow = dialogHandoff()
    let bothAtOnce = false
    track(
      mount(
        defineComponent({
          setup() {
            return () => [
              h(
                Dialog,
                {
                  title: 'Notifiche',
                  open: menu.value,
                  'onUpdate:open': (v: boolean) => (menu.value = v),
                  onClosed: flow.closed,
                  actions: [
                    act('Elimina tutte…', {
                      run: () =>
                        flow.handoff(
                          () => (menu.value = false),
                          () => (confirm.value = true),
                        ),
                    }),
                  ],
                },
                { default: () => h('p', 'Menu') },
              ),
              h(Dialog, {
                title: 'Eliminare tutte le notifiche?',
                form: DialogForm.Basic,
                open: confirm.value,
                'onUpdate:open': (v: boolean) => {
                  confirm.value = v
                },
                actions: [cancel()],
              }),
            ]
          },
        }),
        { attachTo: document.body },
      ),
    )
    await settle()
    button('Elimina tutte…')!.click()
    // Right after the press only the sheet is closing: the confirmation waits for its `closed`.
    expect(confirm.value).toBe(false)
    for (let i = 0; i < 10; i++) {
      await nextTick()
      if (all('[data-slot="ed-dialog"]').length > 1) bothAtOnce = true
    }
    expect(bothAtOnce).toBe(false)
    expect(confirm.value).toBe(true)
    expect(document.querySelector('[role="alertdialog"]')).not.toBeNull()
    expect(button('Elimina tutte…')).toBeUndefined()
  })
})
