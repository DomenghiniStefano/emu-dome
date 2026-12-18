// The quick save's shortcuts for E03's sentence in Saves: the controller's combo as C01 shows it
// (generic pad names, one Kbd per key: «L3» «R»), and the keyboard's key («F1»).
import { ref } from 'vue'
import { emu } from '@/emu'
import { keyName, posName } from '@/lib/controls'
import type { ErrorSink } from '@/i18n/labels'
import { KEYBOARD_SHORTCUTS } from '@/lib/keyboard'
import { GLOBAL } from '@/lib/settingsModel'

export function useSaveShortcut(fail: ErrorSink) {
  /** The combo's keys, the modifier first; empty when the save has no combo. */
  const combo = ref<string[]>([])
  const saveKey = KEYBOARD_SHORTCUTS.find(k => k.action === 'save')
  /** The keyboard's key, null without one. */
  const key = saveKey ? keyName(saveKey.code) : null

  async function load() {
    try {
      const b = await emu.controls.bindings('generic', GLOBAL)
      const row = b.combos.find(c => c.hotkey === 'save')
      const pos = row?.pos ?? row?.default ?? null
      combo.value = pos
        ? [posName('generic', b.modifier, false), posName('generic', pos, false)]
        : []
    } catch (e) {
      fail(e)
    }
  }

  return { combo, key, load }
}
