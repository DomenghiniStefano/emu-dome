// nav.ts beyond the primitives (design-system/components/navHarness.ts and each component's test): the first focus of a screen, Esc as
// `back`, the scope tree (who receives the steps, `back` / `tab` bubbling) and which elements a
// step can land on. happy-dom computes no layout: every element gets a rect (10x10 at the origin
// unless placed), so it counts as shown.
import { mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { Teleport, defineComponent, h, nextTick, ref, type Ref, type VNode } from 'vue'
import {
  dispatchNav,
  focusInitial,
  keyToNav,
  useEscapeBack,
  useNavGrid,
  useNavScope,
  useNavSection,
  type GridStep,
  onHomeButton,
} from './nav'
import type { NavAction } from './emu'

const rects = new WeakMap<Element, DOMRect>()
const place = (el: Element, x: number, y: number) => rects.set(el, new DOMRect(x, y, 10, 10))

beforeAll(() => {
  HTMLElement.prototype.getBoundingClientRect = function () {
    return rects.get(this) ?? new DOMRect(0, 0, 10, 10)
  }
  HTMLElement.prototype.getClientRects = function () {
    return [this.getBoundingClientRect()] as unknown as DOMRectList
  }
  HTMLElement.prototype.scrollIntoView = () => {}
})

const mounted: VueWrapper[] = []
afterEach(() => {
  mounted.splice(0).forEach(w => w.unmount())
  document.body.innerHTML = ''
})

const esc = () => {
  const e = new KeyboardEvent('keydown', { code: 'Escape', cancelable: true })
  window.dispatchEvent(e)
  return e
}

/** A part registered the way a screen does it; `children` render inside its root. */
function part(setup: (root: Ref<HTMLElement | null>) => void, children: () => VNode[] = () => []) {
  const Part = defineComponent({
    setup() {
      const root = ref<HTMLElement | null>(null)
      setup(root)
      return () => h('section', { ref: root }, children())
    },
  })
  const w = mount(Part, { attachTo: document.body })
  mounted.push(w)
  return w
}

describe('focusInitial', () => {
  const root = (html: string) => {
    const el = document.createElement('div')
    el.innerHTML = html
    document.body.append(el)
    return el
  }

  it('focuses the marked element, else the first focusable', () => {
    const r = root('<button id="a"></button><button id="b" data-nav-initial></button>')
    focusInitial(r)
    expect(document.activeElement?.id).toBe('b')
    const plain = root('<button id="c"></button><button id="d"></button>')
    focusInitial(plain)
    expect(document.activeElement?.id).toBe('c')
  })

  it('takes the first focus without scrolling the page to it', () => {
    const r = root('<button id="a" data-nav-initial data-nav-still></button>')
    const scroll = vi.fn()
    r.querySelector<HTMLElement>('#a')!.scrollIntoView = scroll
    focusInitial(r)
    expect(document.activeElement?.id).toBe('a')
    expect(scroll).not.toHaveBeenCalled()
  })

  it('skips a disabled mark for the first focusable', () => {
    const r = root('<button id="a"></button><button id="b" data-nav-initial disabled></button>')
    focusInitial(r)
    expect(document.activeElement?.id).toBe('a')
  })

  it('skips a mark inside inert: the page a transition is taking away', () => {
    const r = root(
      '<div inert><button id="leaving" data-nav-initial></button></div><button id="arriving" data-nav-initial></button>',
    )
    focusInitial(r)
    expect(document.activeElement?.id).toBe('arriving')
  })

  it('unlessMoved: takes the focus from nowhere or from the rail, never from elsewhere', () => {
    const rail = root('<button id="rail" aria-current="page"></button><button id="other"></button>')
    const r = root('<button id="first" data-nav-initial></button>')
    focusInitial(r, { unlessMoved: true })
    expect(document.activeElement?.id).toBe('first')

    rail.querySelector<HTMLElement>('#rail')?.focus()
    focusInitial(r, { unlessMoved: true })
    expect(document.activeElement?.id).toBe('first')

    rail.querySelector<HTMLElement>('#other')?.focus()
    focusInitial(r, { unlessMoved: true })
    expect(document.activeElement?.id).toBe('other')
  })
})

describe('Esc', () => {
  it('is the back of a scope that asks for it, and of no other', () => {
    const back = vi.fn()
    part(root => useNavScope(root, { back }))
    esc()
    expect(back).not.toHaveBeenCalled()

    const escBack = vi.fn()
    part(root => useNavScope(root, { back: escBack, escape: true }))
    const e = esc()
    expect(escBack).toHaveBeenCalledOnce()
    expect(e.defaultPrevented).toBe(true)
  })

  it('goes to the part inside the scope that receives the steps (B = Esc)', () => {
    const screenBack = vi.fn()
    const detailsBack = vi.fn()
    // A screen with a part that goes back on Esc by itself (the game details in the shell).
    const Details = defineComponent({
      setup() {
        const root = ref<HTMLElement | null>(null)
        useEscapeBack(root, detailsBack)
        return () => h('div', { ref: root })
      },
    })
    part(
      root => useNavScope(root, { back: screenBack }),
      () => [h(Details)],
    )
    esc()
    expect(detailsBack).toHaveBeenCalledOnce()
    expect(screenBack).not.toHaveBeenCalled()

    // A popover opened above it takes the steps: Esc closes the popover only.
    const close = vi.fn()
    const popover = part(root => useNavScope(root, { back: close, escape: true }))
    esc()
    expect(close).toHaveBeenCalledOnce()
    expect(detailsBack).toHaveBeenCalledOnce()

    // Closed again: Esc is the details' once more.
    popover.unmount()
    mounted.splice(mounted.indexOf(popover), 1)
    esc()
    expect(detailsBack).toHaveBeenCalledTimes(2)
  })

  it('stops with the part', () => {
    const back = vi.fn()
    const w = part(root => useNavScope(root, { back, escape: true }))
    w.unmount()
    mounted.splice(mounted.indexOf(w), 1)
    esc()
    expect(back).not.toHaveBeenCalled()
  })
})

/** A component registering `register(root)` around `children`, rendered as a `<div>`. */
function scoped(
  register: (root: Ref<HTMLElement | null>) => void,
  children: () => VNode[] = () => [],
  attrs: Record<string, unknown> = {},
) {
  return defineComponent({
    setup() {
      const root = ref<HTMLElement | null>(null)
      register(root)
      return () => h('div', { ref: root, ...attrs }, children())
    },
  })
}

describe('the scope tree', () => {
  it('a child scope mounted in the same tick as its parent receives the steps', () => {
    const parentBack = vi.fn()
    const childBack = vi.fn()
    const Child = scoped(root => useNavScope(root, { back: childBack }))
    // Vue runs the child's onMounted before the parent's: a flat stack let the parent win.
    part(
      root => useNavScope(root, { back: parentBack }),
      () => [h(Child)],
    )
    dispatchNav('back')
    expect(childBack).toHaveBeenCalledOnce()
    expect(parentBack).not.toHaveBeenCalled()
  })

  it('back and tab bubble from a section to its screen when the section leaves them', () => {
    const screenBack = vi.fn()
    const screenTab = vi.fn()
    let deep = true
    const sectionBack = vi.fn(() => (deep ? undefined : false))
    const Section = scoped(root => useNavSection(root, { back: sectionBack }))
    part(
      root => useNavScope(root, { back: screenBack, tab: screenTab }),
      () => [h(Section)],
    )
    // One step down: the section goes back up itself.
    dispatchNav('back')
    expect(sectionBack).toHaveBeenCalledOnce()
    expect(screenBack).not.toHaveBeenCalled()
    // At its top it returns false: the screen takes the step.
    deep = false
    dispatchNav('back')
    expect(screenBack).toHaveBeenCalledOnce()
    // No `tab` of its own: L1 / R1 reach the screen.
    dispatchNav('next')
    expect(screenTab).toHaveBeenCalledWith(1)
  })

  it('L2 / R2 go to the levels, apart from L1 / R1 (the tabs)', () => {
    const screenTab = vi.fn()
    const sectionLevel = vi.fn()
    const Section = scoped(root => useNavSection(root, { level: sectionLevel }))
    part(
      root => useNavScope(root, { tab: screenTab }),
      () => [h(Section)],
    )
    dispatchNav('prevLevel')
    expect(sectionLevel).toHaveBeenCalledWith(-1)
    dispatchNav('nextLevel')
    expect(sectionLevel).toHaveBeenLastCalledWith(1)
    expect(screenTab).not.toHaveBeenCalled()
    // The section's levels do not take L1 / R1: they go on to the screen's tabs.
    dispatchNav('prev')
    expect(screenTab).toHaveBeenCalledWith(-1)
    expect(sectionLevel).toHaveBeenCalledTimes(2)
  })

  it('of sections side by side, the one holding the focus receives the steps, not the newest', () => {
    const firstBack = vi.fn()
    const lastBack = vi.fn()
    const First = scoped(
      root => useNavSection(root, { back: firstBack }),
      () => [h('button', { id: 'in-first' })],
    )
    const Last = scoped(root => useNavSection(root, { back: lastBack }))
    part(
      root => useNavScope(root, {}),
      () => [h(First), h(Last)],
    )
    document.getElementById('in-first')?.focus()
    dispatchNav('back')
    expect(firstBack).toHaveBeenCalledOnce()
    expect(lastBack).not.toHaveBeenCalled()
  })

  it('a popover the older section opened, portaled to the body, receives the steps', () => {
    const firstBack = vi.fn()
    const lastBack = vi.fn()
    const popoverBack = vi.fn()
    const Popover = scoped(
      root => useNavScope(root, { back: popoverBack }),
      () => [h('button', { id: 'in-popover' })],
    )
    const First = scoped(
      root => useNavSection(root, { back: firstBack }),
      () => [h(Teleport, { to: 'body' }, [h(Popover)])],
    )
    const Last = scoped(root => useNavSection(root, { back: lastBack }))
    part(
      root => useNavScope(root, {}),
      () => [h(First), h(Last)],
    )
    document.getElementById('in-popover')?.focus()
    dispatchNav('back')
    expect(popoverBack).toHaveBeenCalledOnce()
    expect(firstBack).not.toHaveBeenCalled()
    expect(lastBack).not.toHaveBeenCalled()
  })

  it('a dialog newer than the section holding the focus still takes the steps', () => {
    const sectionBack = vi.fn()
    const dialogBack = vi.fn()
    const Section = scoped(
      root => useNavSection(root, { back: sectionBack }),
      () => [h('button', { id: 'in-section' })],
    )
    const Dialog = scoped(root => useNavScope(root, { back: dialogBack }))
    part(
      root => useNavScope(root, {}),
      () => [h(Section), h(Dialog)],
    )
    document.getElementById('in-section')?.focus()
    dispatchNav('back')
    expect(dialogBack).toHaveBeenCalledOnce()
    expect(sectionBack).not.toHaveBeenCalled()
  })

  it('with the focus on the body the newest section receives the steps', () => {
    const firstBack = vi.fn()
    const lastBack = vi.fn()
    const First = scoped(root => useNavSection(root, { back: firstBack }))
    const Last = scoped(root => useNavSection(root, { back: lastBack }))
    part(
      root => useNavScope(root, {}),
      () => [h(First), h(Last)],
    )
    ;(document.activeElement as HTMLElement | null)?.blur()
    dispatchNav('back')
    expect(lastBack).toHaveBeenCalledOnce()
    expect(firstBack).not.toHaveBeenCalled()
  })

  it('when the section holding the focus goes, the newest one left receives the steps', async () => {
    const firstBack = vi.fn()
    const lastBack = vi.fn()
    const show = ref(true)
    const First = scoped(root => useNavSection(root, { back: firstBack }))
    const Last = scoped(
      root => useNavSection(root, { back: lastBack }),
      () => [h('button', { id: 'in-last' })],
    )
    part(
      root => useNavScope(root, {}),
      () => [h(First), show.value ? h(Last) : null].filter((v): v is VNode => v !== null),
    )
    document.getElementById('in-last')?.focus()
    show.value = false
    await nextTick()
    expect(() => dispatchNav('back')).not.toThrow()
    expect(firstBack).toHaveBeenCalledOnce()
    expect(lastBack).not.toHaveBeenCalled()
  })

  it('Y (search) bubbles from a section to the screen, and a dialog above stops it', () => {
    const search = vi.fn()
    const Section = scoped(root => useNavSection(root, {}))
    const screen = part(
      root => useNavScope(root, { search }),
      () => [h(Section)],
    )
    dispatchNav('search')
    expect(search).toHaveBeenCalledOnce()
    screen.unmount()
    mounted.splice(mounted.indexOf(screen), 1)
    const behind = vi.fn()
    const Dialog = scoped(root => useNavScope(root, {}))
    part(
      root => useNavScope(root, { search: behind }),
      () => [h(Dialog)],
    )
    dispatchNav('search')
    expect(behind).not.toHaveBeenCalled()
  })

  it('a scope that owns its steps sees each one first, and leaves the rest to nav.ts', () => {
    const back = vi.fn()
    // Takes Select and the left arrow, nothing else.
    const own = vi.fn((a: NavAction) => (a === 'select' || a === 'left' ? undefined : false))
    part(
      root => useNavScope(root, { back, own }),
      () => [h('button', { id: 'a' })],
    )
    dispatchNav('select')
    dispatchNav('left')
    expect(own).toHaveBeenCalledWith('select')
    expect(back).not.toHaveBeenCalled()
    // Not taken: nav.ts goes on (B reaches `back`).
    dispatchNav('back')
    expect(own).toHaveBeenLastCalledWith('back')
    expect(back).toHaveBeenCalledOnce()
  })

  it('a section that owns its steps sees them while the focus is inside it', async () => {
    const own = vi.fn((a: NavAction) => (a === 'left' ? undefined : false))
    const Section = scoped(
      root => useNavSection(root, { own }),
      () => [h('button', { id: 'row' })],
    )
    part(
      root => useNavScope(root, {}),
      () => [h('button', { id: 'tab' }), h(Section)],
    )
    await nextTick()
    const row = document.getElementById('row')
    const tab = document.getElementById('tab')
    if (!row || !tab) throw new Error('not rendered')
    row.focus()
    dispatchNav('left')
    expect(own).toHaveBeenCalledWith('left')
    expect(document.activeElement).toBe(row)
    // Outside the section: not asked.
    own.mockClear()
    tab.focus()
    dispatchNav('left')
    expect(own).not.toHaveBeenCalled()
  })

  it('a dialog above an owning section takes the steps itself', async () => {
    const own = vi.fn(() => undefined)
    const dialogBack = vi.fn()
    const Dialog = scoped(
      root => useNavScope(root, { back: dialogBack }),
      () => [h('button', { id: 'option' })],
    )
    const Section = scoped(
      root => useNavSection(root, { own }),
      () => [h(Dialog)],
    )
    part(
      root => useNavScope(root, {}),
      () => [h(Section)],
    )
    await nextTick()
    document.getElementById('option')?.focus()
    dispatchNav('back')
    expect(own).not.toHaveBeenCalled()
    expect(dialogBack).toHaveBeenCalledOnce()
  })

  it('a dialog above a section ends the bubbling: the screen behind it gets nothing', () => {
    const screenBack = vi.fn()
    const sectionBack = vi.fn(() => false)
    const Dialog = scoped(root => useNavScope(root, { back: () => false }))
    const Section = scoped(
      root => useNavSection(root, { back: sectionBack }),
      () => [h(Dialog)],
    )
    part(
      root => useNavScope(root, { back: screenBack }),
      () => [h(Section)],
    )
    dispatchNav('back')
    expect(sectionBack).not.toHaveBeenCalled()
    expect(screenBack).not.toHaveBeenCalled()
  })

  it('a section does not hold the focus: a step leaves it for the rest of the screen', async () => {
    const Section = scoped(
      root => useNavSection(root, {}),
      () => [h('button', { id: 'inside' })],
    )
    part(
      root => useNavScope(root, {}),
      () => [h('button', { id: 'rail' }), h(Section)],
    )
    await nextTick()
    const rail = document.getElementById('rail')
    const inside = document.getElementById('inside')
    if (!rail || !inside) throw new Error('not rendered')
    place(rail, 0, 0)
    place(inside, 50, 0)
    inside.focus()
    dispatchNav('left')
    expect(document.activeElement).toBe(rail)
  })
})

describe('where a step lands', () => {
  /** A screen with `#from` at the origin and the other buttons placed right of it, in order. */
  async function row(buttons: Record<string, unknown>[]) {
    part(
      root => useNavScope(root, {}),
      () => [h('button', { id: 'from' }), ...buttons.map(attrs => h('button', attrs))],
    )
    await nextTick()
    const from = document.getElementById('from')
    if (!from) throw new Error('not rendered')
    place(from, 0, 0)
    buttons.forEach((b, i) => {
      const el = document.getElementById(String(b.id))
      if (el) place(el, 20 + i * 20, 0)
    })
    from.focus()
  }

  it('skips aria-disabled, inert and visibility:hidden elements', async () => {
    await row([
      { id: 'aria', 'aria-disabled': 'true' },
      { id: 'hidden', style: 'visibility: hidden' },
      { id: 'target' },
    ])
    dispatchNav('right')
    expect(document.activeElement?.id).toBe('target')

    document.getElementById('target')?.setAttribute('inert', '')
    document.getElementById('from')?.focus()
    dispatchNav('right')
    expect(document.activeElement?.id).toBe('from')
  })

  it('looks in the scroll container first, then in the whole screen', async () => {
    const List = defineComponent({
      setup() {
        const list = ref<HTMLElement | null>(null)
        return () =>
          h('ul', { ref: list, id: 'list', style: 'overflow-y: auto' }, [
            h('button', { id: 'a' }),
            h('button', { id: 'b' }),
          ])
      },
    })
    part(
      root => useNavScope(root, {}),
      () => [h(List), h('button', { id: 'out' })],
    )
    await nextTick()
    const [list, a, b, out] = ['list', 'a', 'b', 'out'].map(id => document.getElementById(id))
    if (!list || !a || !b || !out) throw new Error('not rendered')
    Object.defineProperty(list, 'scrollHeight', { value: 500 })
    Object.defineProperty(list, 'clientHeight', { value: 100 })
    place(a, 0, 0)
    // In the list, far down; out of it, just below but off to the side (it would win on score).
    place(b, 0, 200)
    place(out, 30, 20)
    const outRect = vi.spyOn(out, 'getBoundingClientRect')
    a.focus()
    dispatchNav('down')
    expect(document.activeElement).toBe(b)
    // The rest of the screen was not measured.
    expect(outRect).not.toHaveBeenCalled()
    // Nothing further down in the list: the whole screen.
    dispatchNav('right')
    expect(document.activeElement).toBe(out)
  })

  /**
   * Two settings rows as the desk draws them (r11): the name on the left with «Ripristina» under
   * it, the control at the top right; under them a full-width element in the left column.
   */
  async function settingRows() {
    part(
      root => useNavScope(root, {}),
      () => [
        h('button', { id: 'level' }),
        h('button', { id: 'beside' }),
        h('button', { id: 'column' }),
        h('div', { 'data-nav-row': '' }, [
          h('button', { id: 'reset1' }),
          h('button', { id: 'control1' }),
        ]),
        h('div', { 'data-nav-row': '' }, [
          h('button', { id: 'reset2' }),
          h('button', { id: 'control2' }),
        ]),
        h('button', { id: 'jump' }),
      ],
    )
    await nextTick()
    const at = (id: string, x: number, y: number, w = 10, hh = 10) => {
      const el = document.getElementById(id)
      if (!el) throw new Error('not rendered')
      rects.set(el, new DOMRect(x, y, w, hh))
      return el
    }
    // Row 1 from 100 to 160: the control at its top right, «Ripristina» at its bottom left.
    // Row 2 from 160 to 220 the same; the next row's control (172) is nearer to «Ripristina» (140)
    // than this row's own (104) is, the score's way.
    const els = {
      level: at('level', 0, 0, 200, 30),
      // On the level's line, a pixel lower (a visually hidden radio): beside it, not below.
      beside: at('beside', 400, 29, 1, 1),
      // Another column's element, in no marked line: the step does not zigzag to it.
      column: at('column', 600, 60, 14, 14),
      reset1: at('reset1', 0, 140, 80, 18),
      control1: at('control1', 900, 104, 14, 14),
      reset2: at('reset2', 0, 200, 80, 18),
      control2: at('control2', 900, 172, 14, 14),
      jump: at('jump', 0, 240, 1000, 40),
    }
    return els
  }

  it('◀ ▶ stay in the line marked data-nav-row while it has something that way', async () => {
    const { reset1, control1 } = await settingRows()
    reset1.focus()
    dispatchNav('right')
    expect(document.activeElement).toBe(control1)
  })

  it('↓ takes a line lying entirely before the best one in line (FocusFinder beamBeats)', async () => {
    const { level, reset1, control1, reset2, control2, jump } = await settingRows()
    // From the level down, every element line by line: the control at the top of a row comes
    // before its «Ripristina», which the score would reach first (no sideways gap).
    level.focus()
    const walk = [level]
    for (let i = 0; i < 5; i++) {
      dispatchNav('down')
      walk.push(document.activeElement as HTMLElement)
    }
    expect(walk).toEqual([level, control1, reset1, control2, reset2, jump])
    // ↑ the same way: from the second «Ripristina», its own control before the first «Ripristina».
    reset2.focus()
    dispatchNav('up')
    expect(document.activeElement).toBe(control2)
  })

  it('↑ takes the next line even with nothing in line above (Game Boy «Modello»)', async () => {
    const { control1, control2, jump, reset1, reset2 } = await settingRows()
    // From a wide control's left end: the first row's is less to the side, the second one's nearer.
    rects.set(control1, new DOMRect(877, 353, 70, 24))
    rects.set(control2, new DOMRect(977, 407, 240, 32))
    rects.set(reset2, new DOMRect(746, 629, 123, 24))
    rects.set(reset1, new DOMRect(0, 700, 80, 18))
    rects.set(jump, new DOMRect(0, 740, 1000, 40))
    reset2.focus()
    dispatchNav('up')
    expect(document.activeElement).toBe(control2)
  })

  // Ridisegno 25b: «Effetti schermo», ↓ from the chosen card skipped the next rows' controls.
  it('↓ from a card with nothing in line under it takes the next line (Effetto schermo)', async () => {
    const { control1, control2, jump, reset1, reset2 } = await settingRows()
    // A card in the middle of its row; under it the next row's slider far right, its «Ripristina»
    // at the left, and a left-aligned element further down that wins on score alone.
    rects.set(control1, new DOMRect(300, 40, 120, 50))
    rects.set(reset1, new DOMRect(0, 40, 80, 18))
    rects.set(control2, new DOMRect(900, 172, 14, 14))
    rects.set(reset2, new DOMRect(0, 200, 80, 18))
    rects.set(jump, new DOMRect(0, 240, 200, 40))
    control1.focus()
    dispatchNav('down')
    expect(document.activeElement).toBe(control2)
    dispatchNav('down')
    expect(document.activeElement).toBe(reset2)
  })

  /** A column 300 tall that scrolls: a bar 100 tall marked data-nav-sticky, row 1 scrolled under
   * it (from 40 to 80), row 2 clear of it. */
  async function underBar(position: string) {
    part(
      root => useNavScope(root, {}),
      () => [
        h('div', { id: 'box', style: 'overflow-y: auto' }, [
          h('div', { id: 'bar', 'data-nav-sticky': '', style: `position: ${position}` }, [
            h('button', { id: 'level' }),
          ]),
          h('div', { id: 'row1', 'data-nav-row': '' }, [h('button', { id: 'one' })]),
          h('div', { id: 'row2', 'data-nav-row': '' }, [h('button', { id: 'two' })]),
        ]),
      ],
    )
    await nextTick()
    const el = (id: string) => document.getElementById(id)!
    const at = (id: string, y: number, hh: number) => rects.set(el(id), new DOMRect(0, y, 200, hh))
    at('box', 0, 300)
    at('bar', 0, 100)
    at('level', 60, 30)
    at('row1', 40, 40)
    at('one', 44, 20)
    at('row2', 110, 40)
    at('two', 114, 20)
    const box = el('box')
    Object.defineProperty(box, 'scrollHeight', { value: 900 })
    Object.defineProperty(box, 'clientHeight', { value: 300 })
    // The page is drawn at a zoom of 2: 100 on screen are 50 of the box's own pixels.
    Object.defineProperty(el('bar'), 'offsetHeight', { value: 50 })
    box.scrollTop = 200
    el('two').focus()
    return box
  }

  it('↑ reaches the row under a sticky bar before the bar, and brings it out', async () => {
    const box = await underBar('sticky')
    // Scrolling back moves the row down twice as much on screen, and the bar, pushed out by 20 at
    // the page's end, comes back over it: one scroll is not enough.
    document.getElementById('row1')!.getBoundingClientRect = () =>
      new DOMRect(0, 40 + (200 - box.scrollTop) * 2, 200, 40)
    document.getElementById('bar')!.getBoundingClientRect = () =>
      new DOMRect(0, box.scrollTop > 180 ? -20 : 0, 200, 100)
    dispatchNav('up')
    expect(document.activeElement?.id).toBe('one')
    // Row 1 from the bar's end: 60 on screen, 30 of the box's own pixels.
    expect(box.scrollTop).toBe(170)
  })

  it('↑ from the first row reaches the sticky bar', async () => {
    await underBar('sticky')
    document.getElementById('one')!.focus()
    rects.set(document.getElementById('one')!, new DOMRect(0, 104, 200, 6))
    dispatchNav('up')
    expect(document.activeElement?.id).toBe('level')
  })

  // Ridisegno 25b: «Effetto schermo» in TV, its cards on two lines, taller than the column.
  it('a row taller than the room under the bar: only the focused element is brought out', async () => {
    const box = await underBar('sticky')
    rects.set(document.getElementById('row1')!, new DOMRect(0, 40, 200, 400))
    rects.set(document.getElementById('one')!, new DOMRect(0, 150, 200, 20))
    rects.set(document.getElementById('row2')!, new DOMRect(0, 450, 200, 40))
    rects.set(document.getElementById('two')!, new DOMRect(0, 454, 200, 20))
    dispatchNav('up')
    expect(document.activeElement?.id).toBe('one')
    expect(box.scrollTop).toBe(200)
  })

  it('↑ onto the first element of the box brings the box to its top, the title with it', async () => {
    const box = await underBar('static')
    dispatchNav('up')
    expect(document.activeElement?.id).toBe('level')
    expect(box.scrollTop).toBe(0)
  })

  /** Ridisegno 25f, the quick menu's foot: a column 300 tall that scrolls, a foot 100 tall at its
   * bottom marked data-nav-sticky-foot, row 1 clear of it, row 2 scrolled under it (230 to 270). */
  async function overFoot() {
    part(
      root => useNavScope(root, {}),
      () => [
        h('div', { id: 'box', style: 'overflow-y: auto' }, [
          h('div', { id: 'row1', 'data-nav-row': '' }, [h('button', { id: 'one' })]),
          h('div', { id: 'row2', 'data-nav-row': '' }, [h('button', { id: 'two' })]),
          h('div', { id: 'foot', 'data-nav-sticky-foot': '', style: 'position: sticky' }, [
            h('button', { id: 'close' }),
          ]),
        ]),
      ],
    )
    await nextTick()
    const el = (id: string) => document.getElementById(id)!
    const at = (id: string, y: number, hh: number) => rects.set(el(id), new DOMRect(0, y, 200, hh))
    at('box', 0, 300)
    at('row1', 150, 40)
    at('one', 154, 20)
    at('row2', 230, 40)
    at('two', 234, 20)
    at('foot', 200, 100)
    at('close', 220, 30)
    const box = el('box')
    Object.defineProperty(box, 'scrollHeight', { value: 900 })
    Object.defineProperty(box, 'clientHeight', { value: 300 })
    // Zoom 2: 100 on screen are 50 of the box's own pixels.
    Object.defineProperty(el('foot'), 'offsetHeight', { value: 50 })
    box.scrollTop = 100
    el('one').focus()
    return box
  }

  it('↓ reaches the row under a sticky foot before the foot, and brings it out', async () => {
    const box = await overFoot()
    dispatchNav('down')
    expect(document.activeElement?.id).toBe('two')
    // Row 2's end 70 under the foot's top: 35 of the box's own pixels.
    expect(box.scrollTop).toBe(135)
  })

  it('↓ from the last row into the foot scrolls the rest out, to the end', async () => {
    const box = await overFoot()
    document.getElementById('two')!.focus()
    rects.set(document.getElementById('row2')!, new DOMRect(0, 150, 200, 40))
    rects.set(document.getElementById('two')!, new DOMRect(0, 154, 200, 20))
    dispatchNav('down')
    expect(document.activeElement?.id).toBe('close')
    expect(box.scrollTop).toBe(900)
  })
})

describe('a tall element (Ridisegno 25f)', () => {
  /** A box 300 tall (zoom 2: 150 of its own pixels) that scrolls, `a` focused, `card` under it
   * from `top` (on screen), `height` tall. */
  async function tall(top: number, height: number) {
    part(
      root => useNavScope(root, {}),
      () => [
        h('div', { id: 'box', style: 'overflow-y: auto' }, [
          h('button', { id: 'a' }),
          h('button', { id: 'card' }),
        ]),
      ],
    )
    await nextTick()
    const el = (id: string) => document.getElementById(id)!
    rects.set(el('box'), new DOMRect(0, 60, 200, 300))
    rects.set(el('a'), new DOMRect(0, 70, 200, 20))
    rects.set(el('card'), new DOMRect(0, top, 200, height))
    const box = el('box')
    Object.defineProperty(box, 'scrollHeight', { value: 900 })
    Object.defineProperty(box, 'clientHeight', { value: 150 })
    box.scrollTop = 100
    el('a').focus()
    return box
  }

  it('↓ onto a card that fits the box brings its end in', async () => {
    // Its end 20 past the box's, as `scrollIntoView` leaves it under a scroll padding.
    const box = await tall(120, 260)
    dispatchNav('down')
    expect(document.activeElement?.id).toBe('card')
    // 20 on screen, 10 of the box's own pixels.
    expect(box.scrollTop).toBe(110)
  })

  it('↓ onto one taller than the box leaves it at its top', async () => {
    const box = await tall(100, 320)
    dispatchNav('down')
    expect(document.activeElement?.id).toBe('card')
    expect(box.scrollTop).toBe(100)
  })
})

describe('a held direction (repeat)', () => {
  /**
   * A screen with a bar of sections `tab1`..`tab3` in a row at the top (marked `data-nav-once`
   * with `once`), and `item1`, `item2` in a column under it; `rowOwn` sees the steps of a section
   * holding `row`, a value changed in place by ◀ ▶ (marked along `x`), under the items.
   */
  async function screen(once: string | null = '') {
    const rowOwn = vi.fn((a: NavAction) => (a === 'left' || a === 'right' ? undefined : false))
    const Row = scoped(
      root => useNavSection(root, { own: rowOwn }),
      () => [h('button', { id: 'row', 'data-nav-once': 'x' })],
    )
    const bar = once === null ? {} : { 'data-nav-once': once }
    part(
      root => useNavScope(root, {}),
      () => [
        h('nav', bar, [
          h('button', { id: 'tab1' }),
          h('button', { id: 'tab2' }),
          h('button', { id: 'tab3' }),
        ]),
        h('button', { id: 'item1' }),
        h('button', { id: 'item2' }),
        h(Row),
      ],
    )
    await nextTick()
    const el = (id: string) => {
      const found = document.getElementById(id)
      if (!found) throw new Error(`${id} not rendered`)
      return found
    }
    place(el('tab1'), 0, 0)
    place(el('tab2'), 20, 0)
    place(el('tab3'), 40, 0)
    place(el('item1'), 0, 20)
    place(el('item2'), 0, 40)
    place(el('row'), 0, 60)
    return { el, rowOwn }
  }
  const focused = () => document.activeElement?.id

  it('on the sections bar one press is one tab: the repeats are dropped (owner, TV)', async () => {
    const { el } = await screen()
    el('tab1').focus()
    dispatchNav('right')
    expect(focused()).toBe('tab2')
    // ▶ still held: 400 ms later, then every 120 ms.
    dispatchNav('right', { repeat: true })
    dispatchNav('right', { repeat: true })
    expect(focused()).toBe('tab2')
    // Let go and pressed again: the next tab.
    dispatchNav('right')
    expect(focused()).toBe('tab3')
  })

  it('without the mark the repeats move on, as along a list', async () => {
    const { el } = await screen(null)
    el('tab1').focus()
    dispatchNav('right')
    dispatchNav('right', { repeat: true })
    expect(focused()).toBe('tab3')
    el('item1').focus()
    dispatchNav('down', { repeat: true })
    expect(focused()).toBe('item2')
  })

  it('a held direction reaching the bar stops there', async () => {
    const { el } = await screen()
    el('item2').focus()
    dispatchNav('up')
    expect(focused()).toBe('item1')
    dispatchNav('up', { repeat: true })
    expect(focused()).toBe('tab1')
    // On the bar now: the held direction goes no further.
    dispatchNav('right', { repeat: true })
    dispatchNav('up', { repeat: true })
    expect(focused()).toBe('tab1')
  })

  it('a row marked along x drops the held ◀ ▶ only: its owner is not asked, up still repeats', async () => {
    const { el, rowOwn } = await screen()
    el('row').focus()
    dispatchNav('right')
    expect(rowOwn).toHaveBeenCalledOnce()
    dispatchNav('right', { repeat: true })
    dispatchNav('left', { repeat: true })
    expect(rowOwn).toHaveBeenCalledOnce()
    expect(focused()).toBe('row')
    dispatchNav('up', { repeat: true })
    expect(focused()).toBe('item2')
  })

  it('a repeat of anything but a direction is dropped (a held Enter clicks once)', async () => {
    const { el } = await screen(null)
    const click = vi.fn()
    el('item1').addEventListener('click', click)
    el('item1').focus()
    dispatchNav('confirm')
    dispatchNav('confirm', { repeat: true })
    expect(click).toHaveBeenCalledOnce()
  })
})

describe('a grid that moves by itself (useNavGrid)', () => {
  /**
   * A screen with a grid of `a` and, once `far` is rendered, `far`; `out` outside the grid, below
   * it. The grid's step: down from `a` renders `far` and lands there, up leaves the grid.
   */
  async function screen() {
    const far = ref(false)
    const calls: string[] = []
    const step: GridStep = (from, dir) => {
      calls.push(`${from.id} ${dir}`)
      if (dir !== 'down') return false
      far.value = true
      return nextTick().then(() => document.getElementById('far'))
    }
    const Grid = defineComponent({
      setup() {
        const grid = ref<HTMLElement | null>(null)
        useNavGrid(grid, step)
        return () =>
          h('div', { ref: grid, id: 'grid' }, [
            h('button', { id: 'a' }),
            far.value ? h('button', { id: 'far' }) : null,
          ])
      },
    })
    part(
      root => useNavScope(root, {}),
      () => [h('button', { id: 'out' }), h(Grid)],
    )
    await nextTick()
    const [a, out] = ['a', 'out'].map(id => document.getElementById(id))
    if (!a || !out) throw new Error('not rendered')
    place(out, 0, 0)
    place(a, 0, 100)
    return { a, out, calls }
  }

  it('a tile out of the DOM becomes focusable when a step reaches it, nothing measured', async () => {
    const { a, out, calls } = await screen()
    const outRect = vi.spyOn(out, 'getBoundingClientRect')
    a.focus()
    expect(document.getElementById('far')).toBeNull()
    dispatchNav('down')
    await nextTick()
    await nextTick()
    expect(document.activeElement?.id).toBe('far')
    expect(calls).toEqual(['a down'])
    expect(outRect).not.toHaveBeenCalled()
  })

  it('a step the grid leaves moves spatially out of it', async () => {
    const { a } = await screen()
    a.focus()
    dispatchNav('up')
    expect(document.activeElement?.id).toBe('out')
  })

  it('an element outside the grid is never asked to the grid', async () => {
    const { out, calls } = await screen()
    out.focus()
    dispatchNav('down')
    expect(calls).toEqual([])
    expect(document.activeElement?.id).toBe('a')
  })
})

describe('a key the focused control already handled (#456)', () => {
  /** What the app's window listener reads from `code` on `el`, after the element's own handler. */
  function keyOn(el: HTMLElement, code: string, handled: boolean) {
    if (!el.isConnected) document.body.append(el)
    if (handled) el.addEventListener('keydown', e => e.preventDefault())
    let step: NavAction | null = null
    const read = (e: KeyboardEvent) => (step = keyToNav(e))
    window.addEventListener('keydown', read)
    el.dispatchEvent(
      new KeyboardEvent('keydown', { code, key: code, bubbles: true, cancelable: true }),
    )
    window.removeEventListener('keydown', read)
    return step
  }
  const el = (html: string) => {
    const box = document.createElement('div')
    box.innerHTML = html
    return box.firstElementChild as HTMLElement
  }

  it('is not a step too; a key it left alone is', () => {
    expect(keyOn(el('<button>a</button>'), 'ArrowDown', true)).toBeNull()
    expect(keyOn(el('<button>a</button>'), 'ArrowDown', false)).toBe('down')
  })

  it('Enter stays a step (a Reka radio stops it, A still chooses)', () => {
    expect(keyOn(el('<button role="radio">a</button>'), 'Enter', true)).toBe('confirm')
  })

  it('at the end of a roving group the arrow moves on, though Reka stopped it', () => {
    const group = el(
      '<div data-orientation="horizontal"><button data-reka-collection-item data-orientation="horizontal">a</button></div>',
    )
    document.body.append(group)
    expect(keyOn(group.firstElementChild as HTMLElement, 'ArrowRight', true)).toBe('right')
  })

  it('in an open menu the arrows stay steps, though Reka stopped them', () => {
    const menu = el('<div role="menu"><div role="menuitem" tabindex="-1">a</div></div>')
    document.body.append(menu)
    expect(keyOn(menu.firstElementChild as HTMLElement, 'ArrowDown', true)).toBe('down')
  })
})

describe('the controller’s Start and Home', () => {
  it('Start asks the focused element for its other actions, never as a right click', async () => {
    const heard: string[] = []
    part(
      root => useNavScope(root, {}),
      () => [
        h(
          'div',
          {
            onNavstart: () => heard.push('start'),
            onContextmenu: () => heard.push('contextmenu'),
          },
          [h('button', { id: 'row' })],
        ),
      ],
    )
    await nextTick()
    document.getElementById('row')!.focus()
    dispatchNav('start')
    expect(heard).toEqual(['start'])
  })

  it('Home goes to the newest listener alone, and nowhere with none', () => {
    const heard: string[] = []
    dispatchNav('home')
    const first = onHomeButton(() => heard.push('first'))
    const second = onHomeButton(() => heard.push('second'))
    dispatchNav('home')
    second()
    second()
    dispatchNav('home')
    first()
    dispatchNav('home')
    expect(heard).toEqual(['second', 'first'])
  })
})
