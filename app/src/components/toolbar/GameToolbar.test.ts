// The game toolbar, mounted: what «Altro» and the panels do to the game. An entry of «Altro»
// that opens a panel or asks first (Velocità, Riavvia il gioco) never lets the game run between
// the menu closing and the panel or question opening (the overlay stays up); a panel's foot hands
// over to the quick menu.
import { describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { Gauge, RefreshCw } from '@lucide/vue'
import { i18n } from '@/i18n'
import { track, useNavHarness, nextMillisecond } from '@/design-system/components/navHarness'
import GameToolbar from './GameToolbar.vue'
import type { Edge } from './toolbarGeometry'
import { ToolId } from './toolbarTools'
import type { ToolView } from './useToolbarTools'

vi.mock('@/emu', () => ({ emu: {} }))

useNavHarness()

/** Not navHarness's `settle`: its macrotask lets the popper measure happy-dom's empty layout and
 * flip the panel's side, which these tests read as asked. The press still needs its millisecond. */
const settle = async () => {
  for (let i = 0; i < 8; i++) await nextTick()
  nextMillisecond()
}

function tool(id: ToolId, name: string, more: Partial<ToolView> = {}): ToolView {
  return {
    id,
    icon: id === ToolId.Speed ? Gauge : RefreshCw,
    name,
    key: null,
    pressed: undefined,
    disabled: false,
    why: null,
    panel: false,
    holds: false,
    run: () => {},
    hold: () => {},
    ...more,
  }
}

/** The bar with «Velocità» and «Riavvia il gioco» in «Altro»; `overlay` keeps every value the
 * bar sent, in order. */
async function toolbar(restart: () => void = () => {}, edge: Edge = 'bottom') {
  const overlay: boolean[] = []
  const quickMenu = vi.fn()
  const wrapper = track(
    mount(GameToolbar, {
      attachTo: document.body,
      global: { plugins: [i18n] },
      props: {
        bar: [],
        more: [
          tool(ToolId.Speed, 'Velocità', { panel: true }),
          tool(ToolId.Restart, 'Riavvia il gioco', { run: restart }),
        ],
        edge,
        mode: 'always',
        locked: true,
        pins: [],
        onOverlay: (o: boolean) => overlay.push(o),
        onQuickMenu: quickMenu,
      },
      slots: { panel: '<p data-test="panel">speeds</p>' },
    }),
  )
  await settle()
  return { overlay, quickMenu, wrapper }
}

async function choose(name: string) {
  document.querySelector<HTMLElement>('[data-tool="more"]')!.click()
  await settle()
  const item = [...document.querySelectorAll<HTMLElement>('[data-slot="ed-menu__item"]')].find(i =>
    i.textContent?.includes(name),
  )!
  item.click()
  await settle()
}

describe('GameToolbar', () => {
  it('«Altro» > Velocità: the overlay never drops between the menu closing and the panel', async () => {
    const { overlay } = await toolbar()
    await choose('Velocità')
    await vi.waitFor(() => expect(document.querySelector('[data-test="panel"]')).not.toBeNull())
    expect(overlay).toEqual([true])
  })

  it('«Altro» > Riavvia il gioco: it asks while the overlay is still up', async () => {
    let seen: boolean[] | null = null
    const { overlay } = await toolbar(() => (seen = [...overlay]))
    await choose('Riavvia il gioco')
    expect(seen).toEqual([true])
  })

  it('the panel foot closes the panel and hands over to the quick menu', async () => {
    const { overlay, quickMenu } = await toolbar()
    await choose('Velocità')
    const foot = [...document.querySelectorAll<HTMLElement>('button')].find(
      b => b.textContent?.trim() === i18n.global.t('qm.setSpeeds'),
    )!
    foot.click()
    await settle()
    expect(quickMenu).toHaveBeenCalledOnce()
    expect(document.querySelector('[data-test="panel"]')).toBeNull()
    expect(overlay).toEqual([true, false])
  })

  // The side Reka placed each one on (`data-side` on the open content): beside a bar on a side edge,
  // toward the window's centre; under the «…» on the top and the bottom edge, as before.
  it.each([
    ['left', 'right'],
    ['right', 'left'],
    ['top', 'bottom'],
    ['bottom', 'bottom'],
  ] as const)('on the %s edge «Altro» and its panel open on the %s', async (edge, side) => {
    await toolbar(undefined, edge)
    document.querySelector<HTMLElement>('[data-tool="more"]')!.click()
    await settle()
    expect(document.querySelector('[data-slot="ed-menu"]')?.getAttribute('data-side')).toBe(side)
    document.querySelector<HTMLElement>('[data-slot="ed-menu__item"]')!.click()
    await settle()
    await vi.waitFor(() => expect(document.querySelector('[data-test="panel"]')).not.toBeNull())
    const content = document.querySelector('[data-test="panel"]')!.closest('[data-side]')
    expect(content?.getAttribute('data-side')).toBe(side)
  })
})
