import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { h } from 'vue'
import { track, useNavHarness } from '@/design-system/components/navHarness'
import Field from './Field.vue'
import Unavailable from './Unavailable.vue'

useNavHarness()

const withInput = (props: Record<string, string>) =>
  track(
    mount(Field, {
      props: { label: 'Name', ...props },
      slots: {
        default: (s: { id: string; describedby?: string; invalid?: boolean }) =>
          h('input', { id: s.id, 'aria-describedby': s.describedby, 'aria-invalid': s.invalid }),
      },
      attachTo: document.body,
    }),
  )

describe('Field', () => {
  it('names its control with the label and describes it with the note', () => {
    const w = withInput({ help: 'The file keeps its name' })
    const input = w.get('input').element
    expect(w.get('label').attributes('for')).toBe(input.id)
    const note = document.getElementById(input.getAttribute('aria-describedby')!)
    expect(note?.textContent).toBe('The file keeps its name')
    expect(input.hasAttribute('aria-invalid')).toBe(false)
  })

  it('an error takes the note and marks the control invalid, with its icon', () => {
    const w = withInput({ help: 'Help', error: 'This folder does not exist.' })
    const input = w.get('input').element
    expect(input.getAttribute('aria-invalid')).toBe('true')
    const note = document.getElementById(input.getAttribute('aria-describedby')!)!
    expect(note.textContent).toBe('This folder does not exist.')
    expect(note.querySelector('svg')).not.toBeNull()
  })

  it('no note, nothing described', () => {
    const w = withInput({})
    expect(w.get('input').attributes('aria-describedby')).toBeUndefined()
    expect(w.find('p').exists()).toBe(false)
  })
})

describe('Unavailable', () => {
  it('ties the control to its reason', () => {
    const w = track(
      mount(Unavailable, {
        props: { reason: 'No 3DS game in the library.' },
        slots: {
          default: (s: { reasonId: string }) =>
            h('button', { 'aria-disabled': 'true', 'aria-describedby': s.reasonId }),
        },
        attachTo: document.body,
      }),
    )
    const id = w.get('button').attributes('aria-describedby')!
    expect(document.getElementById(id)?.textContent).toBe('No 3DS game in the library.')
  })
})
