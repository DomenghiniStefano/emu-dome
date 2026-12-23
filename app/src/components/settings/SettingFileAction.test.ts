import { config } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { h } from 'vue'
import { File as FileIcon } from '@lucide/vue'
import { i18n } from '@/i18n'
import { dispatchNav } from '@/nav'
import { place, scope, useNavHarness } from '@/design-system/components/navHarness'
import SettingFileAction from './SettingFileAction.vue'

vi.mock('@/emu', () => ({ emu: { settings: { onChanged: () => Promise.resolve(() => {}) } } }))

useNavHarness()

beforeEach(() => {
  i18n.global.locale.value = 'en'
  config.global.plugins = [i18n]
})

const base = { icon: FileIcon, fileState: '', notYet: false, disabled: false }
/** A button above, then the action: the controller's step down goes from one to the other. */
async function show(
  props: Partial<typeof base> & { text?: string; loading?: boolean; inButton?: string } = {},
) {
  const choose = vi.fn()
  const el = await scope(() => [
    h('button', { id: 'above' }),
    h(SettingFileAction, { ...base, text: 'Choose a file…', ...props, onChoose: choose }),
  ])
  const above = el.querySelector<HTMLElement>('#above')!
  const button = el.querySelector<HTMLElement>('[data-slot="ed-btn"]')
  place(above, 0, 0)
  if (button) place(button, 0, 40)
  return { el, above, button, choose }
}

describe('SettingFileAction', () => {
  it('the controller reaches it and A asks for the file', async () => {
    const { above, button, choose } = await show()
    above.focus()
    dispatchNav('down')
    expect(document.activeElement).toBe(button)
    dispatchNav('confirm')
    expect(choose).toHaveBeenCalledOnce()
  })

  it('while the picker is open a press does nothing and the focus stays', async () => {
    const { button, choose } = await show({ loading: true })
    button!.focus()
    button!.click()
    expect(choose).not.toHaveBeenCalled()
    expect(button!.getAttribute('aria-busy')).toBe('true')
    expect(document.activeElement).toBe(button)
  })

  it('locked, or with no backend yet (with the reason), a press does nothing', async () => {
    const locked = await show({ disabled: true })
    locked.button!.click()
    expect(locked.choose).not.toHaveBeenCalled()
    expect(locked.button!.title).toBe('')
    const later = await show({ notYet: true })
    later.button!.click()
    expect(later.choose).not.toHaveBeenCalled()
    expect(later.button!.title).toBe(i18n.global.t('settingsUi.notYet'))
  })

  it('says the file chosen before the button; with no words there is no button', async () => {
    const { el, button } = await show({ fileState: 'crt.slangp' })
    expect(el.textContent).toContain('crt.slangp')
    expect(button!.textContent).not.toContain('crt.slangp')
    expect((await show({ fileState: 'crt.slangp', text: '' })).button).toBeNull()
  })

  // Ridisegno 25b: the effect file and the background image keep their button beside the name.
  it('in the button: the chosen name in place of the words, whole on hover, no line before', async () => {
    const chosen = await show({ fileState: 'crt.slangp', inButton: 'crt.slangp' })
    expect(chosen.el.textContent!.match(/crt\.slangp/g)).toHaveLength(1)
    expect(chosen.button!.querySelector('.truncate')!.textContent).toBe('crt.slangp')
    expect(chosen.button!.title).toBe('crt.slangp')
    const none = await show({ fileState: 'No file chosen', inButton: '' })
    expect(none.el.textContent).not.toContain('No file chosen')
    expect(none.button!.textContent).toContain('Choose a file…')
  })
})
