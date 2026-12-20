import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import { mount } from '@vue/test-utils'
import { RotateCcw } from '@lucide/vue'
import { dispatchNav, useNavScope } from '@/nav'
import { place, track, useNavHarness } from '@/design-system/components/navHarness'
import { Button } from '@/design-system/components/button'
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
async function screen(body?: () => unknown) {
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
                  action: { label: 'Ripristina', icon: RotateCcw, run: reset },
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

describe('Popover on the phone', () => {
  it('opens as a Dialog with the same body, its action Medium; B closes it', async () => {
    document.documentElement.dataset.density = 'touch'
    const { open, screenBack } = await screen()
    button('Ordina')!.click()
    await settle()
    const dialog = document.querySelector('[role="dialog"][data-slot="ed-dialog"]')!
    expect(dialog.textContent).toContain('Ordina per')
    expect(dialog.querySelector('[data-slot="ed-dialog__foot"]')?.textContent).toContain(
      'Ripristina',
    )
    expect((document.activeElement as HTMLInputElement).value).toBe('name')
    dispatchNav('back')
    await settle()
    expect(open.value).toBe(false)
    expect(screenBack).not.toHaveBeenCalled()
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

  it('`stretch`: the body has no height of its own and fills the panel; without it the Kit cap', () => {
    const body = (stretch: boolean) => {
      const w = mount(PopoverPanel, { props: { stretch }, slots: { default: () => 'corpo' } })
      const cls = w.find('[data-slot="ed-popover__body"]').classes()
      w.unmount()
      return cls
    }
    expect(body(true)).toEqual(expect.arrayContaining(['max-h-none', 'min-h-0', 'flex-1']))
    expect(body(true)).not.toContain('max-h-popover-body')
    expect(body(false)).toContain('max-h-popover-body')
  })
})
