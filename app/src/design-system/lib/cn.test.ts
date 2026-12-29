// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { cn } from './cn'

describe('cn', () => {
  it('keeps a type role beside a text colour', () => {
    expect(cn('text-label', 'text-ink')).toBe('text-label text-ink')
  })

  it('lets a later type role replace an earlier one, a density step included', () => {
    expect(cn('text-label', 'text-body')).toBe('text-body')
    expect(cn('text-body', 'touch:text-body-touch')).toBe('text-body touch:text-body-touch')
  })

  it('lets a later colour replace an earlier one', () => {
    expect(cn('bg-surface', 'bg-tonal')).toBe('bg-tonal')
    expect(cn('text-ink', 'text-accent-text')).toBe('text-accent-text')
  })

  it('lets a later spacing step or size replace an earlier one', () => {
    expect(cn('h-control', 'h-control-lg')).toBe('h-control-lg')
    expect(cn('px-3', 'px-4')).toBe('px-4')
    expect(cn('p-2', 'p-1.5')).toBe('p-1.5')
  })

  it('lets a later radius, shadow, duration and easing replace earlier ones', () => {
    expect(cn('rounded-md', 'rounded-full')).toBe('rounded-full')
    expect(cn('shadow-md', 'shadow-lg')).toBe('shadow-lg')
    expect(cn('duration-fast ease-out', 'duration-panel ease-spring')).toBe(
      'duration-panel ease-spring',
    )
  })

  it('lets a later column count replace a named grid, per density', () => {
    expect(cn('grid-cols-stats tv:grid-cols-stats-tv', 'grid-cols-4 tv:grid-cols-4')).toBe(
      'grid-cols-4 tv:grid-cols-4',
    )
  })

  it('lets a later opacity and stacking layer replace earlier ones', () => {
    expect(cn('opacity-disabled', 'opacity-muted')).toBe('opacity-muted')
    expect(cn('z-menu', 'z-dialog')).toBe('z-dialog')
  })

  it('keeps the focus ring’s width and offset apart', () => {
    expect(cn('outline-ring outline-offset-ring', 'outline-offset-ring-inset')).toBe(
      'outline-ring outline-offset-ring-inset',
    )
  })

  it('drops falsy inputs', () => {
    expect(cn('text-label', false, undefined, 'text-ink')).toBe('text-label text-ink')
  })
})
