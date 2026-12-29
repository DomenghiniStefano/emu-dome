import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { i18n } from '@/i18n'
import { dsTexts } from '@/i18n/dsTexts'
import { DS_TEXTS } from '@/design-system/lib/texts'
import TouchEditorFolded from './TouchEditorFolded.vue'

vi.mock('@/emu', () => ({
  emu: { settings: { onChanged: () => Promise.resolve(() => {}) } },
}))

// The C06 tools folded (package a07-004): × «Esci senza salvare» first, waiting while a save is
// on its way.
let wrapper: ReturnType<typeof mount> | null = null
afterEach(() => {
  wrapper?.unmount()
  wrapper = null
})

function folded(busy: boolean) {
  i18n.global.locale.value = 'it'
  wrapper = mount(TouchEditorFolded, {
    props: { name: 'A', busy, canSave: true },
    global: { plugins: [i18n], provide: { [DS_TEXTS as symbol]: dsTexts } },
    attachTo: document.body,
  })
  return wrapper
}

describe('TouchEditorFolded', () => {
  it('leads with × «Esci senza salvare», which says so to the editor', async () => {
    const w = folded(false)
    const first = w.find('button')
    expect(first.attributes('aria-label')).toBe('Esci senza salvare')
    await first.trigger('click')
    expect(w.emitted('discard')).toHaveLength(1)
  })

  it('× waits while a save is on its way', async () => {
    const w = folded(true)
    await w.find('button').trigger('click')
    expect(w.emitted('discard')).toBeUndefined()
  })
})
