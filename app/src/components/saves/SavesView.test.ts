// The saves' old place: where the import closes to. Asked from elsewhere (a game's details,
// Settings' row) it goes back there; opened from «Tutti i salvataggi» it returns to that page.
import { describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { defineComponent, h } from 'vue'
import SavesView from './SavesView.vue'

vi.mock('./AllSavesPage.vue', () => ({
  default: defineComponent({
    name: 'AllSavesPage',
    emits: ['openImport'],
    setup:
      (_, { emit }) =>
      () =>
        h('button', { onClick: () => emit('openImport') }, 'all'),
  }),
}))
vi.mock('./ImportSavePage.vue', () => ({
  default: defineComponent({
    name: 'ImportSavePage',
    emits: ['close'],
    setup:
      (_, { emit }) =>
      () =>
        h('button', { onClick: () => emit('close') }, 'import'),
  }),
}))

describe('SavesView', () => {
  it('closing an import asked from elsewhere goes back', async () => {
    const w = mount(SavesView, { props: { arrival: { game: null, importing: true } } })
    await w.get('button').trigger('click')
    expect(w.emitted('back')).toHaveLength(1)
  })

  it('closing an import opened from the list returns to the list', async () => {
    const w = mount(SavesView, { props: { arrival: null } })
    await w.get('button').trigger('click')
    expect(w.text()).toBe('import')
    await w.get('button').trigger('click')
    expect(w.text()).toBe('all')
    expect(w.emitted('back')).toBeUndefined()
  })
})
