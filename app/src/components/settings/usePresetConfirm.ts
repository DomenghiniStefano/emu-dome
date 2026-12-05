// The confirmation of a settings preset (PresetConfirmDialog): the changes it would make, asked
// of Rust when the dialog opens, and the apply. A plan that answers after the dialog was closed,
// or for another preset, is dropped (engineering rule 7); a failure goes to the error sink.
import { onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from '@/i18n/typed'
import { emu, type Preset } from '@/emu'
import { useErrorSink, useToasts } from '@/composables/useToasts'
import { loadSchema } from '@/lib/settingsModel'
import { changeRows, presetName, type ChangeRow } from './presetChanges'

export interface PresetConfirmEvents {
  /** The preset was applied (its toast shown). */
  applied: () => void
  /** The plan could not be read: nothing to confirm. */
  failed: () => void
}

export function usePresetConfirm(preset: () => Preset, on: PresetConfirmEvents) {
  const { t, te } = useI18n()
  const failWith = useErrorSink()
  const toasts = useToasts()
  /** The lines of the list; `null` while Rust is asked. */
  const rows = ref<ChangeRow[] | null>(null)
  /** The apply is running (its button turns); a press meanwhile is ignored. */
  const busy = ref(false)
  let alive = true
  onBeforeUnmount(() => (alive = false))

  async function load(asked: Preset): Promise<void> {
    rows.value = null
    try {
      const [schema, changes] = await Promise.all([loadSchema(), emu.settings.presetPlan(asked)])
      if (alive && preset() === asked) rows.value = changeRows(changes, schema, { t, te })
    } catch (e) {
      failWith(e)
      if (alive && preset() === asked) on.failed()
    }
  }
  watch(preset, load, { immediate: true })

  async function apply(): Promise<void> {
    if (busy.value || rows.value === null || rows.value.length === 0) return
    const asked = preset()
    busy.value = true
    try {
      await emu.settings.presetApply(asked)
      toasts.notify(t('presets.applied', { name: presetName(asked, { t, te }) }))
      if (alive) on.applied()
    } catch (e) {
      failWith(e)
    } finally {
      busy.value = false
    }
  }

  return { rows, busy, apply }
}
