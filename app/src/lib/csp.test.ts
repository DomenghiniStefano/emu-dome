import { readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { cwd } from 'node:process'
import { describe, expect, it } from 'vitest'

/** A file of `app/`, where Vitest runs. */
const appFile = (path: string) => readFileSync(resolve(cwd(), path), 'utf8')

/** Every `.css` file under `src/`, as paths relative to `app/`. */
function cssFiles(dir = 'src'): string[] {
  return readdirSync(resolve(cwd(), dir), { withFileTypes: true }).flatMap(entry => {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) return cssFiles(path)
    return entry.name.endsWith('.css') ? [path] : []
  })
}

/**
 * The app's Content Security Policy (tauri.conf.json, injected only in a built app, never in a
 * plain browser or the headless checks) must let in what the CSS draws: Domì and the scenes are
 * masks and backgrounds in `url("data:image/svg+xml,…")`, an image load that `img-src` governs. A
 * policy without `data:` left Domì and parts of the scenes blank in the package only.
 */
describe('the CSP lets in what the CSS draws', () => {
  const security = JSON.parse(appFile('src-tauri/tauri.conf.json')).app.security as Record<
    'csp' | 'devCsp',
    Record<string, string>
  >
  const usesData = cssFiles().filter(path => /url\(\s*["']?data:/.test(appFile(path)))

  it('the CSS does draw data: images (the test still reads something)', () => {
    expect(usesData.length).toBeGreaterThan(0)
  })

  it.each(['csp', 'devCsp'] as const)('%s allows data: images', policy => {
    expect((security[policy]['img-src'] ?? '').split(/\s+/)).toContain('data:')
  })
})
