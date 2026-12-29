// Backend data → text: error codes, speeds, controller names. The backend sends codes
// and values only; every sentence comes from the message files.
import { i18n, t } from './index'
import { backendKey, type MessageKey } from './typed'
import { CAUSE_CODES, hasCause, hasReason, type CauseCode, type WithReason } from './causes'
import { redactErrorParams } from '@/lib/streamerMode'
import {
  type DateContext,
  dateTimeText,
  dayText,
  midDateTimeText,
  daysBefore,
  durationText,
  shortDateText,
  sizeText,
  speedText,
  timeText,
} from '@/lib/formats'
import type { ErrorCode, GamepadEvent, IoCause, Speed, StateLoadBlock } from '@/emu'

const known = (key: string) => i18n.global.te(key)

/** The text of an error code: a code Rust adds does not compile until `errors.<code>` exists. */
const errorKey = (code: ErrorCode['code']): MessageKey => `errors.${code}`

/** Why a file could not be used (Trello #128), in words: the cause's text for that code (its
 * own, or the set it shares). */
export function causeText(code: CauseCode, cause: IoCause): string {
  return t(`errorCauses.${CAUSE_CODES[code]}.${cause}`)
}

/** Why a failure EmuDome tells apart happened (a cover's image, the Google sign-in), in words. */
export function reasonText(e: WithReason): string {
  switch (e.code) {
    case 'coverInvalid':
      return t(`errorReasons.coverInvalid.${e.params.reason}`)
    case 'cloudSignInFailed':
      return t(`errorReasons.cloudSignInFailed.${e.params.reason}`)
    case 'updatePlayFailed':
      return t(`errorReasons.updatePlayFailed.${e.params.reason}`)
  }
}

/** Shape check for an `ErrorCode` coming back from a command or an event. */
export function isErrorCode(e: unknown): e is ErrorCode {
  return typeof e === 'object' && e !== null && typeof (e as { code?: unknown }).code === 'string'
}

/**
 * Where a composable sends a failure: the error as it was thrown (an `ErrorCode` from the bridge,
 * or anything else). The screen or the toast that shows it turns it into text with `errorText`,
 * so a composable never translates an error itself.
 */
export type ErrorSink = (e: unknown) => void

/**
 * Readable text for any error: known codes are translated; anything else (a JavaScript exception,
 * a code with no text) gets the generic `errors.unexpected`, its detail in the log only: the
 * engine's English message never reaches the user (engineering rule 6).
 */
export function errorText(e: unknown): string {
  if (isErrorCode(e) && known(errorKey(e.code))) {
    const params: Record<string, unknown> = { ...('params' in e ? e.params : {}) }
    if (e.code === 'consoleNotYet' || e.code === 'coreUnavailable') {
      const name = backendKey(`console.${e.params.console}`)
      params.console = known(name) ? t(name) : e.params.console
    }
    if (e.code === 'documentNeedsPath' || e.code === 'coreNeedsRestart') {
      params.core = coreName(e.params.core)
    }
    if (e.code === 'settingInvalidValue') params.name = settingName(e.params.key)
    if (e.code === 'effectNotLoaded') {
      // A built-in effect has its option's name; the user's own file keeps its file name.
      const option = backendKey(`settings.fx.fxpick.option.${e.params.name}`)
      params.name = known(option) ? t(option) : e.params.name
    }
    if (e.code === 'cloudDownloadNoRoom' || e.code === 'savesMoveNoRoom') {
      params.needed = sizeLabel(e.params.needed)
      params.free = sizeLabel(e.params.free)
    }
    if (e.code === 'stateLoadUnsupported') params.reason = stateLoadBlockText(e.params.reason)
    if (hasCause(e)) params.cause = causeText(e.code, e.params.cause)
    if (hasReason(e)) params.reason = reasonText(e)
    if (e.code === 'graphicsApiUnavailable') {
      // `video.api`'s option: its name as the settings show it.
      const option = backendKey(`settings.video.api.option.${e.params.api}`)
      params.api = known(option) ? t(option) : e.params.api
    }
    if (e.code === 'settingLevelRefused') {
      // `default` is no level a user edits at: it has no word.
      const words = e.params.levels.flatMap(l =>
        l === 'default' ? [] : [t(`settingsUi.levelWord.${l}`)],
      )
      params.levels = new Intl.ListFormat(i18n.global.locale.value, {
        type: 'disjunction',
      }).format(words)
    }
    // Streamer mode: no path or folder on air, a file by its name.
    return t(errorKey(e.code), redactErrorParams(params, t('library.folderUnnamed')))
  }
  console.warn('unexpected error, shown with the generic message:', e)
  return t('errors.unexpected')
}

