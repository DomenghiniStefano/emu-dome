// The confirmation of a settings preset (`presets.preset`): what applying it changes, in words.
// Pure: Rust decides the changes (`settings_preset_plan`, only the values that really change);
// the setting names and the option labels are the catalogue's texts, the same the settings pages
// and the game details show (`settingValueText`).
import type { Preset, PresetChange, SettingKey, SettingsSchema } from '@/emu'
import { settingValueText } from '@/components/details/gameOverrides'
import { msg } from '@/lib/settingsModel'
import type { Translator } from '@/i18n/message'

/** One change as a line of the list. */
export interface ChangeRow {
  key: SettingKey
  /** «<setting name>: <old value> → <new value>». */
  text: string
}

/** The preset's name, from its option text on the `presets.preset` row. */
export function presetName(preset: Preset, { t }: Translator): string {
  return t(msg.option('presets.preset', preset))
}

/** The lines of the list, in the order Rust gives them; a key the schema lacks is left out. */
export function changeRows(
  changes: PresetChange[],
  schema: SettingsSchema,
  i18n: Translator,
): ChangeRow[] {
  const byKey = new Map(schema.entries.map(e => [e.key, e]))
  return changes.flatMap(c => {
    const entry = byKey.get(c.key)
    if (!entry) return []
    return [
      {
        key: c.key,
        text: i18n.t('presets.change', {
          name: i18n.t(msg.name(c.key)),
          from: settingValueText(entry, c.from, i18n),
          to: settingValueText(entry, c.to, i18n),
        }),
      },
    ]
  })
}
