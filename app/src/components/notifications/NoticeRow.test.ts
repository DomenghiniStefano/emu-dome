// A row's action (render r2-05 item 4): it sits in the text column, before the row's check and ×, and
// its whole words stay its name even when a narrow phone ends them in «…».
import { describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { mount } from '@vue/test-utils'
import { Bell, Settings } from '@lucide/vue'
import { useNavHarness } from '@/design-system/components/navHarness'
import NoticeRow from './NoticeRow.vue'

vi.mock('@/composables/useDeviceLayout', () => ({
  useDeviceLayout: () => ({ touchDensity: ref(true) }),
}))

useNavHarness()

describe('NoticeRow', () => {
  it('a long action: in the text column, never in the check × trail, named by its whole words', () => {
    const w = mount(NoticeRow, {
      props: {
        icon: Bell,
        title: 'Audio non disponibile',
        text: 'Nessuna uscita audio',
        when: '11:20',
        unread: true,
        action: { label: 'Apri le impostazioni audio', icon: Settings },
        busy: false,
      },
      attachTo: document.body,
    })
    const act = w
      .findAll('button')
      .find(b => b.attributes('aria-label') === 'Apri le impostazioni audio')
    expect(act).toBeDefined()
    expect(act!.element.closest('[data-slot="ed-notice__body"]')).not.toBeNull()
    expect(act!.element.closest('[data-slot="ed-notice__trail"]')).toBeNull()
    w.unmount()
  })
})
