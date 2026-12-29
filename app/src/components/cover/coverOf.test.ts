// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { coverOf } from './coverOf'

describe('coverOf', () => {
  const base = { title: 'Pocket Quest', colour: '#123456' }

  it('passes the user picture as src', () => {
    expect(coverOf({ ...base, cover: 'user', coverUrl: 'u.png' })).toEqual({
      title: 'Pocket Quest',
      color: '#123456',
      src: 'u.png',
      icon: undefined,
    })
  })

  it('passes a DS / 3DS icon as icon', () => {
    expect(coverOf({ ...base, cover: 'icon', coverUrl: 'i.png' })).toMatchObject({
      src: undefined,
      icon: 'i.png',
    })
  })

  it('passes only the colour for a generated cover', () => {
    expect(coverOf({ ...base, cover: 'generated', coverUrl: 'x.png' })).toMatchObject({
      color: '#123456',
      src: undefined,
      icon: undefined,
    })
  })
})
