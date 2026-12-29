// @vitest-environment node
import { describe, expect, it } from 'vitest'
import colors from '@/design-system/tokens/colors.css?raw'
import motion from '@/design-system/tokens/motion.css?raw'
import radius from '@/design-system/tokens/radius.css?raw'
import spacing from '@/design-system/tokens/spacing.css?raw'
import typography from '@/design-system/tokens/typography.css?raw'
import { ThemeNamespace, themeKeys, utilityKeys } from './themeKeys'

describe('themeKeys', () => {
  it('returns every name declared in the namespace, once', () => {
    const css = [
      '@theme {',
      '  --text-body: 13px;',
      '  --text-body--line-height: 18px;',
      '  --text-caption: 12px;',
      '}',
    ].join('\n')
    expect(themeKeys(css, ThemeNamespace.Text)).toEqual(['body', 'caption'])
  })

  it('skips the namespace reset', () => {
    const css = '--radius-*: initial;\n--radius-6: 6px;'
    expect(themeKeys(css, ThemeNamespace.Radius)).toEqual(['6'])
  })

  it('keeps a multi-word name whole', () => {
    expect(themeKeys('--spacing-control-sm: 28px;', ThemeNamespace.Spacing)).toEqual(['control-sm'])
  })

  it('reads a hyphenated namespace', () => {
    const css = '--transition-duration-fast: 150ms;'
    expect(themeKeys(css, ThemeNamespace.TransitionDuration)).toEqual(['fast'])
  })

  it('keeps a longer namespace out of a shorter one', () => {
    const css = '--font-sans: x;\n--font-weight-medium: 500;'
    expect(themeKeys(css, ThemeNamespace.Font)).toEqual(['sans'])
    expect(themeKeys(css, ThemeNamespace.FontWeight)).toEqual(['medium'])
  })

  it('ignores references, other namespaces and look-alike variables', () => {
    const css = [
      '--color-text-muted: #ffffff;',
      '--default-transition-duration: 150ms;',
      '--default-transition-timing-function: ease;',
      'font-size: var(--text-body);',
      '--duration-ambient: var(--transition-duration-ambient);',
    ].join('\n')
    expect(themeKeys(css, ThemeNamespace.Text)).toEqual([])
    expect(themeKeys(css, ThemeNamespace.TransitionDuration)).toEqual([])
    expect(themeKeys(css, ThemeNamespace.Ease)).toEqual([])
  })

  it('names a half step as its class does', () => {
    expect(themeKeys('--spacing-0\\.5: 2px;\n--spacing-1: 4px;', ThemeNamespace.Spacing)).toEqual([
      '0.5',
      '1',
    ])
  })

  it('reads the real token files as source, not as compiled CSS', () => {
    expect(typography).toContain('@theme')
    const roles = ['caption', 'body', 'label', 'subhead', 'heading', 'title', 'display', 'stat']
    expect(themeKeys(typography, ThemeNamespace.Text)).toEqual([
      ...roles,
      ...roles.map(r => `${r}-touch`),
      ...roles.map(r => `${r}-tv`),
      // Ridisegno 2 · 10: the quick menu page card's title.
      'qm-page',
      // Ridisegno 08: the touch controls' letters, the same in every density.
      'pad-face',
      'pad-shoulder',
      'pad-system',
      // Ridisegno 2 · 03: a notice's title, 16 at 22 in every density.
      'notice-title',
    ])
    expect(themeKeys(radius, ThemeNamespace.Radius)).toEqual([
      'xs',
      'sm',
      'md',
      'lg',
      'xl',
      '2xl',
      'full',
    ])
    expect(themeKeys(motion, ThemeNamespace.TransitionDuration)).toEqual([
      // The quick menu and the pages moving (lib/motion.ts).
      'menu',
      'menu-out',
      'fast',
      'panel',
      'scene',
      'ambient',
      // Ridisegno 05: the Snackbar coming in.
      'snackbar-in',
    ])
    expect(themeKeys(spacing, ThemeNamespace.Spacing)).toEqual(
      expect.arrayContaining([
        '0',
        '0.5',
        '1.5',
        '2.5',
        '24',
        'control',
        'control-lg',
        'icon',
        'layout-margin',
      ]),
    )
    expect(themeKeys(colors, ThemeNamespace.Color)).toContain('selected-mark')
    expect(themeKeys(colors, ThemeNamespace.Color)).not.toContain('surface-raised')
  })
})

describe('utilityKeys', () => {
  it('reads the names of @utility rules with a prefix', () => {
    const css = '@utility z-menu {\n  z-index: 20;\n}\n@utility glass-thick {\n}'
    expect(utilityKeys(css, 'z')).toEqual(['menu'])
  })
})
