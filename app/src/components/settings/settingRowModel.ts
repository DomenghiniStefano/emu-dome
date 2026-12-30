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
import { BUILTIN_BACKGROUNDS } from '@/lib/surround'
import { nativeAvailable, pathOption, videoMode } from '@/lib/videoMode'

export interface RowState {
  /** i18n key of why the row cannot be changed at this level, or null. */
  reason: MessageKey | null
  /** The control has no backend yet («Prossimamente»). */
  notYet: boolean
  /** Shown faded, its controls disabled: locked here, or not wired yet. */
  disabled: boolean
  /** Changed at this level (not merely different from the default): dot, «Modificato», reset. */
  changedHere: boolean
  /** The row offers no way back: `neverReset`. */
  noReset: boolean
  /** The level the value comes from when it is inherited and the page has a scope bar. */
  inheritedFrom: SettingLevel | null
  /** The level a reset falls back to, when it is not the default: «Usa il valore di …». */
  fallback: SettingLevel | null
}

/** A list of folders is never reset («Ripristina», X in TV): its default is empty, so one press
 * would take every folder away. They go one at a time, with their X. */
export const neverReset = (entry: SettingEntry): boolean => entry.kind.type === 'folders'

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
  const fallback = level !== 'global' && entry.levels.includes('global') ? 'global' : null
  return {
    reason,
    notYet,
    disabled: reason !== null || notYet,
    changedHere: reason === null && source === level,
    noReset: neverReset(entry),
    // A default value at a console or game level reads as the level above («Come in «Tutti i
    // giochi»», r11 «Livelli delle impostazioni»), whether or not that level has its own.
    inheritedFrom:
      scoped && source && source !== level ? (source === 'default' ? fallback : source) : null,
    fallback,
  }
}

/** The device a per-device row is kept on («Solo su questo telefono»): this one, unless the row
 * exists on another kind of device only (`library.watch` on a phone, #131), where the badge
 * would contradict the row's own «Solo su questo computer». Null for every other row. */
export function onlyHere(entry: SettingEntry, schema: SettingsSchema): SettingDevice | null {
  return entry.perDevice && platformIncludes(entry.platform, schema.device) ? schema.device : null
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
  // Locked with no Accelerated method here: the row shows the method in use, not the one stored.
  if (entry.key === 'video.path' && !nativeAvailable.value) return pathOption(videoMode.value)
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

/** A preview in two of the cover's colours (the design's previews, `--cover-1/2/3`). */
const coverPair = (from: number, to: number) =>
  `linear-gradient(135deg, var(--cover-${from}), var(--cover-${to}))`

// «Sfondo ai lati del gioco» as a11-009 draws its cards: Nero the letterbox, the others the
// cover's colours. «Sfocato» has no card in the frames: the pair the others leave.
export const SURROUND_PREVIEWS = {
  black: 'var(--letterbox)',
  cover: coverPair(1, 3),
  builtin: coverPair(3, 2),
  image: coverPair(2, 1),
  blur: coverPair(2, 3),
}

// The previews of choice cards: the background ones as the frames, a built-in background its own
// picture (what is painted around the game), the others two of the cover's colours by position.
const CARD_PREVIEWS: Record<string, string> = {
  ...Object.fromEntries(
    Object.entries(SURROUND_PREVIEWS).map(([id, bg]) => [`video.surround.${id}`, bg]),
  ),
  ...Object.fromEntries(
    Object.entries(BUILTIN_BACKGROUNDS).map(([id, bg]) => [`video.surroundSet.${id}`, bg]),
  ),
  // The presets: two of the cover's colours each (r11 «Preimpostazioni»).
  'presets.preset.faithful': 'linear-gradient(135deg, var(--cover-1), var(--cover-2))',
  'presets.preset.performance': 'linear-gradient(135deg, var(--cover-2), var(--cover-3))',
  'presets.preset.quality': 'linear-gradient(135deg, var(--cover-3), var(--cover-1))',
  'presets.preset.battery': 'linear-gradient(135deg, var(--cover-1), var(--cover-3))',
  // «Interfaccia» (r11 «Generale» -d).
  'general.ui.auto': 'linear-gradient(135deg, var(--cover-1), var(--cover-2))',
  'general.ui.desktop': 'linear-gradient(135deg, var(--cover-2), var(--cover-3))',
  'general.ui.tv': 'linear-gradient(135deg, var(--cover-3), var(--cover-1))',
}
const PREVIEW_PAIRS = [coverPair(1, 2), coverPair(2, 3), coverPair(3, 1)]

/**
 * The preview of option `id`, the `index`-th card of setting `key`. «Immagine tua» shows the
 * chosen image's thumbnail (`image`, a URL) over its own preview: where the image does not load
 * (it is not on this device) the preview shows through, as it did before a choice.
 */
export function cardPreview(key: string, id: string, index: number, image?: string | null): string {
  if (image && key === 'video.surround' && id === 'image')
    return `center / cover no-repeat url("${image}"), ${SURROUND_PREVIEWS.image}`
  return CARD_PREVIEWS[`${key}.${id}`] ?? PREVIEW_PAIRS[index % PREVIEW_PAIRS.length] ?? ''
}

/** i18n key of a swatch's name (`settings.general.accent.swatch.705de3`). */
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
