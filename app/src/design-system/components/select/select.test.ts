import { mount } from '@vue/test-utils'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, ref } from 'vue'
import { dispatchNav, useNavScope } from '@/nav'
import {
  key,
  nextMillisecond,
  place,
  scope,
  track,
  useNavHarness,
  settle,
} from '@/design-system/components/navHarness'
import Select from './Select.vue'
import { SelectForm } from './variants'

useNavHarness()
beforeAll(() => {
  HTMLElement.prototype.hasPointerCapture = () => false
  HTMLElement.prototype.releasePointerCapture = () => {}
})

const options = [
  { value: 'system', label: 'As the system' },
  { value: 'it', label: 'Italiano' },
  { value: 'en', label: 'English' },
  { value: 'de', label: 'Deutsch', disabled: true },
]

/** A screen (a nav scope with its own `back`) holding a Select of languages. */
async function language(form?: SelectForm) {
  const value = ref('it')
  const screenBack = vi.fn()
  track(
    mount(
      defineComponent({
        setup() {
          const root = ref<HTMLElement | null>(null)
          useNavScope(root, { autofocus: true, back: screenBack })
          return () =>
            h('div', { ref: root }, [
              h('span', { id: 'lang' }, 'Language'),
              h(Select, {
                options,
                form,
                labelledby: 'lang',
                modelValue: value.value,
                'onUpdate:modelValue': (v: string) => (value.value = v),
              }),
            ])
        },
      }),
      { attachTo: document.body },
    ),
  )
  await settle()
  const field = document.querySelector<HTMLElement>('[data-slot="ed-select"]')!
  return { value, screenBack, field }
}
const list = () => document.querySelector('[role="listbox"]')
const opts = () => [...document.querySelectorAll<HTMLElement>('[role="option"]')]

describe('Select', () => {
  it('a combobox named by its label, showing the chosen name', async () => {
    const { field } = await language()
    expect(field.getAttribute('role')).toBe('combobox')
    expect(field.getAttribute('aria-labelledby')).toBe('lang')
    expect(field.textContent).toBe('Italiano')
    expect(document.activeElement).toBe(field)
  })

  it('opens on A, hands every arrow to the list, chooses on A and closes', async () => {
    const { value } = await language()
    dispatchNav('confirm')
    await settle()
    expect(list()).not.toBeNull()
    const chosen = opts().find(o => o.getAttribute('aria-selected') === 'true')!
    expect(chosen.textContent).toBe('Italiano')
    expect(opts()[3]!.hasAttribute('data-disabled')).toBe(true)
    opts()[1]!.focus()
    const seen: string[] = []
    opts()[1]!.addEventListener('keydown', e => seen.push(e.key))
    dispatchNav('down')
    dispatchNav('left')
    expect(seen).toEqual(['ArrowDown', 'ArrowLeft'])
    opts()[2]!.focus()
    dispatchNav('confirm')
    await settle()
    expect(value.value).toBe('en')
    expect(list()).toBeNull()
  })

  it('B closes the list without choosing and does not reach the screen', async () => {
    const { value, screenBack } = await language()
    dispatchNav('confirm')
    await settle()
    opts()[0]!.focus()
    dispatchNav('back')
    await settle()
    expect(list()).toBeNull()
    expect(value.value).toBe('it')
    expect(screenBack).not.toHaveBeenCalled()
  })

  it('closed, B goes to the screen', async () => {
    const { screenBack } = await language()
    dispatchNav('back')
    expect(screenBack).toHaveBeenCalledTimes(1)
  })

  it("closed, the keyboard's down moves on as the d-pad's and does not open it; Enter does (#456)", async () => {
    const root = await scope(() => [
      h(Select, { options, modelValue: 'it' }),
      h('button', { id: 'below' }, 'Below'),
    ])
    const field = root.querySelector<HTMLElement>('[data-slot="ed-select"]')!
    const below = root.querySelector<HTMLElement>('#below')!
    place(field, 0, 0)
    place(below, 0, 40)
    const focused: Element[] = []
    root.addEventListener('focusin', e => focused.push(e.target as Element))
    field.focus()
    key('ArrowDown')
    await settle()
    expect(list()).toBeNull()
    expect(focused).toEqual([below])
    field.focus()
    key('Enter')
    await settle()
    expect(list()).not.toBeNull()
  })

  it('inline: the same choice inside a sentence', async () => {
    const { field } = await language(SelectForm.Inline)
    expect(field.getAttribute('role')).toBe('combobox')
    expect(field.textContent).toBe('Italiano')
  })
})

