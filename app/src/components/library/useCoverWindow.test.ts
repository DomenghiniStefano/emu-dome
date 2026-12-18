import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, ref } from 'vue'
import type { LibraryGame } from '@/emu'
import { uiZoom } from '@/lib/appearance'
import { useCoverWindow } from './useCoverWindow'

vi.mock('@/emu', () => ({}))

const ROW = 100
const VIEW = 500
const games = Array.from({ length: 200 }, (_, i) => ({ id: `g${i}` }) as LibraryGame)

// happy-dom has no layout: the grid is one column of 100 px rows in a 500 px scroller, and
// `getBoundingClientRect` answers in the interface zoom's pixels, as the browser does.
function mountGrid() {
  const scroller = document.createElement('div')
  const grid = document.createElement('div')
  scroller.append(grid)
  document.body.append(scroller)
  let scrollTop = 0
  Object.defineProperty(scroller, 'scrollTop', {
    get: () => scrollTop,
    set: (v: number) => (scrollTop = v),
  })
  Object.defineProperty(scroller, 'clientHeight', { value: VIEW })
  scroller.getBoundingClientRect = () => ({ top: 0, width: 800 }) as DOMRect
  grid.getBoundingClientRect = () => ({ top: -scrollTop * uiZoom.value, width: 800 }) as DOMRect
  vi.spyOn(window, 'getComputedStyle').mockImplementation(
    el =>
      ({
        overflowY: el === scroller ? 'auto' : 'visible',
        gridTemplateColumns: '800px',
        rowGap: '0px',
      }) as CSSStyleDeclaration,
  )
  let api!: ReturnType<typeof useCoverWindow>
  const Probe = defineComponent({
    setup() {
      const el = ref<HTMLElement | null>(grid)
      api = useCoverWindow(
        el,
        () => games,
        null,
        () => ROW,
      )
      return () => h('i')
    },
  })
  mount(Probe)
  return { api, scroller }
}

describe('useCoverWindow at the interface zoom', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        disconnect() {}
      },
    )
    uiZoom.value = 1.25
  })
  afterEach(() => {
    uiZoom.value = 1
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    document.body.replaceChildren()
  })

  it('scrolls a far row into view in CSS px, however many rows were passed', async () => {
    const { api, scroller } = mountGrid()
    for (const row of [30, 50, 80]) {
      await api.reveal({ index: row, part: 'cover' })
      const top = row * ROW
      expect(scroller.scrollTop).toBeLessThanOrEqual(top)
      expect(scroller.scrollTop + VIEW).toBeGreaterThanOrEqual(top + ROW)
    }
  })
})
