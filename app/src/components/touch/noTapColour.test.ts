// @vitest-environment node
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { cwd } from 'node:process'
import { describe, expect, it } from 'vitest'

/** A file of `app/`, where Vitest runs. */
const appFile = (path: string) => readFileSync(resolve(cwd(), path), 'utf8')

/**
 * A tapped control shows only the design system's press (Trello #189): Chromium's own tap
 * highlight (blue on Android) is off once, at the root, and inherited by every element. jsdom
 * computes no styles, so the rule is read as the file it is.
 */
describe('no browser tap colour', () => {
  it('the root turns the tap highlight off', () => {
    const root = /html,\s*body,\s*#app\s*\{([^}]*)\}/.exec(appFile('src/styles.css'))?.[1] ?? ''
    expect(root).toMatch(/-webkit-tap-highlight-color:\s*transparent;/)
  })
})