describe('Select with the phone sheet (Ridisegno 25g)', () => {
  /** A screen holding a Select that opens the sheet. */
  async function sheet(disabled = false) {
    const value = ref('it')
    const screenBack = vi.fn()
    track(
      mount(
        defineComponent({
          setup() {
            const root = ref<HTMLElement | null>(null)
            useNavScope(root, { autofocus: true, back: screenBack })
            return () =>
              h('div', { ref: root }, [
                h('span', { id: 'lang' }, 'Language'),
                h(Select, {
                  options,
                  sheet: true,
                  title: 'Language',
                  disabled,
                  labelledby: 'lang',
                  modelValue: value.value,
                  'onUpdate:modelValue': (v: string) => (value.value = v),
                }),
              ])
          },
        }),
        { attachTo: document.body },
      ),
    )
    await settle()
    const field = document.querySelector<HTMLElement>('[data-slot="ed-select"]')!
    field.focus()
    return { value, screenBack, field }
  }
  const dialog = () => document.querySelector('[role="dialog"]')
  const radio = (v: string) =>
    document.querySelector<HTMLInputElement>(`[role="dialog"] input[type="radio"][value="${v}"]`)!
  const press = async () => {
    nextMillisecond()
    dispatchNav('confirm')
    await settle()
  }

  it('A opens the sheet on the chosen option, named by the title', async () => {
    const { field } = await sheet()
    expect(field.getAttribute('aria-haspopup')).toBe('dialog')
    expect(field.textContent).toBe('Italiano')
    await press()
    expect(dialog()?.getAttribute('aria-labelledby')).toBeTruthy()
    expect(document.querySelector('[role="radiogroup"]')?.getAttribute('aria-label')).toBe(
      'Language',
    )
    expect(document.activeElement).toBe(radio('it'))
    expect(radio('de').disabled).toBe(true)
    expect(field.getAttribute('aria-expanded')).toBe('true')
  })

  it('the d-pad moves without choosing; A chooses, closes and gives the focus back', async () => {
    const { value, field } = await sheet()
    await press()
    document
      .querySelectorAll('[role="dialog"] input[type="radio"]')
      .forEach((r, i) => place(r, 0, i * 20))
    dispatchNav('down')
    await settle()
    expect(document.activeElement).toBe(radio('en'))
    expect(value.value).toBe('it')
    await press()
    expect(value.value).toBe('en')
    expect(dialog()).toBeNull()
    expect(document.activeElement).toBe(field)
  })

  it('A on the option already chosen closes it, nothing changed', async () => {
    const { value, field } = await sheet()
    await press()
    await press()
    expect(value.value).toBe('it')
    expect(dialog()).toBeNull()
    expect(document.activeElement).toBe(field)
  })

  it('B and Esc close it without choosing and do not reach the screen', async () => {
    const { value, field, screenBack } = await sheet()
    await press()
    dispatchNav('down')
    dispatchNav('back')
    await settle()
    expect(dialog()).toBeNull()
    expect(value.value).toBe('it')
    expect(screenBack).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(field)
    await press()
    document.activeElement?.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Escape',
        code: 'Escape',
        bubbles: true,
        cancelable: true,
      }),
    )
    await settle()
    expect(dialog()).toBeNull()
    expect(value.value).toBe('it')
    expect(document.activeElement).toBe(field)
  })

  it('unavailable: a press does not open it', async () => {
    const { field } = await sheet(true)
    expect(field.getAttribute('aria-disabled')).toBe('true')
    field.click()
    await settle()
    expect(dialog()).toBeNull()
  })

  it('the field shows what the list field shows: the short name on the phone, the chevron', () => {
    const consoles = [{ value: 'nds', label: 'Nintendo DS games', short: 'DS' }]
    const triggers = [false, true].map(asSheet =>
      track(
        mount(Select, {
          props: asSheet
            ? { options: consoles, modelValue: 'nds', sheet: true, title: 'Console' }
            : { options: consoles, modelValue: 'nds' },
          attachTo: document.body,
        }),
      ).find('[data-slot="ed-select"]'),
    )
    const [list, sheetField] = triggers.map(t => t.element.innerHTML.replace(/ data-v-\w+=""/g, ''))
    expect(sheetField).toBe(list)
    expect(triggers[1]!.text()).toBe('Nintendo DS gamesDS')
    expect(triggers[1]!.find('svg').exists()).toBe(true)
  })

  it('the phone row: the ⌄ alone, the row around it names it', async () => {
    const w = track(
      mount(Select, {
        props: {
          options,
          modelValue: 'it',
          sheet: true,
          title: 'Language',
          form: SelectForm.Row,
        },
        attachTo: document.body,
      }),
    )
    const row = w.find<HTMLElement>('[data-slot="ed-select-row"]')
    expect(row.text()).toBe('')
    // ⌄, it opens a choice (a11-037); › would say a page.
    expect(row.find('svg').classes()).toContain('lucide-chevron-down')
    expect(row.attributes('data-ring')).toBe('inner')
    await row.trigger('click')
    await settle()
    expect(dialog()).not.toBeNull()
  })

  it('a sheet needs its title: refused by the type, and in development', () => {
    expect(() =>
      // @ts-expect-error: `sheet` without `title`
      mount(Select, { props: { options, modelValue: 'it', sheet: true } }),
    ).toThrow('`sheet` needs a `title`')
  })
})
