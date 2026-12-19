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

  describe('the focus after «Remove»', () => {
    const two = { name: 'Max money', code: '02000004 0000FFFF', enabled: false }
    const removeButtons = (w: ReturnType<typeof show>) =>
      w.findAll<HTMLElement>('button').filter(b => b.text() === 'Remove')
    const attached = () =>
      mount(CheatsPanel, {
        props: { gameId: 'gba:abc' as never },
        attachTo: document.body,
        global: { plugins: [i18n], provide: { [DS_TEXTS as symbol]: dsTexts } },
      })

    it('the last row removed: the focus goes to the row before it', async () => {
      bridge.get.mockResolvedValue({ supported: true, cheats: [one, two] })
      const w = attached()
      await flushPromises()
      const last = removeButtons(w)[1]!
      last.element.focus()
      await last.trigger('click')
      await flushPromises()
      expect(document.activeElement).toBe(removeButtons(w)[0]!.element)
      w.unmount()
    })

    it('the only cheat removed: the focus goes to «Add a cheat»’s name field', async () => {
      const w = attached()
      await flushPromises()
      const only = removeButtons(w)[0]!
      only.element.focus()
      await only.trigger('click')
      await flushPromises()
      expect(document.activeElement).toBe(w.get('input[type="text"]').element)
      w.unmount()
    })
  })
})
