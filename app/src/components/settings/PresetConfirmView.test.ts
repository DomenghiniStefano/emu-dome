import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { place, useNavHarness } from '@/design-system/components/navHarness'
import { DS_TEXTS } from '@/design-system/lib/texts'
import { i18n } from '@/i18n'
import { dsTexts } from '@/i18n/dsTexts'
import { dispatchNav } from '@/nav'
import PresetConfirmView from './PresetConfirmView.vue'
import type { ChangeRow } from './presetChanges'

vi.mock('@/emu', () => ({
  emu: { settings: { onChanged: () => Promise.resolve(() => {}) } },
}))

useNavHarness()

let wrapper: ReturnType<typeof mount> | null = null
beforeEach(() => {
  i18n.global.locale.value = 'en'
})
afterEach(() => {
  wrapper?.unmount()
  wrapper = null
})

const rows: ChangeRow[] = [
  { key: 'video.filter', text: 'Pixel smoothing: Light → None' },
  { key: 'speed.rew', text: 'Rewind while held: On → Off' },
]
const settle = () => new Promise(r => setTimeout(r, 0))
const focused = () => document.activeElement?.textContent?.trim()
const button = (words: string) =>
  [...document.querySelectorAll<HTMLElement>('[role="dialog"] button')].find(
    b => b.textContent?.trim() === words,
  )!

async function open(props: { rows: ChangeRow[] | null; busy?: boolean; escapeCloses?: boolean }) {
  wrapper = mount(PresetConfirmView, {
    props: { preset: 'performance', busy: false, ...props },
    global: { plugins: [i18n], provide: { [DS_TEXTS as symbol]: dsTexts } },
    attachTo: document.body,
  })
  await settle()
  const dialog = document.querySelector('[role="dialog"]')
  const buttons = [...(dialog?.querySelectorAll('[data-slot="ed-dialog__foot"] button') ?? [])]
  return {
    title: dialog?.querySelector('h2')?.textContent?.trim(),
    items: [...(dialog?.querySelectorAll('[role="listitem"]') ?? [])].map(li =>
      li.textContent?.trim(),
    ),
    text: dialog?.textContent ?? '',
    buttons: buttons.map(b => b.textContent?.trim()),
    busyButtons: buttons.filter(b => b.getAttribute('aria-busy') === 'true').length,
  }
}
const escape = () =>
  document.activeElement?.dispatchEvent(
    new KeyboardEvent('keydown', {
      key: 'Escape',
      code: 'Escape',
      bubbles: true,
      cancelable: true,
    }),
  )

describe('PresetConfirmView', () => {
  it('names the preset and lists each change, Apply holding the focus', async () => {
    const d = await open({ rows })
    expect(d.title).toBe('Apply “Maximum performance”?')
    expect(d.text).toContain('These settings change for all games:')
    expect(d.items).toEqual(['Pixel smoothing: Light → None', 'Rewind while held: On → Off'])
    expect(d.buttons).toEqual(['Cancel', 'Apply'])
    expect(focused()).toBe('Apply')
  })

  it('lets the focus into the list, so the controller reads one longer than the screen', async () => {
    await open({ rows })
    const [first, last] = document.querySelectorAll('[role="listitem"]')
    place(document.querySelector('[data-slot="ed-dialog__close"]')!, 300, 0)
    place(first!, 100, 50)
    place(last!, 100, 100)
    place(button('Cancel'), 0, 150)
    place(button('Apply'), 100, 150)
    dispatchNav('up')
    expect(document.activeElement).toBe(last)
    dispatchNav('up')
    expect(document.activeElement).toBe(first)
    dispatchNav('down')
    dispatchNav('down')
    expect(document.activeElement).toBe(button('Apply'))
  })

  it('says nothing changes and offers only the way out, holding the focus', async () => {
    const d = await open({ rows: [] })
    expect(d.text).toContain('Nothing changes')
    expect(d.items).toEqual([])
    expect(d.buttons).toEqual(['Close'])
    expect(focused()).toBe('Close')
  })

  it('puts the focus on Close when the plan read turns out empty (items 13, 53)', async () => {
    await open({ rows: null })
    expect(focused()).toBe('Apply')
    await wrapper?.setProps({ rows: [] })
    await settle()
    expect(document.activeElement).toBe(button('Close'))
  })

  it('keeps the focus on Apply when the plan read has changes', async () => {
    await open({ rows: null })
    await wrapper?.setProps({ rows })
    await settle()
    expect(document.activeElement).toBe(button('Apply'))
  })

  it('turns Apply while the changes are read or the apply runs, a press dropped', async () => {
    expect((await open({ rows: null })).busyButtons).toBe(1)
    button('Apply').click()
    expect(wrapper?.emitted('apply')).toBeUndefined()
    wrapper?.unmount()
    expect((await open({ rows, busy: true })).busyButtons).toBe(1)
    button('Apply').click()
    button('Cancel').click()
    expect(wrapper?.emitted('apply')).toBeUndefined()
    expect(wrapper?.emitted('close')).toBeUndefined()
  })

  it('nothing closes it while the preset is applied; a refused apply frees it again', async () => {
    await open({ rows, busy: true, escapeCloses: true })
    const close = document.querySelector<HTMLElement>('[data-slot="ed-dialog__close"]')!
    dispatchNav('back')
    escape()
    close.click()
    await new Promise(r => setTimeout(r, 10))
    document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
    await settle()
    expect(wrapper?.emitted('close')).toBeUndefined()
    expect(button('Apply')).toBeDefined()
    await wrapper?.setProps({ busy: false })
    dispatchNav('back')
    expect(wrapper?.emitted('close')).toHaveLength(1)
  })

  it("a refused apply shows its reason as the dialog's error note", async () => {
    await open({ rows })
    expect(document.querySelector('[data-slot="ed-dialog__note"]')).toBeNull()
    await wrapper?.setProps({ error: 'Could not save.' })
    const note = document.querySelector('[data-slot="ed-dialog__note"]')
    expect(note?.getAttribute('role')).toBe('alert')
    expect(note?.textContent).toContain('Could not save.')
  })

  it('answers apply and close', async () => {
    await open({ rows })
    button('Apply').click()
    button('Cancel').click()
    expect(wrapper?.emitted('apply')).toHaveLength(1)
    expect(wrapper?.emitted('close')).toHaveLength(1)
  })

  it('B closes it; Esc too outside the game, never by itself over the game', async () => {
    await open({ rows, escapeCloses: true })
    escape()
    expect(wrapper?.emitted('close')).toHaveLength(1)
    wrapper?.unmount()
    await open({ rows })
    escape()
    expect(wrapper?.emitted('close')).toBeUndefined()
    dispatchNav('back')
    expect(wrapper?.emitted('close')).toHaveLength(1)
    expect(wrapper?.emitted('apply')).toBeUndefined()
  })

  it('is in Italian too', async () => {
    i18n.global.locale.value = 'it'
    const d = await open({ rows })
    expect(d.title).toBe('Applicare «Prestazioni massime»?')
    expect(d.buttons).toEqual(['Annulla', 'Applica'])
  })
})
