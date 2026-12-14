import { describe, expect, it } from 'vitest'
import { cn } from './cn'

describe('cn', () => {
  it('keeps a type step beside a text colour', () => {
    expect(cn('text-legacy-label', 'text-legacy-ink')).toBe('text-legacy-label text-legacy-ink')
  })

  it('lets a later type step replace an earlier one', () => {
    expect(cn('text-legacy-label', 'text-legacy-cta')).toBe('text-legacy-cta')
  })

  it('lets a later colour replace an earlier one', () => {
    expect(cn('bg-legacy-surface', 'bg-legacy-surface-raised')).toBe('bg-legacy-surface-raised')
    expect(cn('text-legacy-ink', 'text-legacy-accent-text')).toBe('text-legacy-accent-text')
  })

  it('lets a later spacing token replace an earlier one', () => {
    expect(cn('h-legacy-control', 'h-legacy-control-lg')).toBe('h-legacy-control-lg')
    expect(cn('px-legacy-12', 'px-legacy-18')).toBe('px-legacy-18')
  })

  it('lets a later radius replace an earlier one', () => {
    expect(cn('rounded-legacy-6', 'rounded-legacy-10')).toBe('rounded-legacy-10')
  })

  it('lets a later shadow replace an earlier one', () => {
    expect(cn('shadow-legacy-glow-sm', 'shadow-legacy-float')).toBe('shadow-legacy-float')
  })

  it('lets a later weight replace an earlier one', () => {
    expect(cn('font-legacy-medium', 'font-legacy-semibold')).toBe('font-legacy-semibold')
  })

  it('lets a later duration and easing replace earlier ones', () => {
    expect(
      cn('duration-legacy-fast ease-legacy-out', 'duration-legacy-panel ease-legacy-spring'),
    ).toBe('duration-legacy-panel ease-legacy-spring')
  })

  it('lets a later opacity token replace an earlier one, numbers included', () => {
    expect(cn('opacity-legacy-disabled', 'opacity-legacy-locked')).toBe('opacity-legacy-locked')
    expect(cn('opacity-legacy-disabled', 'opacity-0')).toBe('opacity-0')
  })

  it('lets a later stacking layer replace an earlier one', () => {
    expect(cn('z-legacy-menu', 'z-legacy-dialog')).toBe('z-legacy-dialog')
  })

  it('lets a caller replace a border width without losing its colour', () => {
    expect(cn('border border-legacy-line', 'border-0')).toBe('border-legacy-line border-0')
  })

  it('keeps an outline offset beside an outline colour', () => {
    expect(cn('outline outline-offset-legacy-inset outline-legacy-line-strong')).toBe(
      'outline outline-offset-legacy-inset outline-legacy-line-strong',
    )
  })

  it('lets a later outline offset replace an earlier one, keeping the ring', () => {
    expect(
      cn('outline-legacy-ring outline-offset-legacy-ring', 'outline-offset-legacy-swatch'),
    ).toBe('outline-legacy-ring outline-offset-legacy-swatch')
  })

  it('drops falsy inputs', () => {
    expect(cn('text-legacy-label', false, undefined, 'text-legacy-ink')).toBe(
      'text-legacy-label text-legacy-ink',
    )
  })
})
