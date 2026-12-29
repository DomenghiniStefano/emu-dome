// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { speedPlace, speedRoom } from './speedPlace'

const at = (left: number, top: number, width: number, height: number) => ({
  left,
  top,
  width,
  height,
})
const room = speedRoom(null) // needs 80 × 64

describe('speedPlace', () => {
  it('wide window: beside the game on the left, against its top left', () => {
    expect(speedPlace(at(0, 0, 1920, 1080), at(150, 0, 1620, 1080), room)).toEqual({
      left: '0px',
      top: '0px',
      width: '150px',
      height: '1080px',
      justifyContent: 'flex-end',
      alignItems: 'flex-start',
    })
  })

  it('tall window: above the game, at its left', () => {
    expect(speedPlace(at(0, 0, 600, 1000), at(0, 300, 600, 400), room)).toEqual({
      left: '0px',
      top: '0px',
      width: '600px',
      height: '300px',
      justifyContent: 'flex-start',
      alignItems: 'flex-end',
    })
  })

  it('the band with the most room wins', () => {
    const style = speedPlace(at(0, 0, 1000, 800), at(90, 0, 600, 800), room)
    expect(style?.left).toBe('690px')
    expect(style?.justifyContent).toBe('flex-start')
  })

  it('the game filling the window, or bands too thin: not drawn', () => {
    expect(speedPlace(at(0, 0, 360, 780), at(0, 0, 360, 780), room)).toBeNull()
    expect(speedPlace(at(0, 0, 360, 780), at(0, 30, 360, 720), room)).toBeNull()
  })

  it('what the quick menu keeps clear is no band', () => {
    // The bottom 300 px are the menu's: the game fills the rest.
    expect(speedPlace(at(0, 0, 800, 500), at(25, 0, 750, 500), room)).toBeNull()
  })

  it('TV asks for more room, with its scale', () => {
    const game = at(150, 0, 1620, 1080)
    expect(speedPlace(at(0, 0, 1920, 1080), game, speedRoom(1))).toBeNull()
    expect(speedPlace(at(0, 0, 1920, 1080), game, speedRoom(0.5))).not.toBeNull()
  })
})
