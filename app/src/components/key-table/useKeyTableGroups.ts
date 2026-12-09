// G12 «Tabella dei tasti»: the groups the table shows now. With the keyboard (or the mouse) in
// use, the game's buttons with their keys and the keyboard's shortcuts; with a controller in use,
// its shortcuts from the bindings in force, read each time the table comes on screen (a change
// to them is made outside the game). The rows are keyTableRows.ts's.
import { computed, ref, watch, type Ref } from 'vue'
import { emu, type ComboRow, type GameInfo, type PadFamily, type PadInfo, type Pos } from '@/emu'
import { useI18n } from '@/i18n/typed'
import { reportError } from '@/lib/errors'
import { inputMode } from '@/lib/inputMode'
import { latest } from '@/lib/latest'
import { keymap } from '@/lib/keymap'
import { keyboardGroups, padGroups, type KeyGroup } from './keyTableRows'

export function useKeyTableGroups(
  game: Readonly<Ref<GameInfo | null>>,
  visible: Readonly<Ref<boolean>>,
  pad: () => PadInfo | null,
) {
  const { t } = useI18n()
  const combos = ref<ComboRow[]>([])
  const modifier = ref<Pos>('l3')
  const family = computed<PadFamily>(() => pad()?.family ?? 'generic')
  const withController = computed(() => inputMode.value === 'controller')

  const loads = latest()
  async function loadBindings() {
    const fresh = loads.next()
    try {
      const b = await emu.controls.bindings(family.value, { level: 'session' })
      if (!fresh()) return
      combos.value = b.combos
      modifier.value = b.modifier
    } catch (e) {
      if (fresh()) reportError(e)
    }
  }
  // Read when the table shows and the controller is the input, and again for another controller.
  watch(
    () => (visible.value && withController.value ? family.value : null),
    f => {
      if (f !== null) void loadBindings()
    },
    { immediate: true },
  )

  const groups = computed<KeyGroup[]>(() => {
    const g = game.value
    if (!g) return []
    return withController.value
      ? padGroups(family.value, modifier.value, combos.value, g.consoleId)
      : keyboardGroups(g.consoleId, keymap.value)
  })
  /** The title bar's words: the table's name for the keyboard, the controller's shortcuts' own. */
  const title = computed(() =>
    withController.value ? t('qm.shortcuts') : t('controls.overview.keyboardKeys'),
  )

  return { groups, title }
}
