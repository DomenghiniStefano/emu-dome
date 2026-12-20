import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { i18n } from '@/i18n'
import PresetConfirmView from './PresetConfirmView.vue'
import type { ChangeRow } from './presetChanges'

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

const rows: ChangeRow[] = [
  { key: 'video.filter', text: 'Pixel smoothing: Light → None' },
  { key: 'speed.rew', text: 'Rewind while held: On → Off' },
]

async function open(props: { rows: ChangeRow[] | null; busy?: boolean }) {
  wrapper = mount(PresetConfirmView, {
    props: { preset: 'performance', busy: false, ...props },
    global: { plugins: [i18n] },
    attachTo: document.body,
  })
  await new Promise(r => setTimeout(r, 0))
  const dialog = document.querySelector('[role="alertdialog"]')
  const buttons = [...(dialog?.querySelectorAll('button') ?? [])]
  return {
    title: dialog?.querySelector('h2')?.textContent?.trim(),
    items: [...(dialog?.querySelectorAll('li') ?? [])].map(li => li.textContent?.trim()),
    text: dialog?.textContent ?? '',
    buttons: buttons.map(b => b.textContent?.trim()),
    initial: buttons
      .filter(b => b.hasAttribute('data-nav-initial'))
      .map(b => b.textContent?.trim()),
    busyButtons: buttons.filter(b => b.getAttribute('aria-busy') === 'true').length,
  }
}

describe('PresetConfirmView', () => {
  it('names the preset and lists each change, Apply holding the focus', async () => {
    const d = await open({ rows })
    expect(d.title).toBe('Apply “Maximum performance”?')
    expect(d.items).toEqual(['Pixel smoothing: Light → None', 'Rewind while held: On → Off'])
    expect(d.buttons).toEqual(['Cancel', 'Apply'])
    expect(d.initial).toEqual(['Apply'])
  })

  it('says nothing changes and offers only the way out, holding the focus', async () => {
    const d = await open({ rows: [] })
    expect(d.text).toContain('Nothing changes')
    expect(d.items).toEqual([])
    expect(d.buttons).toEqual(['Close'])
    expect(d.initial).toEqual(['Close'])
    expect(document.activeElement?.textContent?.trim()).toBe('Close')
  })

  it('puts the focus on Close when the plan read turns out empty (items 13, 53)', async () => {
    await open({ rows: null })
    const focused = () => document.activeElement?.textContent?.trim()
    expect(focused()).toBe('Apply')
    await wrapper?.setProps({ rows: [] })
    await new Promise(r => setTimeout(r, 0))
    expect(document.activeElement).not.toBe(document.body)
    expect(focused()).toBe('Close')
  })

  it('turns Apply while the changes are read or the apply runs', async () => {
    expect((await open({ rows: null })).busyButtons).toBe(1)
    wrapper?.unmount()
    expect((await open({ rows, busy: true })).busyButtons).toBe(1)
  })

  it('answers apply and close', async () => {
    await open({ rows })
    const buttons = [...document.querySelectorAll('[role="alertdialog"] button')] as HTMLElement[]
    buttons.find(b => b.textContent?.includes('Apply'))?.click()
    buttons.find(b => b.textContent?.includes('Cancel'))?.click()
    expect(wrapper?.emitted('apply')).toHaveLength(1)
    expect(wrapper?.emitted('close')).toHaveLength(1)
  })

  it('is in Italian too', async () => {
    i18n.global.locale.value = 'it'
    const d = await open({ rows })
    expect(d.title).toBe('Applicare «Prestazioni massime»?')
    expect(d.buttons).toEqual(['Annulla', 'Applica'])
  })
})
