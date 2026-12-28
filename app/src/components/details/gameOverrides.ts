// The game details' «Impostazioni» tab (#120): the settings a game has a value of its own for,
// each with what the game gets without it (resolved by Rust, `without` / `withoutLevel`). Pure:
// the translations come in as a `Translator`.
import type {
  ConsoleId,
  GameOverride,
  SettingEntry,
  SettingKey,
  SettingsSchema,
  SettingValue,
} from '@/emu'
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
  /** The level the game gets its value from without its own («Game Boy Advance»). */
  level: string
  /** That level and its value: «Per tutti i giochi Game Boy Advance: Leggera». */
  origin: string
  /** The name of the Settings page the setting is on («Schermi e immagine»): the row opens it. */
  page: string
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

/** The level the value without the game's own comes from, by its name («Game Boy Advance»,
 * «Tutti i giochi», «Predefinito»), and the row's line saying it with that value. */
function levelOf(
  level: GameOverride['withoutLevel'],
  consoleName: string,
  value: string,
  { t }: Translator,
): { level: string; origin: string } {
  switch (level) {
    case 'console':
      return {
        level: consoleName,
        origin: t('details.settings.origin.console', { console: consoleName, value }),
      }
    case 'global':
      return {
        level: t('settingsUi.scope.global'),
        origin: t('details.settings.origin.global', { value }),
      }
    case 'default':
    case 'game':
    case 'session':
      return {
        level: t('details.settings.origin.defaultLevel'),
        origin: t('details.settings.origin.default', { value }),
      }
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

/** The pointer setting: its row is in a DS or 3DS game's «Controlli» (UX item 48). */
export const POINTER_KEY: SettingKey = 'pad.pointer'

/** The consoles `pad.pointer` acts on: the DS and the 3DS, whose bottom screen takes touches. */
export const pointerConsole = (c: ConsoleId): boolean => c === 'nds' || c === '3ds'

/** That row, named, with the game's value (`value`, null before the page answered: the schema's
 * default); null where the schema does not show the setting. */
export function pointerRow(
  value: SettingValue | null,
  schema: SettingsSchema | null,
  i18n: Translator,
): { name: string; value: string } | null {
  const e = schema?.entries.find(x => x.key === POINTER_KEY)
  const v = value ?? e?.default ?? null
  if (!schema || !e || !isShown(e, schema) || v === null) return null
  return { name: i18n.t(msg.name(POINTER_KEY)), value: settingValueText(e, v, i18n) }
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
        page: i18n.t(msg.page(e.page)),
        value: settingValueText(e, o.value, i18n),
        ...levelOf(o.withoutLevel, consoleName, withoutValue(e, o, i18n), i18n),
      },
    ]
  })
}
