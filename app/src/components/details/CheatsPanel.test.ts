import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { i18n } from '@/i18n'
import { dsTexts } from '@/i18n/dsTexts'
import { DS_TEXTS } from '@/design-system/lib/texts'
import CheatsPanel from './CheatsPanel.vue'

const bridge = vi.hoisted(() => ({
  get: vi.fn(),
  set: vi.fn(),
  importFile: vi.fn(),
  notify: vi.fn(),
  failWith: vi.fn(),
}))
vi.mock('@/emu', () => ({
  emu: { cheats: { get: bridge.get, set: bridge.set, import: bridge.importFile } },
}))
vi.mock('@/composables/useToasts', () => ({
  useToasts: () => ({ notify: bridge.notify }),
  useErrorSink: () => bridge.failWith,
}))

const one = { name: 'Infinite lives', code: '02000000 00000063', enabled: true }

function show() {
  return mount(CheatsPanel, {
    props: { gameId: 'gba:abc' as never },
    global: { plugins: [i18n], provide: { [DS_TEXTS as symbol]: dsTexts } },
  })
}

beforeEach(() => {
  vi.clearAllMocks()
  i18n.global.locale.value = 'en'
  bridge.get.mockResolvedValue({ supported: true, cheats: [one] })
  bridge.set.mockImplementation(async (_id: string, list: unknown[]) => list)
})

describe('CheatsPanel', () => {
  it('keeps the lead whenever the console takes cheats, the last cheat removed included', async () => {
    const w = show()
    await flushPromises()
    const lead = 'Cheats change this game while you play.'
    expect(w.text()).toContain(lead)
    await w
      .findAll('button')
      .find(b => b.text() === 'Remove')!
      .trigger('click')
    await flushPromises()
    expect(w.text()).toContain(lead)
    expect(w.text()).toContain('No cheats yet')
  })

  it('says a cheat was removed, and added, once saved', async () => {
    const w = show()
    await flushPromises()
    await w
      .findAll('button')
      .find(b => b.text() === 'Remove')!
      .trigger('click')
    await flushPromises()
    expect(bridge.notify).toHaveBeenLastCalledWith('Cheat removed')

    await w.get('textarea').setValue('0200 0001')
    await w
      .findAll('button')
      .find(b => b.text() === 'Add')!
      .trigger('click')
    await flushPromises()
    expect(bridge.notify).toHaveBeenLastCalledWith('Cheat added')
  })

  it('says nothing when the save failed (the error says itself)', async () => {
    const w = show()
    await flushPromises()
    bridge.set.mockRejectedValueOnce({ code: 'cheatsWriteFailed' })
    await w
      .findAll('button')
      .find(b => b.text() === 'Remove')!
      .trigger('click')
    await flushPromises()
    expect(bridge.notify).not.toHaveBeenCalled()
    expect(bridge.failWith).toHaveBeenCalled()
  })

  it('names the name and code fields by their labels; the code takes several lines', async () => {
    const w = show()
    await flushPromises()
    const name = w.get('input[type="text"]')
    const code = w.get('textarea')
    expect(w.get(`label[for="${name.attributes('id')}"]`).text()).toBe('Name')
    expect(w.get(`label[for="${code.attributes('id')}"]`).text()).toBe('Code')
    // Each cheat's switch is named by its row.
    const sw = w.get('input[role="switch"]')
    expect(w.get(`#${sw.attributes('aria-labelledby')}`).text()).toBe('Infinite lives')
  })
})
