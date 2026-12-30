import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { i18n } from '@/i18n'
import { track, useNavHarness } from '@/design-system/components/navHarness'
import SavesStep from './SavesStep.vue'

vi.mock('@/emu', () => ({ emu: {} }))

useNavHarness()

const props = {
  titleId: 't',
  touch: false,
  running: null,
  last: null,
  done: false,
  scanning: false,
}
const show = (more: Record<string, unknown>) =>
  track(
    mount(SavesStep, {
      props: { ...props, imported: { desmume: null, any: null }, ...more },
      global: { plugins: [i18n] },
      attachTo: document.body,
    }),
  )

beforeEach(() => {
  i18n.global.locale.value = 'en'
})

describe('SavesStep', () => {
  it('says what each folder gave: imported, found with no game to match, or nothing', () => {
    const w = show({
      imported: { desmume: { n: 0, found: 3 }, any: { n: 2, found: 2 } },
    })
    expect(w.text()).toContain('3 saves found, none matched to a game')
    expect(w.text()).toContain('2 saves imported')
    const empty = show({ imported: { desmume: { n: 0, found: 0 }, any: null } })
    expect(empty.text()).toContain('No saves in the folder')
  })

  it('announces an import once it ends, nothing at the mount', async () => {
    const w = show({})
    expect(w.find('[role="status"]').text()).toBe('')
    await w.setProps({ last: { what: 'desmume', n: 0, found: 3 } })
    expect(w.find('[role="status"]').text()).toBe('DeSmuME: 3 saves found, none matched to a game')
  })

  it('while the games search runs, the picks wait and say why', () => {
    const w = show({ scanning: true })
    const picks = w.findAll('button').filter(b => b.text().includes('Choose a folder…'))
    expect(picks).toHaveLength(2)
    const note = w
      .findAll('p')
      .find(p => p.text().includes(i18n.global.t('firstRun.saves.waitSearch')))
    expect(note).toBeDefined()
    for (const b of picks) {
      expect(b.attributes('aria-disabled')).toBe('true')
      expect(b.attributes('aria-describedby')).toContain(note!.attributes('id'))
    }
  })
})
