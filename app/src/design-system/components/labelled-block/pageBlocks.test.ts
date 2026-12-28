import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { h } from 'vue'
import { CloudUpload, RefreshCw } from '@lucide/vue'
import { track, useNavHarness } from '@/design-system/components/navHarness'
import { Input, InputType, TextArea } from '@/design-system/components/input'
import { HowTo, List } from '@/design-system/components/list'
import { ModCount } from '@/design-system/components/setting-row'
import BlockSub from './BlockSub.vue'
import LabelledBlock from './LabelledBlock.vue'
import Note from './Note.vue'
import Preview from './Preview.vue'

useNavHarness()

// Ridisegno 2 · 03: the page blocks and the inputs' new forms.
describe('page blocks (Ridisegno 2 · 03)', () => {
  it('a block’s actions sit in its head, which then centres its parts', () => {
    const w = track(
      mount(LabelledBlock, {
        props: { title: 'Your games' },
        slots: { actions: () => h('button', { 'aria-label': 'Sort' }) },
      }),
    )
    const head = w.get('[data-slot="ed-block__head"]')
    expect(head.find('[data-slot="ed-block__actions"] button').exists()).toBe(true)
    expect(head.classes()).toContain('items-center')
    const bare = track(mount(LabelledBlock, { props: { title: 'Your games' } }))
    expect(bare.find('[data-slot="ed-block__actions"]').exists()).toBe(false)
  })

  it('a part of a block is an h3 that names what follows it', () => {
    const w = track(
      mount(BlockSub, {
        props: { title: 'Backups', note: 'Made when the game opens.' },
        slots: {
          default: (p: { titleId: string }) => h(List, { 'aria-labelledby': p.titleId }),
        },
      }),
    )
    const h3 = w.get('h3')
    expect(h3.text()).toBe('Backups')
    expect(w.get('[data-slot="ed-list"]').attributes('aria-labelledby')).toBe(h3.attributes('id'))
    expect(w.get('[data-slot="ed-block__note"]').text()).toBe('Made when the game opens.')
  })

  it('a note: its icon hidden from the reader, the warning marked', () => {
    const w = track(mount(Note, { props: { warning: true }, slots: { default: () => 'Careful' } }))
    expect(w.attributes('data-warning')).toBe('')
    expect(w.get('svg').attributes('aria-hidden')).toBe('true')
    expect(w.text()).toBe('Careful')
    const plain = track(mount(Note, { slots: { default: () => 'Info' } }))
    expect(plain.attributes('data-warning')).toBeUndefined()
  })

  it('the preview is a region named by its title, the shot described', () => {
    const w = track(
      mount(Preview, {
        props: { title: 'Preview', src: 'x.png', alt: 'Soft LCD' },
        slots: { default: () => 'Soft LCD · a screen' },
      }),
    )
    expect(w.element.tagName).toBe('ASIDE')
    expect(w.attributes('aria-label')).toBe('Preview')
    expect(w.get('img').attributes('alt')).toBe('Soft LCD')
  })

  it('the count of changed settings says it short and reads it whole', () => {
    const w = track(mount(ModCount, { props: { count: 2 } }))
    expect(w.get('[aria-hidden="true"]').text()).toBe('2 changed')
    expect(w.get('.sr-only').text()).toBe('2 settings changed')
    const none = track(mount(ModCount, { props: { count: 0 } }))
    expect(none.find('[data-slot="ed-modcount"]').exists()).toBe(false)
  })

  it('«How it works»: rows that do nothing, a focus stop each only in TV', () => {
    const items = [
      { icon: CloudUpload, text: 'Saves go to Drive.' },
      { icon: RefreshCw, text: 'The newest copy is taken.' },
    ]
    const desk = track(mount(HowTo, { props: { items }, attachTo: document.body }))
    const rows = desk.findAll('[data-slot="ed-item"]')
    expect(rows.map(r => r.text())).toEqual(['Saves go to Drive.', 'The newest copy is taken.'])
    expect(rows.every(r => r.element.tagName === 'DIV' && !r.attributes('tabindex'))).toBe(true)
    desk.unmount()

    const tv = document.createElement('div')
    tv.setAttribute('data-layout', 'tv')
    document.body.append(tv)
    const w = track(mount(HowTo, { props: { items }, attachTo: tv }))
    return w.vm.$nextTick().then(() => {
      expect(w.findAll('[data-slot="ed-item"]').map(r => r.attributes('tabindex'))).toEqual([
        '0',
        '0',
      ])
      tv.remove()
    })
  })

  it('«How it works» follows TV mode coming and going while it is shown', async () => {
    const items = [{ icon: RefreshCw, text: 'The newest copy is taken.' }]
    const w = track(mount(HowTo, { props: { items }, attachTo: document.body }))
    const stop = () => w.get('[data-slot="ed-item"]').attributes('tabindex')
    expect(stop()).toBeUndefined()
    document.documentElement.setAttribute('data-layout', 'tv')
    try {
      await new Promise(r => setTimeout(r))
      await w.vm.$nextTick()
      expect(stop()).toBe('0')
    } finally {
      document.documentElement.removeAttribute('data-layout')
    }
    await new Promise(r => setTimeout(r))
    await w.vm.$nextTick()
    expect(stop()).toBeUndefined()
  })

  it('a search holds one «Clear» while it has text; code is a mono field of several lines', () => {
    const s = track(mount(Input, { props: { type: InputType.Search, modelValue: 'audio' } }))
    expect(s.attributes('data-search')).toBe('')
    expect(s.findAll('button').length).toBe(1)
    const t = track(mount(Input, { props: { modelValue: 'audio' } }))
    expect(t.attributes('data-search')).toBeUndefined()
    const c = track(mount(TextArea, { props: { code: true, modelValue: '0200' } }))
    expect(c.attributes('data-code')).toBe('')
    expect(c.get('textarea').classes()).toContain('ed-code')
  })
})