/** Why loading states is off for the open game (`GameInfo.stateLoadBlock`, Trello #93): the one
 * text the disabled loads show and the refusal's toast says. */
export function stateLoadBlockText(reason: StateLoadBlock): string {
  return t(`flow.loadBlock.${reason}`)
}

/** A core's name as the interface writes it (`details.files.core.<id>`: «Azahar», not the id
 * `azahar` Rust sends), or the id when it has none. */
function coreName(core: string): string {
  const name = backendKey(`details.files.core.${core}`)
  return known(name) ? t(name) : core
}

/** A setting's name from its key (`settings.<key>.name`), or the key when it has none. */
function settingName(key: string): string {
  const name = backendKey(`settings.${key}.name`)
  return known(name) ? t(name) : key
}

/** "1×", "0.5×" / "0,5×" in the UI language, or "Max". Empty with no speed. */
export function speedLabel(s: Speed | null): string {
  if (!s) return ''
  if (s.kind === 'max') return t('speed.max')
  return speedText(s.value, locale(), t)
}

/** A controller's name, or a generic one when SDL knows none. */
export function gamepadName(e: GamepadEvent): string {
  return e.name ?? t('toast.gamepadUnnamed')
}

/** Play time on a cover ("14 h", "32 min") or, `long`, in the «Riprendi» hero ("14 h 32 min"). */
export function playTimeLabel(secs: number, long = false): string {
  return durationText(secs, t, !long)
}

/** A file size: «8 kB», «1,8 MB» in the UI language, the space before the unit unbreakable. */
export function sizeLabel(bytes: number): string {
  return sizeText(bytes, locale())
}

// ---- Dates and times, in the UI language and the user's time zone ----
//
// Every date the interface writes is built here, through lib/formats.ts (Kit PATTERNS «Forma»): a
// date with its time («Oggi, 18:32») where a save or a change is dated, the day alone («ieri»)
// under a name. The quick menu's slot tiles keep their own short date and time until their screen
// card moves them.

function locale(): string {
  return i18n.global.locale.value
}
/** The zone the user's system is set to, read at each call (it can change while the app runs: a
 * laptop that travels), passed to the formats explicitly. */
