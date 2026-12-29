// @vitest-environment node
// Each key of INTERFACE_READS is still named by an interface file that is not the settings
// screens themselves (they show every row, which is not reading it). Blind spot: a file that
// names a key without reading its value (a list of rows, a comment) passes; whether the code
// does what the row says is held by review.
import { readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { cwd } from 'node:process'
import { describe, expect, it } from 'vitest'
import { INTERFACE_READS } from './settingReaders'

const src = resolve(cwd(), 'src')
const NOT_READERS = [
  /\.test\.ts$/,
  /^generated\//,
  /^design-system\/kit\//,
  /^components\/settings\//,
  /^lib\/settingsModel\.ts$/,
  /^lib\/settingReaders\.ts$/,
]
const sources = readdirSync(src, { recursive: true, encoding: 'utf8' })
  .map(f => f.replaceAll('\\', '/'))
  .filter(f => /\.(ts|vue)$/.test(f) && !NOT_READERS.some(r => r.test(f)))
  .map(f => readFileSync(resolve(src, f), 'utf8'))

describe('INTERFACE_READS', () => {
  it.each(INTERFACE_READS)('%s is named by an interface file', key => {
    expect(sources.some(s => s.includes(`'${key}'`) || s.includes(`\`${key}\``))).toBe(true)
  })
})
