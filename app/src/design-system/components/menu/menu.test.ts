import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import { mount } from '@vue/test-utils'
import { Ellipsis, Image, Trash2 } from '@lucide/vue'
import { dispatchNav, useNavScope } from '@/nav'
import { place, track, useNavHarness } from '@/design-system/components/navHarness'
import { Button, ButtonEmphasis } from '@/design-system/components/button'
import { Dialog } from '@/design-system/components/dialog'
import Menu from './Menu.vue'
import MenuItem from './MenuItem.vue'
import MenuPanel from './MenuPanel.vue'
import MenuSeparator from './MenuSeparator.vue'
import { MenuItemTone } from './variants'

useNavHarness()

const settle = async () => {
  for (let i = 0; i < 6; i++) await nextTick()
}
const items = () => [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')]

afterEach(() => {
  delete document.documentElement.dataset.density
  delete document.documentElement.dataset.layout
})

// A screen (its nav scope, `back` spied) with a game's «…» and its Menu: «Scegli la copertina…»,
// «Esporta i salvataggi» unavailable, then «Elimina i salvataggi…» after the separator.
async function screen(note?: string) {
  const open = ref(false)
  const confirm = ref(false)
  const chosen = vi.fn((what: string) => what === 'delete' && (confirm.value = true))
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
                Menu,
                {
                  label: 'Azioni sul gioco',
                  title: 'Pocket Quest Advance',
                  meta: 'Game Boy Advance',
                  note,
                  open: open.value,
                  'onUpdate:open': (v: boolean) => (open.value = v),
                },
                {
                  trigger: () => h(Button, { icon: Ellipsis, label: 'Altre azioni' }),
                  default: () => [
                    h(
                      MenuItem,
                      { icon: Image, onSelect: () => chosen('cover') },
                      () => 'Scegli la copertina…',
                    ),
                    h(
                      MenuItem,
                      {
                        disabled: true,
                        hint: 'Ancora nessun salvataggio',
                        onSelect: () => chosen('export'),
                      },
                      () => 'Esporta i salvataggi',
                    ),
                    h(MenuSeparator),
                    h(
                      MenuItem,
                      { icon: Trash2, tone: MenuItemTone.Danger, onSelect: () => chosen('delete') },
                      () => 'Elimina i salvataggi…',
                    ),
                  ],
                },
              ),
              // «Elimina i salvataggi…» asks first (Kit «Menu»).
              h(Dialog, {
                title: 'Eliminare i salvataggi?',
                open: confirm.value,
                'onUpdate:open': (v: boolean) => (confirm.value = v),
                actions: [
                  {
                    label: 'Annulla',
                    emphasis: ButtonEmphasis.Low,
                    run: () => (confirm.value = false),
                  },
                ],
              }),
            ])
        },
      }),
      { attachTo: document.body },
    ),
  )
  await settle()
  const trigger = document.querySelector<HTMLElement>('button[aria-label="Altre azioni"]')!
  trigger.focus()
  return { open, confirm, chosen, screenBack, trigger }
}

/** The open item «Elimina i salvataggi…» chosen with A: its confirmation takes the focus, and
 * «Annulla» gives it back to the «…» (the item is gone by then). */
async function deleteThenCancel(trigger: HTMLElement, confirm: { value: boolean }) {
  items()
    .find(i => i.textContent?.includes('Elimina'))!
    .focus()
  dispatchNav('confirm')
  await settle()
  expect(confirm.value).toBe(true)
  const cancel = [...document.querySelectorAll<HTMLElement>('[aria-modal] button')].find(
    b => b.textContent?.trim() === 'Annulla',
  )
  expect(document.activeElement).toBe(cancel)
  dispatchNav('confirm')
  await settle()
  expect(confirm.value).toBe(false)
  expect(document.activeElement).toBe(trigger)
}

function placeItems() {
  items().forEach((el, i) => place(el, 0, 100 + i * 40))
}

