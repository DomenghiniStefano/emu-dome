// The game details' «Impostazioni» tab (#120): the settings a game has a value of its own for,
// each with what the game gets without it (resolved by Rust, `without` / `withoutLevel`). Pure:
// the translations come in as a `Translator`.
import type { GameOverride, SettingEntry, SettingKey, SettingsSchema, SettingValue } from '@/emu'
import { isShown, msg } from '@/lib/settingsModel'
import { backendKey } from '@/i18n/typed'
import type { Translator } from '@/i18n/message'
import { settingDateTimeLabel } from '@/i18n/labels'

/** One setting of the game, named and with its values in words. */
export interface OverrideRow {
  key: SettingKey
  name: string
  /** The game's own value. */
  value: string
  /** «Senza: {value} ({source})»: what the game gets without it, and from where. */
  without: string
}

/** A value as the settings pages name it. */
export function settingValueText(e: SettingEntry, v: SettingValue, { t, te }: Translator): string {
  const option = (id: string) => (te(msg.option(e.key, id)) ? t(msg.option(e.key, id)) : id)
  switch (e.kind.type) {
    case 'toggle':
      return t(v === true ? 'details.settings.on' : 'details.settings.off')
    case 'choice':
      return typeof v === 'string' ? option(v) : String(v)
    case 'multi':
      return Array.isArray(v) ? v.map(option).join(', ') : String(v)
    case 'slider':
      return t(backendKey(`settingsUi.unit.${e.kind.unit}`), { v: Number(v) })
    case 'dateTime':
      return typeof v === 'string' ? settingDateTimeLabel(v) : String(v)
    case 'bindings':
    case 'screenLayout':
    case 'touchScreens':
    case 'touchLayout': {
      const k = backendKey(`settings.${e.key}.value.custom`)
      return te(k) ? t(k) : ''
    }
    case 'folders':
      return Array.isArray(v) ? v.join(', ') : String(v)
    case 'file':
    case 'colour':
    case 'text':
    case 'keyTable':
    case 'action':
    case 'apply':
      return Array.isArray(v) ? v.join(', ') : String(v)
  }
}

/** Where the value without the game's own comes from, in words. */
function sourceText(level: GameOverride['withoutLevel'], consoleName: string, { t }: Translator) {
  switch (level) {
    case 'console':
      return t('details.settings.source.console', { console: consoleName })
    case 'global':
      return t('details.settings.source.global')
    case 'default':
    case 'game':
    case 'session':
      return t('details.settings.source.default')
  }
}

/**
 * The value the game gets without its own: a list or a layout (bindings, screens) is named
 * «Predefiniti» at the default, where its kind has that word, else as the game's own is.
 */
function withoutValue(e: SettingEntry, o: GameOverride, i18n: Translator): string {
  const standard = backendKey(`settings.${e.key}.value.default`)
  if (o.withoutLevel === 'default' && i18n.te(standard)) return i18n.t(standard)
  return settingValueText(e, o.without, i18n)
}

/** The overrides the schema knows and shows now, in their order. */
export function overrideRows(
  overrides: GameOverride[],
  schema: SettingsSchema | null,
  i18n: Translator,
  consoleName: string,
): OverrideRow[] {
  if (!schema) return []
  const byKey = new Map(schema.entries.map(e => [e.key, e]))
  return overrides.flatMap(o => {
    const e = byKey.get(o.key)
    if (!e || !isShown(e, schema)) return []
    return [
      {
        key: o.key,
        name: i18n.t(msg.name(o.key)),
        value: settingValueText(e, o.value, i18n),
        without: i18n.t('details.settings.without', {
          value: withoutValue(e, o, i18n),
          source: sourceText(o.withoutLevel, consoleName, i18n),
        }),
      },
    ]
  })
}
