// @vitest-environment node
// The typed message keys (typed.ts), seen failing: each `@ts-expect-error` line is a line `vue-tsc`
// must refuse, and the typecheck reports an unused directive as an error, so the day `t` takes any
// string again this file stops compiling. The functions are never called: they exist to be
// type-checked (`pnpm typecheck` is the check; Vitest only loads the file).
import { describe, expect, it } from 'vitest'
import type { ConsoleId } from '@/emu'
import { backendKey, type MessageKey, type Translate } from './typed'

declare const t: Translate

export function refusedKeys() {
  // @ts-expect-error a typo in a key
  t('cloud.sync.doen')
  // @ts-expect-error a key that is not in en.json
  t('nope')
  // @ts-expect-error a group is not a text
  t('cloud.sync')
  // @ts-expect-error a key built from a plain string
  t(`errors.${'x' as string}`)
}

export function allowedKeys() {
  t('shell.sections')
  t('settingsUi.scope.consoleLine', { console: 'GBA' })
  const slot: number = 3
  t('library.scan.found', { found: slot }, slot)
  // A key built over a closed union is checked as a whole.
  const console: ConsoleId = 'gba'
  t(`console.${console}`)
  return backendKey('anything.from.the.backend')
}

// A map over a union from Rust: a value without its text, or a text key that is gone, is refused.
export const COMPLETE: Record<'a' | 'b', MessageKey> = {
  a: 'shell.sections',
  b: 'shell.library',
}
// @ts-expect-error a member of the union has no text key
export const INCOMPLETE: Record<'a' | 'b', MessageKey> = { a: 'shell.sections' }
// @ts-expect-error a key removed from en.json
export const GONE: Record<'a', MessageKey> = { a: 'shell.removed' }

describe('typed message keys', () => {
  it('are checked by the typecheck, not at run time', () => {
    expect(backendKey('x.y')).toBe('x.y')
    expect(Object.keys(COMPLETE)).toEqual(['a', 'b'])
  })
})
