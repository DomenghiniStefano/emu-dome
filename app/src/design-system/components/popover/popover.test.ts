import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import { mount } from '@vue/test-utils'
import { RotateCcw } from '@lucide/vue'
import { dispatchNav, useNavScope } from '@/nav'
import { nextMillisecond, place, track, useNavHarness } from '@/design-system/components/navHarness'
import { Button, ButtonEmphasis } from '@/design-system/components/button'
import { RadioGroup, RadioGroupItem } from '@/design-system/components/radio-group'
import { Switch } from '@/design-system/components/switch'
import GroupLabel from './GroupLabel.vue'
import Popover from './Popover.vue'
import PopoverPanel from './PopoverPanel.vue'

useNavHarness()

const settle = async () => {
  for (let i = 0; i < 6; i++) await nextTick()
}
const button = (text: string) =>
  [...document.querySelectorAll<HTMLElement>('button')].find(b => b.textContent?.trim() === text)

afterEach(() => {
  delete document.documentElement.dataset.density
})

// A screen (its nav scope, `back` spied) with «Ordina» and its Popover: «Ordina per» (Nome chosen)
// and «Ripristina» in the foot; a button after it on the page.
async function screen(body?: () => unknown, sheetEmphasis?: ButtonEmphasis) {
  const open = ref(false)
  const sort = ref('name')
  const reset = vi.fn()
  const screenBack = vi.fn()
  track(
    mount(
      defineComponent({
        setup() {
          const root = ref<HTMLElement | null>(null)
          useNavScope(root, { back: screenBack })
          return () =>
            h('main', { ref: root }, [
              h(
                Popover,
                {
                  title: 'Ordina e filtra',
                  action: { label: 'Ripristina', icon: RotateCcw, sheetEmphasis, run: reset },
                  open: open.value,
                  'onUpdate:open': (v: boolean) => (open.value = v),
                },
                {
                  trigger: () => h(Button, () => 'Ordina'),
                  default:
                    body ??
                    (() => [
                      h(GroupLabel, () => 'Ordina per'),
                      h(
                        RadioGroup,
                        {
                          label: 'Ordina per',
                          modelValue: sort.value,
                          'onUpdate:modelValue': (v: string) => (sort.value = v),
                        },
                        () => [
                          h(RadioGroupItem, { value: 'recent' }, () => 'Giocati di recente'),
                          h(RadioGroupItem, { value: 'name' }, () => 'Nome'),
                        ],
                      ),
                    ]),
                },
              ),
              h('button', { 'data-after': '' }, 'Dopo'),
            ])
        },
      }),
      { attachTo: document.body },
    ),
  )
  await settle()
  // Vue drops the trigger's click when Button's capture guard runs first in the millisecond the
  // trigger's handler was attached (`e._vts <= invoker.attached`): the panel then never opened.
  nextMillisecond()
  const trigger = button('Ordina')!
  trigger.focus()
  return { open, reset, screenBack, trigger }
}

describe('Popover on the desktop', () => {
  it('opens on A, named by its title, with the focus on the chosen value; B closes it and the focus goes back', async () => {
    const { open, screenBack, trigger } = await screen()
    expect(trigger.getAttribute('aria-haspopup')).toBe('dialog')
    dispatchNav('confirm')
    await settle()
    expect(open.value).toBe(true)
    expect(trigger.getAttribute('aria-expanded')).toBe('true')
    const panel = document.querySelector('[data-slot="ed-popover"]')!
    expect(document.getElementById(panel.getAttribute('aria-labelledby')!)?.textContent).toBe(
      'Ordina e filtra',
    )
    expect((document.activeElement as HTMLInputElement).value).toBe('name')
    dispatchNav('back')
    await settle()
    expect(open.value).toBe(false)
    expect(screenBack).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(trigger)
  })

  it('its foot action is reached with the d-pad and run with A', async () => {
    const { reset } = await screen()
    dispatchNav('confirm')
    await settle()
    const action = button('Ripristina')!
    place(document.activeElement!, 0, 100)
    place(action, 0, 200)
    dispatchNav('down')
    expect(document.activeElement).toBe(action)
    dispatchNav('confirm')
    expect(reset).toHaveBeenCalledTimes(1)
  })

  it('Tab on its last control closes it (no loop back to the first) and goes back to its button', async () => {
    const { open, trigger } = await screen()
    dispatchNav('confirm')
    await settle()
    const last = button('Ripristina')!
    last.focus()
    const tab = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true })
    last.dispatchEvent(tab)
    await settle()
    expect(tab.defaultPrevented).toBe(true)
    expect(open.value).toBe(false)
    expect(document.activeElement).toBe(trigger)
  })

  it('Tab on a control before the last moves on inside it', async () => {
    const { open } = await screen()
    dispatchNav('confirm')
    await settle()
    const tab = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true })
    document.activeElement!.dispatchEvent(tab)
    await settle()
    expect(tab.defaultPrevented).toBe(false)
    expect(open.value).toBe(true)
  })

  it('the focus leaving it (Tab past its last control) closes it and goes back to its button', async () => {
    const { open, trigger } = await screen()
    dispatchNav('confirm')
    await settle()
    document.querySelector<HTMLElement>('[data-after]')!.focus()
    await settle()
    expect(open.value).toBe(false)
    expect(document.activeElement).toBe(trigger)
  })

  it('the focus going to a Dialog opened over it keeps it open', async () => {
    const { open } = await screen()
    dispatchNav('confirm')
    await settle()
    const dialog = document.createElement('div')
    dialog.setAttribute('role', 'dialog')
    const inside = document.createElement('button')
    dialog.append(inside)
    document.body.append(dialog)
    inside.focus()
    await settle()
    expect(open.value).toBe(true)
    dialog.remove()
  })
})

