// The state of one setting row (SettingRow), as pure functions: what the row shows at the level
// being edited, and the small decisions of its controls. No i18n here: useSettingRow turns these
// into text.
import type {
  ConsoleId,
  SettingDevice,
  SettingEntry,
  SettingLevel,
  SettingRow,
  SettingsSchema,
  SettingValue,
} from '@/emu'
import { backendKey, type MessageKey } from '@/i18n/typed'
import { lockReason, notYetWired, platformIncludes } from '@/lib/settingsModel'
import { BUILTIN_BACKGROUNDS, SURROUND_CARDS } from '@/lib/surround'

export interface RowState {
  /** i18n key of why the row cannot be changed at this level, or null. */
  reason: MessageKey | null
  /** The control has no backend yet («Arriva con un prossimo aggiornamento»). */
  notYet: boolean
  /** Shown faded, its controls disabled: locked here, or not wired yet. */
  disabled: boolean
  /** Changed at this level (not merely different from the default): dot, «Modificato», reset. */
  changedHere: boolean
  /** The level the value comes from when it is inherited and the page has a scope bar. */
  inheritedFrom: SettingLevel | null
  /** The level a reset falls back to, when it is not the default: «Usa il valore di …». */
  fallback: SettingLevel | null
}

export function rowState(
  entry: SettingEntry,
  row: SettingRow | undefined,
  schema: SettingsSchema,
  level: SettingLevel,
  scoped: boolean,
  console: ConsoleId | null = null,
): RowState {
  const reason = lockReason(entry, schema, level, console)
  const notYet = notYetWired(entry)
  const source = row?.source
  return {
    reason,
    notYet,
    disabled: reason !== null || notYet,
    changedHere: reason === null && source === level,
    inheritedFrom: scoped && source && source !== 'default' && source !== level ? source : null,
    fallback: level !== 'global' && entry.levels.includes('global') ? 'global' : null,
  }
}

/** The device a per-device row is kept on («Solo su questo telefono»): this one, unless the row
 * exists on another kind of device only (`library.watch` on a phone, #131), where the badge
 * would contradict the row's own «Solo su questo computer». Null for every other row. */
export function onlyHere(entry: SettingEntry, schema: SettingsSchema): SettingDevice | null {
  return entry.perDevice && platformIncludes(entry.platform, schema.device) ? schema.device : null
}

/** The short tag a row locked by its levels carries when the page says the reason once
 * (`lockNote`): one tag per `levelsReason`, so that function stays the one source of reasons. */
const LEVEL_TAGS: Partial<Record<MessageKey, MessageKey>> = {
  'settingsUi.lockedGlobal': 'settingsUi.lockTag.global',
  'settingsUi.lockedScoped': 'settingsUi.lockTag.scoped',
  'settingsUi.lockedForConsole': 'settingsUi.lockTag.forConsole',
  'settingsUi.lockedForGame': 'settingsUi.lockTag.forGame',
}

/** The tag of a reason that comes from the levels a row accepts; null for any other reason. */
export function levelTag(reason: MessageKey | null): MessageKey | null {
  return (reason && LEVEL_TAGS[reason]) || null
}

/** What the row's description says around its own words: why it is locked (i18n key; null when
 * there is no reason, or the page already says it once with `lockNote` and the row wears a
 * `levelTag`), and «Arriva…» when the control is not wired and nothing locks it. */
export function descNotes(
  state: Pick<RowState, 'reason' | 'notYet'>,
  lockNote: boolean,
): { reason: MessageKey | null; notYet: boolean } {
  const { reason, notYet } = state
  return {
    reason: reason && !(lockNote && levelTag(reason)) ? reason : null,
    notYet: notYet && !reason,
  }
}

/** The options of a choice this device offers (a choice may have some for another device only);
 * none for a row that is not a choice. */
export function offeredOptions(entry: SettingEntry): string[] {
  const kind = entry.kind
  if (kind.type !== 'choice' && kind.type !== 'multi' && kind.type !== 'apply') return []
  return kind.options.filter(id => !entry.hiddenOptions.includes(id))
}

/** A choice whose options continue at run time after the schema's (`audio.out`'s devices). */
export function hasRuntimeOptions(entry: SettingEntry): boolean {
  return entry.kind.type === 'choice' && entry.kind.moreAtRuntime
}

/** The options found at run time to show after the fixed ones: each once, none blank, none that
 * repeats a fixed one. */
export function runtimeOptions(fixed: string[], found: string[]): string[] {
  const seen = new Set(fixed)
  return found.filter(id => {
    if (id.trim() === '' || seen.has(id)) return false
    seen.add(id)
    return true
  })
}

/** The value a row shows: the stored one, else the schema's default. */
export function rowValue(entry: SettingEntry, row: SettingRow | undefined): SettingValue | null {
  return row?.value ?? entry.default
}

/** The name of a chosen file (its path's last part), or '' when the value is not a path. */
export function chosenFileName(value: SettingValue | null): string {
  return typeof value === 'string' ? (value.split(/[\\/]/).pop() ?? '') : ''
}

/** The chosen ids of a multiple choice, in order (anything else counts as none chosen). */
export function chosenList(value: SettingValue | null): string[] {
  return Array.isArray(value) ? value : []
}

/**
 * A chip of a multiple choice turned on or off. Turning one on puts it where it is among the
 * options, so the list keeps the options' order.
 */
export function toggleChosen(chosen: string[], options: string[], id: string): string[] {
  return chosen.includes(id)
    ? chosen.filter(x => x !== id)
    : options.filter(x => x === id || chosen.includes(x))
}

// The previews of choice cards: the background ones come from surround.ts, the others take a
// colour from this round of hues (the board's), by position.
const CARD_PREVIEWS: Record<string, string> = {
  ...Object.fromEntries(
    Object.entries(SURROUND_CARDS).map(([id, bg]) => [`video.surround.${id}`, bg]),
  ),
  ...Object.fromEntries(
    Object.entries(BUILTIN_BACKGROUNDS).map(([id, bg]) => [`video.surroundSet.${id}`, bg]),
  ),
}
const PREVIEW_HUES = ['#2f5d8a', '#4f6b2e', '#3d6b3a', '#8a3b2f', '#5b3f8c', '#245f7a']

/**
 * The preview of option `id`, the `index`-th card of setting `key`. «Immagine tua» shows the
 * chosen image's thumbnail (`image`, a URL) over its stripes: where the image does not load (it
 * is not on this device) the stripes show through, as they did before a choice.
 */
export function cardPreview(key: string, id: string, index: number, image?: string | null): string {
  if (image && key === 'video.surround' && id === 'image')
    return `center / cover no-repeat url("${image}"), ${SURROUND_CARDS.image}`
  return CARD_PREVIEWS[`${key}.${id}`] ?? PREVIEW_HUES[index % PREVIEW_HUES.length] ?? ''
}

/** i18n key of a swatch's name (`settings.general.accent.swatch.7152f7`). */
export function swatchKey(key: string, hex: string): MessageKey {
  return backendKey(`settings.${key}.swatch.${hex.replace('#', '')}`)
}

/** Option `id` of a choice is offered but the games of `console` cannot use it (the right stick as
 * the stylus on the 3DS, where it is the C-stick): shown disabled, with its reason. False without a
 * console («Tutti i giochi»: the option is fine for the consoles that have it). */
export function optionUnavailable(
  entry: SettingEntry,
  id: string,
  console: ConsoleId | null,
): boolean {
  if (!console) return false
  return (entry.unavailableOptions ?? []).some(u => u.option === id && u.consoles.includes(console))
}
