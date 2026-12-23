import { describe, expect, it } from 'vitest'
import { h, nextTick, ref } from 'vue'
import { dispatchNav } from '@/nav'
import { key, scope, useNavHarness } from '@/design-system/components/navHarness'
import { Kbd } from '@/design-system/components/kbd'
import CaptureField from './CaptureField.vue'

useNavHarness()

describe('CaptureField', () => {
  it('A starts listening; listening it shows the prompt and the seconds; Esc cancels', async () => {
    const listening = ref(false)
    const root = await scope(() => [
      h(
        CaptureField,
        {
          listening: listening.value,
          countdown: 5,
          onStart: () => (listening.value = true),
          onCancel: () => (listening.value = false),
        },
        () => h(Kbd, () => 'F1'),
      ),
    ])
    const field = root.querySelector<HTMLElement>('[data-slot="ed-capture"]')!
    expect(field.textContent).toBe('F1')
    dispatchNav('confirm')
    await nextTick()
    expect(listening.value).toBe(true)
    expect(field.textContent).toContain('Press a key')
    expect(field.querySelector('[data-slot="ed-capture__count"]')!.textContent!.trim()).toBe('5')
    key('Escape')
    await nextTick()
    expect(listening.value).toBe(false)
    expect(field.textContent).toBe('F1')
  })

  it('no key: the empty text; Esc while not listening does nothing here', async () => {
    let cancelled = 0
    const root = await scope(() => [h(CaptureField, { onCancel: () => cancelled++ })])
    expect(root.textContent).toBe('No key')
    key('Escape')
    expect(cancelled).toBe(0)
  })

  // A state's own edge holds over the hover and the focus: the Control field's `pointer-hover:` and
  // `nav-focus:` edges are not drawn at all while listening or in conflict.
  const LIVE_EDGE = [
    'nav-focus:border-ink-muted',
    'not-aria-disabled:not-disabled:pointer-hover:border-ink-muted',
  ]

  it('listening with the focus: the ink edge, no focus or hover edge over it', async () => {
    const root = await scope(() => [h(CaptureField, { listening: true })])
    const field = root.querySelector<HTMLElement>('[data-slot="ed-capture"]')!
    field.focus()
    expect(document.activeElement).toBe(field)
    expect(field.dataset.state).toBe('listening')
    const classes = [...field.classList]
    expect(classes).toContain('border-ink')
    expect(classes).not.toContain('border-transparent')
    for (const c of LIVE_EDGE) expect(classes).not.toContain(c)
  })

  it('in conflict with the focus: the warning edge, no focus or hover edge over it', async () => {
    const root = await scope(() => [h(CaptureField, { conflict: true })])
    const field = root.querySelector<HTMLElement>('[data-slot="ed-capture"]')!
    field.focus()
    expect(document.activeElement).toBe(field)
    expect(field.dataset.state).toBe('conflict')
    const classes = [...field.classList]
    expect(classes).toContain('border-warning')
    expect(classes).not.toContain('border-transparent')
    for (const c of LIVE_EDGE) expect(classes).not.toContain(c)
  })

  it('at rest: the edge answers the pointer and the focus', async () => {
    const root = await scope(() => [h(CaptureField)])
    const classes = [...root.querySelector<HTMLElement>('[data-slot="ed-capture"]')!.classList]
    for (const c of LIVE_EDGE) expect(classes).toContain(c)
  })
})