const zone = () => Intl.DateTimeFormat().resolvedOptions().timeZone
const dateContext = (now: number): DateContext => ({ locale: locale(), timeZone: zone(), now })
const format = (ms: number, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat(locale(), options).format(new Date(ms))
const relative = () => new Intl.RelativeTimeFormat(locale(), { numeric: 'auto' })

/** When a game was last played, the day alone: «oggi», «ieri», «7 dic» (never «3 giorni fa»). */
export function lastPlayedLabel(ms: number, now = Date.now()): string {
  return dayText(ms, dateContext(now), t)
}

/** Under a game in the library (a tile, a row): "14 h · yesterday", or «Never played». */
export function gamePlayedLabel(game: { lastPlayed: number | null; playTimeSecs: number }): string {
  return game.lastPlayed === null
    ? t('library.neverPlayed')
    : t('library.meta', {
        time: playTimeLabel(game.playTimeSecs),
        when: lastPlayedLabel(game.lastPlayed),
      })
}

/** A full date and time ("17 November 2026 at 08:12"), for sentences. */
export function dateTimeLabel(ms: number): string {
  return format(ms, { dateStyle: 'long', timeStyle: 'short' })
}

/**
 * A date and time setting's value (`YYYY-MM-DDTHH:MM`, a local time: `saves.rtcdate`) as
 * "1 Jan 2004, 00:00"; a text that is not one is shown as it is.
 */
export function settingDateTimeLabel(text: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(text)
  if (!m) return text
  const [year = 0, month = 1, day = 1, hour = 0, minute = 0] = m.slice(1).map(Number)
  const ms = new Date(year, month - 1, day, hour, minute).getTime()
  return format(ms, { dateStyle: 'medium', timeStyle: 'short' })
}

/** The time alone, «18:32», under a heading that already says the day (the notifications'
 * «Oggi», Ridisegno 2 · 14). */
export function clockLabel(ms: number, now = Date.now()): string {
  return timeText(ms, dateContext(now))
}

/** When something was saved, on a line of its own: «Oggi, 18:32», «Ieri, 22:10», «3 nov, 09:05». */
export function whenLabel(ms: number, now = Date.now()): string {
  return dateTimeText(ms, dateContext(now), t)
}

/** `whenLabel` inside a sentence: «ultima partita ieri, 14:40», «Sincronizzato oggi, 11:06». */
export function whenMidLabel(ms: number, now = Date.now()): string {
  return midDateTimeText(ms, dateContext(now), t)
}

/** When a save was written, inside a sentence: «oggi alle 08:12», «12 nov alle 19:02». The
 * sentences that hold it move to `whenLabel`'s form («… (Oggi, 18:32)») with their screen cards. */
export function saveWhenLabel(ms: number, now = Date.now()): string {
  const ctx = dateContext(now)
  const time = timeText(ms, ctx)
  const days = daysBefore(ms, ctx)
  if (days <= 0) return t('saves.when.today', { time })
  if (days === 1) return t('saves.when.yesterday', { time })
  return t('saves.when.date', { date: shortDateText(ms, ctx), time })
}

/** When a save was written, in a sentence that names the save by its time («Il salvataggio
 * automatico è {when}»): «di oggi, 08:12», «del 12 nov, 19:02» (item 116). */
export function saveOfWhenLabel(ms: number, now = Date.now()): string {
  const ctx = dateContext(now)
  const time = timeText(ms, ctx)
  const days = daysBefore(ms, ctx)
  if (days <= 0) return t('saves.whenOf.today', { time })
  if (days === 1) return t('saves.whenOf.yesterday', { time })
  const date = shortDateText(ms, ctx)
  return elided(date)
    ? t('saves.whenOf.dateElided', { date, time })
    : t('saves.whenOf.date', { date, time })
}

/** A date read as a word starting with a vowel in Italian (the 1st, 8th, 11th: «l’8», «dell’11»):
 * the article elides. The other languages give the same text for both keys. */
function elided(date: string): boolean {
  return /^(1|8|11)(?!\d)/.test(date)
}

/** When a save was written, after a verb («fatto {when}», «ha chiuso il gioco {when}»): «oggi alle
 * 08:12», «il 12 nov alle 19:02» (item 116). */
export function saveOnWhenLabel(ms: number, now = Date.now()): string {
  const ctx = dateContext(now)
  const time = timeText(ms, ctx)
  const days = daysBefore(ms, ctx)
  if (days <= 0) return t('saves.when.today', { time })
  if (days === 1) return t('saves.when.yesterday', { time })
  const date = shortDateText(ms, ctx)
  return elided(date)
    ? t('saves.whenOn.dateElided', { date, time })
    : t('saves.whenOn.date', { date, time })
}

/** «aggiornato oggi», «aggiornato ieri», «aggiornato il 7 dic» (Dispositivi). */
export function updatedLabel(ms: number, now = Date.now()): string {
  const ctx = dateContext(now)
  const days = daysBefore(ms, ctx)
  if (days <= 0) return t('cloud.devices.updated.today')
  if (days === 1) return t('cloud.devices.updated.yesterday')
  return t('cloud.devices.updated.on', { date: shortDateText(ms, ctx) })
}

/** When a setting was last changed, the day alone: «oggi», «ieri», «7 dic». */
export function changedWhenLabel(ms: number, now = Date.now()): string {
  return dayText(ms, dateContext(now), t)
}

/** «2 minuti fa»: minutes under an hour, then hours (E11, when the last auto quick save was
 * written). */
export function timeAgoLabel(at: number, now = Date.now()): string {
  const minutes = Math.round((at - now) / 60000)
  return Math.abs(minutes) < 60
    ? relative().format(minutes, 'minute')
    : relative().format(Math.round(minutes / 60), 'hour')
}
