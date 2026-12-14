import { describe, expect, it } from 'vitest'
import colors from '@/design-system-legacy/tokens/colors.css?raw'
import motion from '@/design-system-legacy/tokens/motion.css?raw'
import radius from '@/design-system-legacy/tokens/radius.css?raw'
import spacing from '@/design-system-legacy/tokens/spacing.css?raw'
import typography from '@/design-system-legacy/tokens/typography.css?raw'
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

  it('reads the real theme files as source, not as compiled CSS', () => {
    expect(typography).toContain('@theme')
    expect(themeKeys(typography, ThemeNamespace.Text)).toEqual([
      'legacy-stat',
      'legacy-display',
      'legacy-lead',
      'legacy-title',
      'legacy-heading',
      'legacy-body',
      'legacy-label',
      'legacy-caption',
      'legacy-overline',
      'legacy-cta',
      'legacy-dialog',
      'legacy-pad-face',
      'legacy-pad-shoulder',
      'legacy-pad-system',
      'legacy-caption-tall',
      'legacy-caption-tight',
      'legacy-label-tight',
      'legacy-fine',
      'legacy-badge',
      'legacy-overline-lg',
      'legacy-label-lead',
      'legacy-hero',
      'legacy-display-md',
      'legacy-display-sm',
      'legacy-page-title',
      'legacy-stat-md',
      'legacy-rail',
      'legacy-wordmark',
      'legacy-console-badge',
      'legacy-count',
      'legacy-overline-inline',
      'legacy-caption-inline',
      'legacy-label-inline',
      'legacy-cta-inline',
      'legacy-tv-display',
      'legacy-tv-lead',
      'legacy-tv-heading',
      'legacy-tv-action',
      'legacy-tv-label',
      'legacy-tv-cover',
      'legacy-tv-hint',
      'legacy-tv-overline',
      'legacy-tv-badge',
    ])
    expect(themeKeys(radius, ThemeNamespace.Radius)).toEqual([
      'legacy-2',
      'legacy-3',
      'legacy-4',
      'legacy-6',
      'legacy-10',
      'legacy-16',
      'legacy-8',
      'legacy-12',
      'legacy-20',
      'legacy-badge',
      'legacy-control',
      'legacy-button',
      'legacy-card',
      'legacy-panel',
    ])
    expect(themeKeys(motion, ThemeNamespace.TransitionDuration)).toEqual([
      'legacy-fast',
      'legacy-panel',
      'legacy-scene',
      'legacy-ambient',
      'legacy-hint',
      'legacy-highlight',
    ])
    expect(themeKeys(spacing, ThemeNamespace.Spacing)).toContain('legacy-control')
    expect(themeKeys(colors, ThemeNamespace.Color)).toContain('legacy-accent-soft')
  })
})

describe('utilityKeys', () => {
  it('reads the names of @utility rules with a prefix', () => {
    const css = '@utility z-menu {\n  z-index: 20;\n}\n@utility glass-thick {\n}'
    expect(utilityKeys(css, 'z')).toEqual(['menu'])
  })
})
