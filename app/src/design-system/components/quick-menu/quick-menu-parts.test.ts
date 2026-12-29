import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { cwd } from 'node:process'
import { compile } from 'tailwindcss'
import { describe, expect, it } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import { mount } from '@vue/test-utils'
import { track, useNavHarness } from '@/design-system/components/navHarness'
import QuickMenu from './QuickMenu.vue'
import QuickMenuBase from './QuickMenuBase.vue'
import QuickMenuBody from './QuickMenuBody.vue'
import QuickMenuTop from './QuickMenuTop.vue'
import { scrollState } from './qmState'
import { QM_ROWS, QuickMenuForm } from './variants'

useNavHarness()

describe('the quick menu’s parts (Ridisegno 2 · 10)', () => {
  it('reads what the body has out of sight from its scroll', () => {
    expect(scrollState({ scrollTop: 0, scrollHeight: 100, clientHeight: 100 })).toEqual({
      more: 'none',
      scrolled: false,
      atEnd: true,
    })
    expect(scrollState({ scrollTop: 0, scrollHeight: 300, clientHeight: 100 }).more).toBe('below')
    expect(scrollState({ scrollTop: 200, scrollHeight: 300, clientHeight: 100 })).toEqual({
      more: 'above',
      scrolled: true,
      atEnd: true,
    })
    expect(scrollState({ scrollTop: 100, scrollHeight: 300, clientHeight: 100 }).more).toBe('both')
  })

  it('the sheet has its handle, which grows it and says so', async () => {
    const w = track(mount(QuickMenu, { props: { form: QuickMenuForm.Sheet } }))
    expect(w.attributes('role')).toBe('dialog')
    expect(w.attributes('aria-label')).toBe('Quick menu')
    const handle = w.get('[data-slot="ed-qm__handle"]')
    expect(handle.attributes('aria-label')).toBe('Expand the menu')
    await handle.trigger('click')
    expect(w.emitted('update:expanded')?.[0]).toEqual([true])
  })

  it('a drag down on the handle of the sheet at 66 % closes the menu', async () => {
    const w = track(mount(QuickMenu, { props: { form: QuickMenuForm.Sheet } }))
    const handle = w.get('[data-slot="ed-qm__handle"]')
    await handle.trigger('pointerdown', { clientY: 100, pointerId: 1 })
    await handle.trigger('pointerup', { clientY: 200, pointerId: 1 })
    expect(w.emitted('dismiss')).toHaveLength(1)
    expect(w.emitted('update:expanded')).toBeUndefined()
  })

  it('the side panel has no handle; the top names the game, an inner level has its way back', () => {
    const w = track(
      mount(QuickMenu, {
        props: { form: QuickMenuForm.Drawer },
        slots: {
          default: () => [
            h(QuickMenuTop, { title: 'Pocket Quest' }),
            h(QuickMenuTop, { title: 'Trucchi', back: true }),
          ],
        },
      }),
    )
    expect(w.find('[data-slot="ed-qm__handle"]').exists()).toBe(false)
    const tops = w.findAll('[data-slot="ed-qm__top"]')
    expect(tops[0]?.text()).toBe('Pocket Quest')
    expect(tops[1]?.find('button').attributes('aria-label')).toBe('Back')
  })

  it('the base shows the cue while the body has more below, until its end is seen', async () => {
    const w = track(
      mount(QuickMenu, {
        props: { form: QuickMenuForm.Sheet },
        slots: { default: () => [h(QuickMenuBody), h(QuickMenuBase)] },
      }),
    )
    const body = w.get('[data-slot="ed-qm__body"]').element as HTMLElement
    Object.defineProperty(body, 'scrollHeight', { value: 400, configurable: true })
    Object.defineProperty(body, 'clientHeight', { value: 100, configurable: true })
    await w.get('[data-slot="ed-qm__body"]').trigger('scroll')
    await nextTick()
    const cue = w.get('[data-slot="ed-qm__cue"]')
    expect(cue.text()).toBe('Pull up to see everything')
    expect(cue.attributes('aria-hidden')).toBe('true')
    await cue.trigger('click')
    expect(w.emitted('update:expanded')?.[0]).toEqual([true])
    body.scrollTop = 300
    await w.get('[data-slot="ed-qm__body"]').trigger('scroll')
    await nextTick()
    expect(w.find('[data-slot="ed-qm__cue"]').exists()).toBe(false)
  })

  it('each level starts unseen, and content arriving late shows the cue (DS.md «is-seen»)', async () => {
    const level = ref('home')
    const items = ref(0)
    const Menu = defineComponent({
      setup: () => () =>
        h(QuickMenu, { form: QuickMenuForm.Drawer }, () => [
          h(QuickMenuBody, { key: level.value }, () =>
            Array.from({ length: items.value }, (_, i) => h('p', { key: i }, String(i))),
          ),
          h(QuickMenuBase),
        ]),
    })
    const w = track(mount(Menu, { attachTo: document.body }))
    const body = () => w.get('[data-slot="ed-qm__body"]').element as HTMLElement
    const tall = (el: HTMLElement) => {
      Object.defineProperty(el, 'scrollHeight', { value: 400, configurable: true })
      Object.defineProperty(el, 'clientHeight', { value: 100, configurable: true })
    }
    // The first level is seen to its end.
    tall(body())
    body().scrollTop = 300
    await w.get('[data-slot="ed-qm__body"]').trigger('scroll')
    await nextTick()
    expect(w.find('[data-slot="ed-qm__body"]').attributes('data-seen')).toBe('')
    // Another level: its own body, unseen; its list arrives after the mount.
    level.value = 'cheats'
    await nextTick()
    await nextTick()
    tall(body())
    expect(w.find('[data-slot="ed-qm__cue"]').exists()).toBe(false)
    items.value = 12
    await nextTick()
    await new Promise(r => setTimeout(r, 0))
    await nextTick()
    expect(w.get('[data-slot="ed-qm__cue"]').text()).toBe('More below')
  })

  it('the sheet at rest does not scroll; a drag up on its body grows it (bundle.css 2937)', async () => {
    const w = track(
      mount(QuickMenu, {
        props: { form: QuickMenuForm.Sheet },
        slots: { default: () => [h(QuickMenuBody, () => h('button', { id: 'card' }))] },
        attachTo: document.body,
      }),
    )
    const body = w.get('[data-slot="ed-qm__body"]')
    expect(body.classes()).toContain('overflow-hidden')
    await body.trigger('pointerdown', { clientY: 300 })
    await body.trigger('pointerup', { clientY: 290 })
    expect(w.emitted('update:expanded')).toBeUndefined()
    await body.trigger('pointerdown', { clientY: 300 })
    await body.trigger('pointerup', { clientY: 200 })
    expect(w.emitted('update:expanded')?.[0]).toEqual([true])
  })
})

describe('the quick menu’s rows', () => {
  // happy-dom has no layout: the rules that put a Segmented under its row's name, full width.
  it('a row with a Segmented goes under its name, its options sharing the width', async () => {
    const index = readFileSync(resolve(cwd(), 'src/design-system/index.css'), 'utf8')
    const variants = index.match(/^@custom-variant [^{\n]+;$/gm) ?? []
    const compiler = await compile(`${variants.join('\n')}\n@tailwind utilities;`)
    const css = compiler.build(QM_ROWS.split(' '))
    const rules = css.match(/[^{}]*:has\(\[data-slot='ed-seg'\]\)/g) ?? []
    expect(rules.length).toBeGreaterThan(0)
    expect(css).toContain('ed-setting__control')
    expect(css).toContain('flex-direction: column')
  })
})
