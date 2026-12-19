import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { NO_INSET } from './inset'
import GameSurround from './GameSurround.vue'

let surround = 'black'
vi.mock('@/emu', () => ({
  backgroundUrl: (p: string) => p,
  emu: {
    settings: {
      page: () => Promise.resolve([{ key: 'video.surround', value: surround }]),
      onChanged: () => Promise.resolve(() => {}),
    },
    screens: {
      placements: () => Promise.resolve({ frameWidth: 0, frameHeight: 0, placements: [] }),
      onChanged: () => Promise.resolve(() => {}),
    },
  },
}))

let wrapper: VueWrapper | null = null
afterEach(() => {
  wrapper?.unmount()
  wrapper = null
})

async function draw(mode: 'webview' | 'native', value: string) {
  surround = value
  wrapper = mount(GameSurround, {
    props: { mode, gameSize: { w: 240, h: 160 }, inset: NO_INSET, game: null },
  })
  await flushPromises()
  return wrapper
}

describe('the side background', () => {
  it('«Nero» in webview mode is a black layer of its own (the stage is see-through)', async () => {
    const w = await draw('webview', 'black')
    const layer = w.find('div.bg-letterbox')
    expect(layer.exists()).toBe(true)
    expect(layer.findAll('div')).toHaveLength(0)
  })

  it('«Nero» under the native video draws nothing: the video is black', async () => {
    const w = await draw('native', 'black')
    expect(w.find('div').exists()).toBe(false)
  })

  it('a built-in background in webview mode paints under the dimming', async () => {
    const w = await draw('webview', 'builtin')
    expect(w.findAll('div.bg-letterbox > div')).toHaveLength(2)
  })
})