describe('Menu on the desktop', () => {
  // Ridisegno 25f: the panel opened unplaced (Reka's `translate(0, -200%)`, above the window): the
  // «…» given as Floating UI's anchor only on opening never got past Reka's MenuContent.
  it('opens placed at its «…»', async () => {
    const { open } = await screen()
    open.value = true
    await settle()
    await vi.waitFor(() => {
      const wrapper = document.querySelector<HTMLElement>('[data-reka-popper-content-wrapper]')
      expect(wrapper).not.toBeNull()
      expect(wrapper!.style.transform).not.toContain('-200%')
    })
  })

  it('opens on A with the cursor on the first item; the «…» stays lit; A chooses and the focus goes back', async () => {
    const { open, chosen, trigger } = await screen()
    expect(trigger.getAttribute('aria-haspopup')).toBe('menu')
    dispatchNav('confirm')
    await settle()
    expect(open.value).toBe(true)
    expect(trigger.getAttribute('aria-expanded')).toBe('true')
    expect(document.querySelector('[role="menu"]')?.getAttribute('aria-label')).toBe(
      'Azioni sul gioco',
    )
    expect(document.activeElement).toBe(items()[0])
    dispatchNav('confirm')
    await settle()
    expect(chosen).toHaveBeenCalledWith('cover')
    expect(open.value).toBe(false)
    expect(document.activeElement).toBe(trigger)
  })

  it('the d-pad skips the unavailable item, which says why; B closes it and not the screen', async () => {
    const { open, chosen, screenBack, trigger } = await screen()
    dispatchNav('confirm')
    await settle()
    placeItems()
    const [cover, exportItem, remove] = items()
    expect(exportItem?.getAttribute('aria-disabled')).toBe('true')
    expect(exportItem?.textContent).toContain('Ancora nessun salvataggio')
    dispatchNav('down')
    expect(document.activeElement).toBe(remove)
    dispatchNav('up')
    expect(document.activeElement).toBe(cover)
    exportItem?.click()
    expect(chosen).not.toHaveBeenCalled()
    dispatchNav('back')
    await settle()
    expect(open.value).toBe(false)
    expect(screenBack).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(trigger)
  })

  it('an item that asks with a Dialog: the Dialog keeps the focus and gives it back to the «…»', async () => {
    const { confirm, trigger } = await screen()
    dispatchNav('confirm')
    await settle()
    await deleteThenCancel(trigger, confirm)
  })
})

describe('Menu on the phone and in TV', () => {
  it.each(['touch', 'tv'])(
    'an item that asks with a Dialog (%s): the Dialog keeps the focus and gives it back to the «…»',
    async where => {
      if (where === 'tv') document.documentElement.dataset.layout = 'tv'
      else document.documentElement.dataset.density = 'touch'
      const { confirm, trigger } = await screen()
      dispatchNav('confirm')
      await settle()
      expect(document.querySelector('[role="dialog"] [role="menu"]')).not.toBeNull()
      await deleteThenCancel(trigger, confirm)
    },
  )

  it('TV mode coming on while the screen stays mounted: the next opening is the TV Dialog', async () => {
    const { open, trigger } = await screen()
    document.documentElement.dataset.layout = 'tv'
    trigger.click()
    await settle()
    expect(open.value).toBe(true)
    expect(document.querySelector('[role="dialog"] [role="menu"]')).not.toBeNull()
  })

  it('on the phone it opens as a Dialog with the game in its head; A chooses and closes it', async () => {
    document.documentElement.dataset.density = 'touch'
    const { open, chosen, trigger } = await screen()
    expect(trigger.getAttribute('aria-haspopup')).toBe('menu')
    trigger.click()
    await settle()
    expect(open.value).toBe(true)
    const dialog = document.querySelector('[role="dialog"]')!
    expect(dialog.textContent).toContain('Pocket Quest Advance')
    expect(dialog.querySelector('[role="menu"]')).not.toBeNull()
    expect(document.activeElement).toBe(items()[0])
    placeItems()
    dispatchNav('down')
    expect(document.activeElement).toBe(items()[2])
    dispatchNav('confirm')
    await settle()
    expect(chosen).toHaveBeenCalledWith('delete')
    expect(open.value).toBe(false)
  })

  const why = 'Gli schermi si possono solo spostare e ridimensionare.'
  it('a note says why items are missing: on the desktop under them', async () => {
    const { trigger } = await screen(why)
    trigger.click()
    await settle()
    const panel = document.querySelector('[role="menu"]')!
    expect(panel.lastElementChild?.textContent?.trim()).toBe(why)
    // The menu names the note as its description (a menu's own children are its items).
    const described = panel.getAttribute('aria-describedby')
    expect(described && document.getElementById(described)?.textContent?.trim()).toBe(why)
  })

  it('a menu with no note has no description', async () => {
    const { trigger } = await screen()
    trigger.click()
    await settle()
    expect(document.querySelector('[role="menu"]')!.hasAttribute('aria-describedby')).toBe(false)
  })

  it('a note says why items are missing: on the phone the note of the sheet', async () => {
    document.documentElement.dataset.density = 'touch'
    const phone = await screen(why)
    phone.trigger.click()
    await settle()
    const note = document.querySelector('[role="dialog"] [data-slot="ed-dialog__note"]')
    expect(note?.textContent?.trim()).toBe(why)
    expect(document.querySelector('[role="dialog"] [role="menu"]')?.textContent).not.toContain(why)
  })

  it('in TV the screen opens it (Start); an unavailable item does nothing; B closes it', async () => {
    document.documentElement.dataset.layout = 'tv'
    const { open, chosen, screenBack } = await screen()
    open.value = true
    await settle()
    expect(document.querySelector('[role="dialog"] [role="menu"]')).not.toBeNull()
    items()[1]?.click()
    expect(chosen).not.toHaveBeenCalled()
    expect(open.value).toBe(true)
    dispatchNav('back')
    await settle()
    expect(open.value).toBe(false)
    expect(screenBack).not.toHaveBeenCalled()
  })
})

