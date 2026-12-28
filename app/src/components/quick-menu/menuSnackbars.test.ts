import { afterEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { mount, type VueWrapper } from '@vue/test-utils'
import { i18n } from '@/i18n'
import { dsTexts } from '@/i18n/dsTexts'
import { DS_TEXTS } from '@/design-system/lib/texts'
import { createToasts } from '@/composables/useToasts'
import MenuSnackbars from './MenuSnackbars.vue'

vi.mock('@/emu', () => ({ emu: {} }))

const global = { plugins: [i18n], provide: { [DS_TEXTS as symbol]: dsTexts } }
let mounted: VueWrapper | null = null
afterEach(() => {
  mounted?.unmount()
  mounted = null
})

function setup(tv = false) {
  const toasts = createToasts()
  const app = createToasts()
  const w = mount(MenuSnackbars, {
    props: { toasts, app, game: 'gba:01', tv },
    global,
    attachTo: document.body,
  })
  mounted = w
  return { w, toasts, app }
}
const undo = (run: () => void) => ({ label: 'Undo', name: 'Undo the save', run })

describe('the quick menu’s outcomes (DS.md «QuickMenu» «Esiti»)', () => {
  it('shows an outcome inside the menu, and a newer one of the same source takes its place', async () => {
    const { w, toasts } = setup()
    const first = vi.fn()
    const second = vi.fn()
    toasts.notify('Saved to slot 1', { key: 'qm-save', action: undo(first), game: 'gba:01' })
    await nextTick()
    toasts.notify('Saved to slot 2', { key: 'qm-save', action: undo(second), game: 'gba:01' })
    await nextTick()
    await nextTick()
    const bars = w.findAll('[data-slot="ed-snackbar"]')
    expect(bars).toHaveLength(1)
    expect(bars[0]?.text()).toContain('Saved to slot 2')
    await w.get('[data-slot="ed-snackbar"] button').trigger('click')
    expect(second).toHaveBeenCalledOnce()
    expect(first).not.toHaveBeenCalled()
  })

  it('keeps the shared end of a source while one replaces another, and runs it once at the end', async () => {
    const { w, toasts } = setup()
    const gone = vi.fn()
    toasts.notify('LCD applied', { key: 'qm-screens', action: undo(vi.fn()), gone })
    await nextTick()
    toasts.notify('CRT applied', { key: 'qm-screens', action: undo(vi.fn()), gone })
    await nextTick()
    await nextTick()
    expect(gone).not.toHaveBeenCalled()
    await w.get('[data-slot="ed-snackbar"] button').trigger('click')
    expect(gone).toHaveBeenCalledOnce()
  })

  it('in TV draws no button: X runs the action, and the words say the key', async () => {
    const { w, toasts } = setup(true)
    const run = vi.fn()
    toasts.notify('Saved to slot 1', { key: 'qm-save', action: undo(run), game: 'gba:01' })
    await nextTick()
    await nextTick()
    expect(w.find('[data-slot="ed-snackbar"] button').exists()).toBe(false)
    expect(w.get('[data-slot="ed-snackbar"]').text()).toContain('Undo with')
    const exposed = w.vm as unknown as { act: () => boolean; acting: () => boolean }
    expect(exposed.acting()).toBe(true)
    expect(exposed.act()).toBe(true)
    expect(run).toHaveBeenCalledOnce()
    expect(exposed.act()).toBe(false)
  })

  it('moves what is left over the game when the menu closes', async () => {
    const { w, toasts, app } = setup()
    toasts.notify('Saved to slot 1', { key: 'qm-save', action: undo(vi.fn()), game: 'gba:01' })
    await nextTick()
    await nextTick()
    w.unmount()
    mounted = null
    expect(app.list.value.map(t => [t.text, t.key, t.game])).toEqual([
      ['Saved to slot 1', 'qm-save', 'gba:01'],
    ])
  })
})
