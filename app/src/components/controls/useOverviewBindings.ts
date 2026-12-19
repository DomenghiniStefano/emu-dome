// C01's bindings in force at «Tutti i giochi» for the chosen device: its remap (what a press does in
// the game, and the keyboard tester's keys), its shortcuts and their modifier. Asked again when the
// device's family changes and when the caller says so (`load`); an answer that arrives after a
// newer request (a fast switch of controller) is dropped (rule 7).
import { onMounted, ref, watch, type Ref } from 'vue'
import { emu, type ComboRow, type PadFamily, type Pos, type RemapRow } from '@/emu'
import { useErrorSink } from '@/composables/useToasts'
import { latest } from '@/lib/latest'
import { GLOBAL } from '@/lib/settingsModel'

export function useOverviewBindings(family: Ref<PadFamily>) {
  const failWith = useErrorSink()
  const combos = ref<ComboRow[]>([])
  const modifier = ref<Pos>('l3')
  const remap = ref<RemapRow[]>([])
  const requests = latest()

  async function load() {
    const fresh = requests.next()
    const asked = family.value
    try {
      const own = await emu.controls.bindings(asked, GLOBAL)
      if (!fresh()) return
      remap.value = own.remap
      // The keyboard has no shortcuts of its own: its lines are keyboard.ts's table.
      combos.value = asked === 'keyboard' ? [] : own.combos
      modifier.value = own.modifier
    } catch (e) {
      if (fresh()) failWith(e)
    }
  }
  watch(family, () => void load())
  onMounted(() => void load())

  return { combos, modifier, remap, load }
}
