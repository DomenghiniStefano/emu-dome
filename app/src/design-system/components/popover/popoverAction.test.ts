// Ridisegno 27: the Popover's foot action unavailable («Segna tutte come lette» with nothing
// unread). On the desktop a press does nothing; on the phone's sheet (a Dialog) too, and the sheet
// says why in its note, tied to the action.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import { mount } from '@vue/test-utils'
import { CheckCheck } from '@lucide/vue'
import { track, useNavHarness } from '@/design-system/components/navHarness'
import { Button } from '@/design-system/components/button'
import Popover from './Popover.vue'

useNavHarness()

const settle = async () => {
  for (let i = 0; i < 6; i++) await nextTick()
}
// The newest match: a panel closing at the end of the test before can linger a tick in the body.
const button = (text: string) =>
  [...document.querySelectorAll<HTMLElement>('button')]
    .filter(b => b.textContent?.trim() === text)
    .at(-1)

// The sheet the action is in: the sheet of the test before (unavailable, with its note) can still
// be in the body while it closes, so a note is looked for in this one only.
const sheetOf = (el: HTMLElement | undefined) => el?.closest('[data-slot="ed-dialog"]') ?? null

afterEach(() => {
  delete document.documentElement.dataset.density
})

async function opened(disabled: boolean) {
  const run = vi.fn()
  track(
    mount(
      defineComponent({
        setup() {
          const open = ref(false)
          return () =>
            h(
              Popover,
              {
                title: 'Notifiche',
                action: {
                  label: 'Segna tutte come lette',
                  icon: CheckCheck,
                  disabled,
                  note: 'Sono già tutte lette.',
                  run,
                },
                open: open.value,
                'onUpdate:open': (v: boolean) => (open.value = v),
              },
              { trigger: () => h(Button, () => 'Notifiche'), default: () => h('p', 'Corpo') },
            )
        },
      }),
      { attachTo: document.body },
    ),
  )
  await settle()
  // Opened by its button: where it opens (panel or sheet) is read at that moment.
  button('Notifiche')?.click()
  await settle()
  // The panel / the sheet comes through Reka's portal, at times a little later.
  await vi.waitFor(() => {
    if (!button('Segna tutte come lette')) throw new Error('not open yet')
  })
  return run
}

describe('Popover action unavailable', () => {
  it('desktop: the foot action is unavailable and a press runs nothing', async () => {
    const run = await opened(true)
    const action = button('Segna tutte come lette')
    expect(action?.getAttribute('aria-disabled')).toBe('true')
    action?.click()
    expect(run).not.toHaveBeenCalled()
  })

  it('desktop: available, a press runs it', async () => {
    const run = await opened(false)
    button('Segna tutte come lette')?.click()
    expect(run).toHaveBeenCalledTimes(1)
  })

  it('phone sheet: unavailable, a press runs nothing, the note says why and describes it', async () => {
    document.documentElement.dataset.density = 'touch'
    const run = await opened(true)
    const action = button('Segna tutte come lette')
    expect(action?.getAttribute('aria-disabled')).toBe('true')
    action?.click()
    expect(run).not.toHaveBeenCalled()
    const note = sheetOf(action)?.querySelector('[data-slot="ed-dialog__note"]')
    expect(note?.textContent?.trim()).toBe('Sono già tutte lette.')
    const described = action?.getAttribute('aria-describedby') ?? ''
    expect(document.getElementById(described)?.textContent?.trim()).toBe('Sono già tutte lette.')
  })

  it('phone sheet: available, no note', async () => {
    document.documentElement.dataset.density = 'touch'
    await opened(false)
    // This test's action: available (the one of the sheet before is not).
    const action = [...document.querySelectorAll<HTMLElement>('button')].find(
      b =>
        b.textContent?.trim() === 'Segna tutte come lette' &&
        b.getAttribute('aria-disabled') !== 'true',
    )
    const sheet = sheetOf(action)
    expect(sheet).not.toBeNull()
    expect(sheet?.querySelector('[data-slot="ed-dialog__note"]')).toBeNull()
  })
})
