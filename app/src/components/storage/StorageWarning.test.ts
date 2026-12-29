// E13 in its single form (Ridisegno 2 · 14, a12-000): title, «… liberi su questo telefono.» (on
// the desktop «questo computer»), «Libera spazio», and × which closes it for this run: another
// mount (the shell shown again) keeps it closed.
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, ref } from 'vue'
import { i18n } from '@/i18n'
import { useNavHarness } from '@/design-system/components/navHarness'
import StorageWarning from './StorageWarning.vue'
import { coverStorageWarning, storageWarningClosed } from './useStorageStatus'

const touch = ref(true)
vi.mock('@/composables/useDeviceLayout', () => ({
  useDeviceLayout: () => ({ touchDensity: touch }),
}))
vi.mock('@/emu', () => ({
  emu: {
    storage: {
      status: () => Promise.resolve({ free: 380 * 1024 * 1024, total: 2 ** 37, low: true }),
    },
    library: { onChanged: () => Promise.resolve(() => {}) },
  },
}))

useNavHarness()

afterEach(() => {
  storageWarningClosed.value = false
  touch.value = true
})

async function warning() {
  const w = mount(StorageWarning, {
    global: { plugins: [i18n] },
    attachTo: document.body,
  })
  await flushPromises()
  return w
}

describe('StorageWarning', () => {
  it('says what is wrong, the room left on this phone, and how to free it', async () => {
    const w = await warning()
    expect(w.find('[data-slot="ed-banner__title"]').text()).toBe('Storage almost full')
    expect(w.find('[data-slot="ed-banner__text"]').text()).toMatch(/ free on this phone\.$/)
    expect(w.text()).toContain('Free up space')
    w.unmount()
  })

  it('on the computer it names the computer', async () => {
    touch.value = false
    const w = await warning()
    expect(w.find('[data-slot="ed-banner__text"]').text()).toMatch(/ free on this computer\.$/)
    w.unmount()
  })

  it('is off while «Spazio» shows, and back once it leaves (a12-001)', async () => {
    const leave = coverStorageWarning()
    const w = await warning()
    expect(w.find('[data-slot="ed-banner"]').exists()).toBe(false)
    leave()
    await flushPromises()
    expect(w.find('[data-slot="ed-banner"]').exists()).toBe(true)
    w.unmount()
  })

  it('× closes it, and it stays closed when it mounts again in this run', async () => {
    const w = await warning()
    await w.find('[data-slot="ed-banner__close"]').trigger('click')
    expect(w.find('[data-slot="ed-banner"]').exists()).toBe(false)
    w.unmount()
    const again = await warning()
    expect(again.find('[data-slot="ed-banner"]').exists()).toBe(false)
    again.unmount()
  })

  it('× with the focus on it: the page’s next control takes the focus', async () => {
    const w = mount(
      defineComponent(
        () => () => h('main', [h(StorageWarning), h('button', { id: 'next' }, 'Next')]),
      ),
      { global: { plugins: [i18n] }, attachTo: document.body },
    )
    await flushPromises()
    const x = w.find<HTMLElement>('[data-slot="ed-banner__close"]')
    x.element.focus()
    await x.trigger('click')
    await flushPromises()
    expect(document.activeElement?.id).toBe('next')
    w.unmount()
  })
})
