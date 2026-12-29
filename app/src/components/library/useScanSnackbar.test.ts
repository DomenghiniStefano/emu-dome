import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick } from 'vue'
import { i18n } from '@/i18n'
import { library } from '@/lib/library'
import { useScanSnackbar } from './useScanSnackbar'

vi.mock('@/emu', () => ({ emu: {} }))

function setup() {
  i18n.global.locale.value = 'en'
  const notify = vi.fn()
  const w = mount(
    defineComponent(() => {
      useScanSnackbar(notify)
      return () => h('div')
    }),
    { global: { plugins: [i18n] } },
  )
  return { notify, w }
}

afterEach(() => (library.lastScan = null))

describe('useScanSnackbar', () => {
  it('says how many games a search added once it ends', async () => {
    const { notify } = setup()
    library.lastScan = { run: 1, added: 2 }
    await nextTick()
    expect(notify).toHaveBeenCalledExactlyOnceWith('2 games added')
  })

  it('says nothing for a search that added nothing, or that ended before it was shown', async () => {
    library.lastScan = { run: 1, added: 3 }
    const { notify } = setup()
    await nextTick()
    library.lastScan = { run: 2, added: 0 }
    await nextTick()
    expect(notify).not.toHaveBeenCalled()
  })
})
