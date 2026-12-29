import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { i18n } from '@/i18n'
import { dsTexts } from '@/i18n/dsTexts'
import { DS_TEXTS } from '@/design-system/lib/texts'
import { dispatchNav } from '@/nav'
import LidClosedDialog from './LidClosedDialog.vue'
import { settle } from '@/design-system/components/navHarness'

vi.mock('@/emu', () => ({
  emu: { settings: { onChanged: () => Promise.resolve(() => {}) } },
}))

let wrapper: ReturnType<typeof mount> | null = null
beforeEach(() => {
  i18n.global.locale.value = 'en'
})
afterEach(() => {
  wrapper?.unmount()
  wrapper = null
})

async function open() {
  wrapper = mount(LidClosedDialog, {
    global: { plugins: [i18n], provide: { [DS_TEXTS as symbol]: dsTexts } },
    attachTo: document.body,
  })
  await settle()
  return wrapper
}

describe('LidClosedDialog', () => {
  it('«Open the lid» has the first focus and asks to open it', async () => {
    const w = await open()
    const action = document.activeElement as HTMLElement
    expect(action.textContent?.trim()).toBe('Open the lid')
    action.click()
    expect(w.emitted('open')).toHaveLength(1)
  })

  it('is an overlay while shown: taken when it opens, given back when it goes', async () => {
    const overlays: boolean[] = []
    const w = mount(LidClosedDialog, {
      props: { onOverlay: (open: boolean) => overlays.push(open) },
      global: { plugins: [i18n], provide: { [DS_TEXTS as symbol]: dsTexts } },
      attachTo: document.body,
    })
    expect(overlays).toEqual([true])
    w.unmount()
    expect(overlays).toEqual([true, false])
  })

  it('the controller’s A reaches «Open the lid»', async () => {
    const w = await open()
    expect((document.activeElement as HTMLElement).textContent?.trim()).toBe('Open the lid')
    dispatchNav('confirm')
    await settle()
    expect(w.emitted('open')).toHaveLength(1)
  })

  it('Esc does not close it: no answer, still on screen', async () => {
    const w = await open()
    expect(document.querySelector('[data-slot="ed-dialog"]')).not.toBeNull()
    document.activeElement?.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
    )
    await settle()
    expect(w.emitted('open')).toBeUndefined()
    expect(document.querySelector('[data-slot="ed-dialog"]')).not.toBeNull()
  })
})
