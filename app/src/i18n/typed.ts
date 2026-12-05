// Typed message keys. vue-i18n's own `t` accepts any string (its key type is `Key extends string`),
// so a typo compiles and the screen shows the key. `MessageKey` is every text of en.json, the
// reference schema, as a type taken straight from the file: no generated list. A key that is not
// there, or was removed, fails the typecheck. Components import `useI18n` from here, never from
// `vue-i18n` (ESLint). A key built at run time is either a template literal over closed unions
// (`errors.${code}`, checked as a whole) or a `Record<…, MessageKey>` map, so a value added on the
// Rust side does not compile until its text exists.
import { useI18n as useVueI18n } from 'vue-i18n'
import type en from './en.json'

type Leaves<T, Prefix extends string = ''> = {
  [K in keyof T & string]: T[K] extends string ? `${Prefix}${K}` : Leaves<T[K], `${Prefix}${K}.`>
}[keyof T & string]

/** The shape of en.json: the reference schema of every message file. */
export type MessageSchema = typeof en

/** Every text of en.json: its path with dots. */
export type MessageKey = Leaves<typeof en>

/** Named values of a message. */
export type MessageParams = Record<string, unknown>

/** `t` with the keys checked. */
export interface Translate {
  (key: MessageKey): string
  (key: MessageKey, named: MessageParams): string
  (key: MessageKey, plural: number): string
  (key: MessageKey, named: MessageParams, plural: number): string
}

/** vue-i18n's `useI18n()` with a typed `t`; `te` stays open (it asks whether a key exists). */
export function useI18n() {
  const { t, te, locale, n } = useVueI18n()
  return { t: t as Translate, te: te as (key: string) => boolean, locale, n }
}

/**
 * A key whose last part is data from the backend that TypeScript does not know as a closed union
 * (an option id, a page or section id, a group id). The one place a key is trusted instead of
 * checked; `src/i18n/parity.test.ts` holds that every catalogue entry, option, page, section and
 * group has its text in both message files. Use it only where the backend is the source.
 */
export function backendKey(key: string): MessageKey {
  return key as MessageKey
}
