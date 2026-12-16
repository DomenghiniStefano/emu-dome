import { afterEach, describe, expect, it, vi } from 'vitest'
import { mount, type VueWrapper } from '@vue/test-utils'
import { i18n } from '@/i18n'
import { dsTexts } from '@/i18n/dsTexts'
import { DS_TEXTS } from '@/design-system/lib/texts'
import { NORMAL } from '@/lib/speeds'
import MainLevel from './MainLevel.vue'
import { modeSpeeds, speedChoices } from './speedChoices'
import { quickTools, type Tool } from './tools'
import { FocusMark, QuickMenuView } from './view'

vi.mock('@/emu', () => ({ emu: {}, AUTO_SLOT: 0, isAutoSlot: (slot: number) => slot === 0 }))

// The focus comes back to the first-level control that opened a page by its `FocusMark.Opener`
// (useQuickMenuNavigation.ts): every control that opens a page carries one, unique on the level.
function main(tv: boolean) {
  const { ff, slow } = modeSpeeds(null, null)
  return mount(MainLevel, {
    props: {
      slots: [
        { slot: 0, savedAt: 1, thumbUrl: null },
        { slot: 1, savedAt: null, thumbUrl: null },
      ],
      chosen: 1,
      chosenEmpty: true,
      autoChosen: false,
      loadBlock: null,
      hints: {},
      choices: speedChoices(ff, slow),
      speed: NORMAL,
      ffOption: null,
      slowOption: null,
      tools: quickTools({
        phone: false,
        tv,
        rewind: true,
        dualScreen: false,
        muted: false,
        fullscreen: false,
        screens: null,
      }),
      tv,
      cheats: true,
    },
    global: { plugins: [i18n], provide: { [DS_TEXTS as symbol]: dsTexts } },
    attachTo: document.body,
  })
}

let mounted: VueWrapper | null = null
afterEach(() => {
  mounted?.unmount()
  mounted = null
})

describe('quick menu first level', () => {
  it.each([false, true])('marks every control that opens a page (TV: %s)', async tv => {
    const wrapper = main(tv)
    mounted = wrapper
    const marks = wrapper.findAll(`[${FocusMark.Opener}]`).map(b => b.attributes(FocusMark.Opener))
    expect(new Set(marks).size).toBe(marks.length)

    // Each control that opens a page (or runs a tool: Riavvia opens G11) is marked with it.
    for (const button of wrapper.findAll('button')) {
      const opens = wrapper.emitted('open')?.length ?? 0
      const runs = wrapper.emitted('tool')?.length ?? 0
      await button.trigger('click')
      const open = wrapper.emitted('open') as [QuickMenuView, Event][] | undefined
      const run = wrapper.emitted('tool') as [Tool, Event][] | undefined
      if ((open?.length ?? 0) > opens)
        expect(button.attributes(FocusMark.Opener)).toBe(open?.at(-1)?.[0])
      if ((run?.length ?? 0) > runs)
        expect(button.attributes(FocusMark.Opener)).toBe(run?.at(-1)?.[0].id)
    }
    for (const page of [
      QuickMenuView.Slots,
      QuickMenuView.Speed,
      QuickMenuView.Screens,
      QuickMenuView.Controls,
      QuickMenuView.Audio,
      QuickMenuView.Cheats,
    ])
      expect(marks).toContain(page)
    expect(marks).toContain('restart')
    expect(marks).toContain('rewind')
  })

  it('offers no Salva on the automatic slot, and says why', async () => {
    const wrapper = main(false)
    mounted = wrapper
    expect(wrapper.text()).toContain(i18n.global.t('qm.saveTail', { slot: 1 }))
    await wrapper.setProps({ chosen: 0, autoChosen: true, chosenEmpty: false })
    expect(wrapper.text()).not.toContain(i18n.global.t('qm.saveTail', { slot: 0 }))
    expect(wrapper.text()).toContain(i18n.global.t('qm.autoNote'))
  })
})