describe('Popover, focus', () => {
  it('a press outside closes it and gives the focus back to its button', async () => {
    const { open, trigger } = await screen()
    dispatchNav('confirm')
    await settle()
    const after = document.querySelector<HTMLElement>('[data-after]')!
    // Reka listens for a press outside from the next task after opening.
    await new Promise(r => setTimeout(r, 20))
    after.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
    await settle()
    expect(open.value).toBe(false)
    expect(document.activeElement).toBe(trigger)
  })

  it('on the phone a body of switches, none on, gives the first switch the focus, never «Ripristina»', async () => {
    document.documentElement.dataset.density = 'touch'
    await screen(() => [
      h(GroupLabel, () => 'Mostra'),
      h(Switch, () => 'Anche i giochi nascosti'),
      h(Switch, () => 'Solo i preferiti'),
    ])
    button('Ordina')!.click()
    await settle()
    const first = document.querySelector('[data-slot="ed-dialog__body"] input')
    expect(document.activeElement).toBe(first)
  })
})

// Ridisegno 29: the game toolbar's panels hang from a button that never takes the focus from the
// game (`opener`), or from a point of the window (its options at the pointer).
describe('Popover hung from an opener', () => {
  async function toolbar() {
    const open = ref(false)
    const speed = ref('normal')
    const opener = ref<HTMLElement | null>(null)
    track(
      mount(
        defineComponent({
          setup() {
            return () =>
              h('section', [
                h('button', { ref: opener, tabindex: -1 }, 'Velocità'),
                h(
                  Popover,
                  {
                    title: 'Velocità',
                    opener: opener.value,
                    open: open.value,
                    'onUpdate:open': (v: boolean) => (open.value = v),
                  },
                  () =>
                    h(
                      RadioGroup,
                      {
                        label: 'Velocità',
                        modelValue: speed.value,
                        'onUpdate:modelValue': (v: string) => (speed.value = v),
                      },
                      () => [
                        h(RadioGroupItem, { value: 'normal' }, () => 'Normale'),
                        h(RadioGroupItem, { value: 'fast' }, () => 'Veloce'),
                      ],
                    ),
                ),
              ])
          },
        }),
        { attachTo: document.body },
      ),
    )
    await settle()
    return { open, opener }
  }

  it('opens placed at its opener with the focus on the chosen value; B closes it and gives the focus to nobody', async () => {
    const { open } = await toolbar()
    expect(document.querySelector('[aria-haspopup="dialog"]')).toBeNull()
    open.value = true
    await settle()
    await vi.waitFor(() => {
      const wrapper = document.querySelector<HTMLElement>('[data-reka-popper-content-wrapper]')
      expect(wrapper?.style.transform).not.toContain('-200%')
    })
    expect((document.activeElement as HTMLInputElement).value).toBe('normal')
    dispatchNav('back')
    await settle()
    expect(open.value).toBe(false)
    expect(document.activeElement).toBe(document.body)
  })

  it('a press on its opener is not «outside»: the opener decides', async () => {
    const { open, opener } = await toolbar()
    open.value = true
    await settle()
    await new Promise(r => setTimeout(r, 20))
    opener.value!.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
    await settle()
    expect(open.value).toBe(true)
  })
})

describe('Popover on the phone', () => {
  it('opens as a Dialog with the same body, its action Medium; B closes it', async () => {
    document.documentElement.dataset.density = 'touch'
    const { open, screenBack } = await screen()
    button('Ordina')!.click()
    await settle()
    const dialog = document.querySelector('[role="dialog"][data-slot="ed-dialog"]')!
    expect(dialog.textContent).toContain('Ordina per')
    const foot = dialog.querySelector('[data-slot="ed-dialog__foot"]')!
    expect(foot.textContent).toContain('Ripristina')
    expect(foot.querySelector('[data-slot="ed-btn"]')?.getAttribute('data-emphasis')).toBe('medium')
    expect((document.activeElement as HTMLInputElement).value).toBe('name')
    dispatchNav('back')
    await settle()
    expect(open.value).toBe(false)
    expect(screenBack).not.toHaveBeenCalled()
  })

  it('the action asks for Low in the sheet (the library’s filters, r02-l03-p)', async () => {
    document.documentElement.dataset.density = 'touch'
    await screen(undefined, ButtonEmphasis.Low)
    button('Ordina')!.click()
    await settle()
    const foot = document.querySelector('[role="dialog"] [data-slot="ed-dialog__foot"]')!
    expect(foot.querySelector('[data-slot="ed-btn"]')?.getAttribute('data-emphasis')).toBe('low')
  })
})

describe('PopoverPanel on its own', () => {
  it('puts the `action` slot at the head end, after the title', () => {
    const w = mount(PopoverPanel, {
      props: { title: 'Disposizione degli schermi' },
      slots: { action: () => h('button', 'Riduci'), default: () => 'corpo' },
    })
    const head = w.find('[data-slot="ed-popover__head"]')
    expect(head.element.lastElementChild?.textContent).toBe('Riduci')
    expect(head.find('h2').text()).toBe('Disposizione degli schermi')
    w.unmount()
  })

  // `stretch` is a look (the body's height): proven on a render, not here (review 20, item 18):
  // the screens editor's headless shots on a short window, the foot in view and the body scrolled.

  it('draws no head, so no `action`, without a title', () => {
    const w = mount(PopoverPanel, {
      slots: { action: () => h('button', 'Riduci'), default: () => 'corpo' },
    })
    expect(w.find('[data-slot="ed-popover__head"]').exists()).toBe(false)
    expect(w.text()).not.toContain('Riduci')
    w.unmount()
  })
})
