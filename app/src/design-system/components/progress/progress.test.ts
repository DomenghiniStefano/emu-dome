import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { track, useNavHarness } from '@/design-system/components/navHarness'
import Progress from './Progress.vue'
import { fillWidth } from './progress'
import { ProgressForm, ProgressOutcome } from './variants'

useNavHarness()

const bar = (props: InstanceType<typeof Progress>['$props']) =>
  track(mount(Progress, { props, attachTo: document.body })).get('[role="progressbar"]')

describe('Progress', () => {
  it('a known length: its values, named by its head, the fill at its share', () => {
    const p = bar({ label: 'Cerco i giochi', value: 128, max: 412, detail: '128 di 412' })
    expect(p.attributes('aria-valuenow')).toBe('128')
    expect(p.attributes('aria-valuemax')).toBe('412')
    const name = document.getElementById(p.attributes('aria-labelledby') ?? '')
    expect(name?.textContent).toBe('Cerco i giochi')
    expect(p.get('[data-slot="ed-progress__fill"]').attributes('style')).toContain('31.06')
  })

  it('Ridisegno 26: without a label, no head; named by the caller', () => {
    const p = track(
      mount(Progress, {
        props: { value: 92.5 },
        attrs: { 'aria-labelledby': 'free' },
        attachTo: document.body,
      }),
    ).get('[role="progressbar"]')
    expect(p.attributes('aria-labelledby')).toBe('free')
    expect(p.find('[data-slot="ed-progress__head"]').exists()).toBe(false)
  })

  it('Ridisegno 2 · 04, the count form: the count alone, announced, the label naming the bar', () => {
    const p = bar({
      label: 'Ricerca dei giochi',
      detail: '3 giochi trovati',
      form: ProgressForm.Count,
    })
    expect(p.attributes('aria-label')).toBe('Ricerca dei giochi')
    expect(p.attributes('aria-labelledby')).toBeUndefined()
    const head = p.get('[data-slot="ed-progress__head"]')
    expect(head.text()).toBe('3 giochi trovati')
    expect(head.classes()).toContain('justify-center')
    expect(head.find('[aria-live="polite"] [data-slot="ed-progress__value"]').exists()).toBe(true)
    expect(p.find('b').exists()).toBe(false)
    expect(p.get('[data-slot="ed-progress__fill"]').attributes('data-state')).toBe('indeterminate')
  })

  it('the count form keeps its live region from the start, hidden until the first count', async () => {
    const w = track(
      mount(Progress, {
        props: { label: 'Ricerca', form: ProgressForm.Count },
        attachTo: document.body,
      }),
    )
    const live = w.get('[aria-live="polite"]').element
    expect(w.get('[data-slot="ed-progress__head"]').classes()).toContain('sr-only')
    await w.setProps({ detail: '1 gioco trovato' })
    expect(w.get('[aria-live="polite"]').element).toBe(live)
    expect(live.textContent).toBe('1 gioco trovato')
    expect(w.get('[data-slot="ed-progress__head"]').classes()).not.toContain('sr-only')
  })

  it('no known length: no value for a screen reader, no width', () => {
    const p = bar({ label: 'Avvio' })
    expect(p.attributes('aria-valuenow')).toBeUndefined()
    expect(p.get('[data-slot="ed-progress__fill"]').attributes('style')).toBeUndefined()
  })

  it('done and stopped carry their icon, running none', () => {
    expect(bar({ label: 'a', value: 1, outcome: ProgressOutcome.Done }).find('svg').exists()).toBe(
      true,
    )
    expect(
      bar({ label: 'a', value: 1, outcome: ProgressOutcome.Stopped }).find('svg').exists(),
    ).toBe(true)
    expect(bar({ label: 'a', value: 1 }).find('svg').exists()).toBe(false)
  })

  it('the fill stays inside the track', () => {
    expect(fillWidth(-5, 100)).toBe('0%')
    expect(fillWidth(150, 100)).toBe('100%')
    expect(fillWidth(1, 0)).toBe('0%')
  })
})
