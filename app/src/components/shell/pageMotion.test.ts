import { describe, expect, it } from 'vitest'
import { Transition, defineComponent, h, nextTick, onMounted, ref } from 'vue'
import { mount } from '@vue/test-utils'
import type { GameId } from '@/emu'
import { focusInitial } from '@/nav'
import {
  START,
  back,
  closeDetails,
  moved,
  openDetails,
  openSection,
  pickSection,
  type Route,
} from './route'
import { PAGE_TRANSITION, PageMotion, pageMotion, pageMove, releaseLeaving } from './pageMotion'

const game = 'gba:01' as GameId
const step = (from: Route, to: Route | null) => pageMove(from, to ?? START)

describe('pageMove', () => {
  it('a bottom-bar root from another section is a root, whatever the trail held', () => {
    const settings = pickSection(START, 'settings')
    expect(pageMove(START, settings)).toBe('root')
    const details = moved(START, openDetails(START, game))
    expect(pageMove(details, pickSection(details, 'notifications'))).toBe('root')
    // Back from a root other than the Library goes to the Library as a root too.
    expect(step(settings, back(settings))).toBe('root')
  })

  it('a move into a page is forward, Back from it back', () => {
    const settings = pickSection(START, 'settings')
    const saves = moved(settings, openSection(settings, 'saves'))
    expect(pageMove(settings, saves)).toBe('forward')
    expect(step(saves, back(saves))).toBe('back')
    const details = moved(START, openDetails(START, game))
    expect(pageMove(START, details)).toBe('forward')
    expect(pageMove(details, closeDetails(details))).toBe('back')
  })
})

describe('pageMotion', () => {
  it('the phone pushes, pops and fades through; desktop and TV always fade', () => {
    expect(pageMotion(true, 'forward')).toBe(PageMotion.Push)
    expect(pageMotion(true, 'back')).toBe(PageMotion.Pop)
    expect(pageMotion(true, 'root')).toBe(PageMotion.Through)
    for (const move of ['forward', 'back', 'root'] as const)
      expect(pageMotion(false, move)).toBe(PageMotion.Fade)
  })
})

describe('releaseLeaving', () => {
  it('the new page takes its first focus while the old one is still going', async () => {
    // The old page's button has the focus; the page changes in a real <Transition>.
    const page = ref<'a' | 'b'>('a')
    const Page = defineComponent({
      props: { name: { type: String, required: true } },
      setup(props) {
        const el = ref<HTMLElement | null>(null)
        onMounted(() => el.value && focusInitial(el.value, { unlessMoved: true }))
        return () => h('main', { ref: el }, [h('button', { 'data-nav-initial': '' }, props.name)])
      },
    })
    const w = mount(
      defineComponent({
        setup: () => () =>
          h(
            Transition,
            { ...PAGE_TRANSITION[PageMotion.Push], onBeforeLeave: releaseLeaving },
            () => h(Page, { key: page.value, name: page.value }),
          ),
      }),
      { attachTo: document.body, global: { stubs: { transition: false } } },
    )
    await nextTick()
    w.find('button').element.focus()
    expect(document.activeElement?.textContent).toBe('a')
    page.value = 'b'
    await nextTick()
    expect(document.activeElement?.textContent).toBe('b')
    // The old page, still there while it goes, takes nothing.
    const old = [...document.querySelectorAll('main')].find(m => m.textContent === 'a')
    expect(old?.inert).toBe(true)
    w.unmount()
  })
})
