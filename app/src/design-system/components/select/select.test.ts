import { mount } from '@vue/test-utils'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import { dispatchNav, useNavScope } from '@/nav'
import { track, useNavHarness } from '@/design-system/components/navHarness'
import Select from './Select.vue'
import { SelectForm } from './variants'

useNavHarness()
beforeAll(() => {
  HTMLElement.prototype.hasPointerCapture = () => false
  HTMLElement.prototype.releasePointerCapture = () => {}
})

const settle = async () => {
  for (let i = 0; i < 6; i++) await nextTick()
}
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

  it('inline: the same choice inside a sentence', async () => {
    const { field } = await language(SelectForm.Inline)
    expect(field.getAttribute('role')).toBe('combobox')
    expect(field.textContent).toBe('Italiano')
  })
})
