// First run S04: the A/B layout (`pad.ab`) and the press test of the first controller connected,
// in the shape the TesterCard draws: the keys held now and the last press. While its card has the
// focus every button is the test's, Home ends it (controls/useTestRun.ts).
import { computed, ref, type Ref } from 'vue'
import { emu, type PadInfo, type PadState, type Pos, type RemapRow } from '@/emu'
import { report } from '@/lib/errors'
import { abLayout, buttonName, posName, type AbLayout } from '@/lib/controls'
import { buttonsUsing, newlyHeld } from '@/components/controls/tester'
import { useTestRun } from '@/components/controls/useTestRun'
import { uiMode } from '@/composables/useUiMode'
import { actionPos } from '@/lib/padGlyphs'
import { useGlobalSettings } from '@/components/controls/useGlobalSettings'
import type { TesterPress } from '@/design-system/components/tester-card'
import type { ErrorSink } from '@/i18n/labels'
import { GLOBAL, readSetting } from '@/lib/settingsModel'

export function usePadTester(
  pads: Ref<PadInfo[]>,
  /** Whether the test is on screen: presses count only then. */
  active: () => boolean,
  onError: ErrorSink,
) {
  const settings = useGlobalSettings(onError)
  const pad = computed(() => pads.value[0] ?? null)
  const ab = ref<AbLayout>('nintendo')
  const remap = ref<RemapRow[]>([])
  /** The positions held now. */
  const held = ref<Pos[]>([])
  /** The last press: its name on the controller and what the game gets (none: not used). */
  const last = ref<TesterPress | undefined>()
  const run = useTestRun({
    pad: () => pad.value !== null,
    back: () => actionPos('back', uiMode.confirm),
  })

  async function load() {
    try {
      ab.value = abLayout((await readSetting('pad.ab'))?.value)
      if (pad.value) remap.value = (await emu.controls.bindings(pad.value.family, GLOBAL)).remap
    } catch (e) {
      onError(e)
    }
  }

  async function setAb(id: AbLayout) {
    ab.value = id
    await settings.set('pad.ab', id)
  }

  /** The buttons held now (while the test listens): a new press shows what it does. */
  function onPadState(states: PadState[]) {
    const p = pad.value
    if (!p || !active()) return
    const now = states.find(s => s.id === p.id)?.held ?? []
    for (const pos of newlyHeld(new Set(held.value), now)) {
      const button = buttonsUsing(remap.value, pos)[0]
      last.value = {
        button: posName(p.family, pos, false),
        action: button ? buttonName(button) : undefined,
      }
    }
    held.value = [...now]
    run.onHeld(now)
  }

  /** The test starts or stops with the step (Rust sends the pad states only while it listens). */
  function listen(on: boolean) {
    run.stop()
    last.value = undefined
    held.value = []
    report(emu.controls.watch(on))
    if (on) void load()
  }

  return {
    pad,
    ab,
    held,
    last,
    testing: run.testing,
    startTest: run.start,
    stopTest: run.stop,
    load,
    setAb,
    onPadState,
    listen,
  }
}
