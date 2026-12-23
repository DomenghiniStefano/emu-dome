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

// The sheet the action is in: the sheet of the test before (unavailable, with its note) can still
// be in the body while it closes, so a note is looked for in this one only.
const sheetOf = (el: HTMLElement | undefined) => el?.closest('[data-slot="ed-dialog"]') ?? null

afterEach(() => {
  delete document.documentElement.dataset.density
})

/** Opens the Popover and waits for this test's action: the one in the state asked for, and on the
 * phone in a sheet (a panel or sheet of the test before can linger in the body while it closes). */
async function opened(disabled: boolean) {
  const run = vi.fn()
  const open = ref(false)
  track(
    mount(
      defineComponent({
        setup() {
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
  // Opened by its model, not by a click on its button: in a run of these tests one click in a
  // dozen reached no handler (no update:open at all), whatever was waited for before it. The
  // button's toggle is the Popover's own test's; where it opens (panel or sheet) is read when
  // `open` turns true either way.
  open.value = true
  await settle()
  // The panel / the sheet comes through Reka's portal, at times a little later; the wait holds
  // under a loaded run.
  const sheet = document.documentElement.dataset.density === 'touch'
  const action = await vi.waitFor(
    () => {
      const found = [...document.querySelectorAll<HTMLElement>('button')].find(
        b =>
          b.textContent?.trim() === 'Segna tutte come lette' &&
          (b.getAttribute('aria-disabled') === 'true') === disabled &&
          (!sheet || sheetOf(b) !== null),
      )
      if (!found) throw new Error('not open yet')
      return found
    },
    { timeout: 10_000, interval: 20 },
  )
  return { run, action }
}

// The tests outlast the wait above under a loaded run.
describe('Popover action unavailable', { timeout: 20_000 }, () => {
  it('desktop: the foot action is unavailable and a press runs nothing', async () => {
    const { run, action } = await opened(true)
    expect(action.getAttribute('aria-disabled')).toBe('true')
    action.click()
    expect(run).not.toHaveBeenCalled()
  })

  it('desktop: available, a press runs it', async () => {
    const { run, action } = await opened(false)
    action.click()
    expect(run).toHaveBeenCalledTimes(1)
  })

  it('phone sheet: unavailable, a press runs nothing, the note says why and describes it', async () => {
    document.documentElement.dataset.density = 'touch'
    const { run, action } = await opened(true)
    expect(action.getAttribute('aria-disabled')).toBe('true')
    action.click()
    expect(run).not.toHaveBeenCalled()
    const note = sheetOf(action)?.querySelector('[data-slot="ed-dialog__note"]')
    expect(note?.textContent?.trim()).toBe('Sono già tutte lette.')
    const described = action.getAttribute('aria-describedby') ?? ''
    expect(document.getElementById(described)?.textContent?.trim()).toBe('Sono già tutte lette.')
  })

  it('phone sheet: available, no note', async () => {
    document.documentElement.dataset.density = 'touch'
    const { action } = await opened(false)
    const sheet = sheetOf(action)
    expect(sheet).not.toBeNull()
    expect(sheet?.querySelector('[data-slot="ed-dialog__note"]')).toBeNull()
  })
})
