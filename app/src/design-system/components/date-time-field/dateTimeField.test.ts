import { describe, expect, it } from 'vitest'
import { h, nextTick, ref } from 'vue'
import { dispatchNav } from '@/nav'
import { place, scope, useNavHarness } from '@/design-system/components/navHarness'
import DateTimeField from './DateTimeField.vue'

useNavHarness()

async function field(value = '2026-12-10T18:30') {
  const model = ref(value)
  const root = await scope(() => [
    h('button', 'Before'),
    h(DateTimeField, {
      modelValue: model.value,
      'onUpdate:modelValue': (v: string) => (model.value = v),
      minYear: 1980,
      maxYear: 2099,
      locale: 'it-IT',
    }),
    h('button', 'After'),
  ])
  const [before, after] = root.querySelectorAll<HTMLElement>('button')
  const box = root.querySelector<HTMLElement>('[data-slot="ed-datetime"]')!
  place(before!, 0, 0)
  place(box, 0, 20)
  place(after!, 0, 40)
  const parts = () => [...box.querySelectorAll<HTMLElement>('[role="spinbutton"]')]
  return { model, before: before!, after: after!, box, parts }
}

describe('DateTimeField with the controller', () => {
  it('is one stop: a step lands on the field and the next goes past it', async () => {
    const { box, after } = await field()
    dispatchNav('down')
    expect(document.activeElement).toBe(box)
    dispatchNav('down')
    expect(document.activeElement).toBe(after)
  })

  it("A enters on the first part, the arrows are the parts', B leaves back on the field", async () => {
    const { model, box, parts } = await field()
    dispatchNav('down')
    dispatchNav('confirm')
    await nextTick()
    await nextTick()
    const [day] = parts()
    expect(document.activeElement).toBe(day)
    dispatchNav('up')
    await nextTick()
    expect(model.value).toBe('2026-12-11T18:30')
    dispatchNav('back')
    expect(document.activeElement).toBe(box)
  })

  it('commits once, when the field is left, with the last value', async () => {
    const model = ref('2026-12-10T18:30')
    const commits: string[] = []
    const root = await scope(() => [
      h(DateTimeField, {
        modelValue: model.value,
        'onUpdate:modelValue': (v: string) => (model.value = v),
        onCommit: (v: string) => commits.push(v),
        minYear: 1980,
        maxYear: 2099,
        locale: 'it-IT',
      }),
    ])
    const box = root.querySelector<HTMLElement>('[data-slot="ed-datetime"]')!
    box.focus()
    dispatchNav('confirm')
    await nextTick()
    await nextTick()
    dispatchNav('up')
    await nextTick()
    dispatchNav('up')
    await nextTick()
    expect(commits).toEqual([])
    dispatchNav('back')
    await nextTick()
    expect(commits).toEqual(['2026-12-12T18:30'])
  })

  it('unavailable: never reached', async () => {
    const model = ref('2026-12-10T18:30')
    const root = await scope(() => [
      h(DateTimeField, {
        modelValue: model.value,
        minYear: 1980,
        maxYear: 2099,
        locale: 'it-IT',
        disabled: true,
      }),
      h('button', 'After'),
    ])
    expect(document.activeElement).toBe(root.querySelector('button'))
  })
})

const range = { minYear: 1980, maxYear: 2099, locale: 'it-IT' }

describe('DateTimeField among others', () => {
  it('B leaves the field being edited, not the last one on the screen', async () => {
    const root = await scope(() => [
      h(DateTimeField, { modelValue: '2026-12-10T18:30', ...range }),
      h(DateTimeField, { modelValue: '2026-12-10T18:30', ...range }),
    ])
    const [first] = root.querySelectorAll<HTMLElement>('[data-slot="ed-datetime"]')
    first!.focus()
    dispatchNav('confirm')
    await nextTick()
    await nextTick()
    expect(document.activeElement?.getAttribute('role')).toBe('spinbutton')
    dispatchNav('back')
    await nextTick()
    expect(document.activeElement).toBe(first)
  })
})