// Ridisegno 29: the game toolbar's «Altro», a button that never takes the focus from the game: its
// Menu gives the focus back to nobody (`returnFocus` false); «Muto» stays on (`checked`).
describe('Menu that gives no focus back', () => {
  async function toolbar() {
    const open = ref(false)
    const chosen = vi.fn()
    const closed = vi.fn()
    track(
      mount(
        defineComponent({
          setup() {
            return () =>
              h('section', [
                h(
                  Menu,
                  {
                    label: 'Altro',
                    title: 'Altro',
                    returnFocus: false,
                    open: open.value,
                    'onUpdate:open': (v: boolean) => (open.value = v),
                    onClosed: closed,
                  },
                  {
                    trigger: () => h('button', { tabindex: -1 }, 'Altro'),
                    default: () => [
                      h(MenuItem, { checked: true, onSelect: () => chosen('mute') }, () => 'Muto'),
                      h(
                        MenuItem,
                        { checked: false, onSelect: () => chosen('full') },
                        () => 'Intero',
                      ),
                      h(MenuItem, { onSelect: () => chosen('shot') }, () => 'Screenshot'),
                    ],
                  },
                ),
              ])
          },
        }),
        { attachTo: document.body },
      ),
    )
    await settle()
    return { open, chosen, closed }
  }
  const all = () => [
    ...document.querySelectorAll<HTMLElement>('[role="menuitem"], [role="menuitemcheckbox"]'),
  ]

  it('opens placed at its «…» with the cursor on the first item, an item that stays on says so', async () => {
    const { open } = await toolbar()
    open.value = true
    await settle()
    await vi.waitFor(() => {
      const wrapper = document.querySelector<HTMLElement>('[data-reka-popper-content-wrapper]')
      expect(wrapper?.style.transform).not.toContain('-200%')
    })
    const [mute, full, shot] = all()
    expect(document.activeElement).toBe(mute)
    expect(mute?.getAttribute('role')).toBe('menuitemcheckbox')
    expect(mute?.getAttribute('aria-checked')).toBe('true')
    expect(mute?.querySelector('[data-slot="ed-menu__check"]')).not.toBeNull()
    expect(full?.getAttribute('aria-checked')).toBe('false')
    expect(full?.querySelector('[data-slot="ed-menu__check"]')).toBeNull()
    expect(shot?.getAttribute('role')).toBe('menuitem')
    expect(shot?.hasAttribute('aria-checked')).toBe(false)
  })

  it('A chooses: the Menu closes, the item runs, and `closed` comes after it, and the focus is not given to the «…»', async () => {
    const { open, chosen, closed } = await toolbar()
    open.value = true
    await settle()
    expect(document.activeElement).toBe(all()[0])
    dispatchNav('confirm')
    await settle()
    expect(open.value).toBe(false)
    expect(chosen).toHaveBeenCalledWith('mute')
    expect(closed).toHaveBeenCalledOnce()
    expect(chosen.mock.invocationCallOrder[0]).toBeLessThan(closed.mock.invocationCallOrder[0]!)
    expect(document.activeElement).toBe(document.body)
  })
})

describe('Ridisegno 2 · 02: an item that jumps to another section', () => {
  it('ends with the section and its arrow, which describe it; the panel is at least 280', () => {
    const w = track(
      mount(MenuPanel, {
        attachTo: document.body,
        props: { label: 'Altro' },
        slots: { default: () => h(MenuItem, { jump: 'Impostazioni' }, () => 'Gestisci cartelle') },
      }),
    )
    const item = w.find('[role="menuitem"]')
    const jump = item.find('[data-slot="ed-menu__jump"]')
    expect(jump.text()).toBe('Impostazioni')
    expect(jump.find('.lucide-arrow-up-right').exists()).toBe(true)
    expect(document.getElementById(item.attributes('aria-describedby')!)?.textContent).toBe(
      'Impostazioni',
    )
    expect(item.classes()).toContain('items-center')
    expect(w.find('[data-slot="ed-menu"]').classes()).toContain(
      'has-data-[slot=ed-menu__jump]:min-w-menu-jump',
    )
  })

  it('a plain item has neither', () => {
    const w = track(
      mount(MenuPanel, {
        props: { label: 'Altro' },
        slots: { default: () => h(MenuItem, () => 'Rinomina') },
      }),
    )
    expect(w.find('[data-slot="ed-menu__jump"]').exists()).toBe(false)
    expect(w.find('[role="menuitem"]').attributes('aria-describedby')).toBeUndefined()
  })
})
