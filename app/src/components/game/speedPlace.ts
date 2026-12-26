// Where the speed Badge goes: never over the game's picture, but in the band the letterbox leaves
// free around it (the window minus what the quick menu or the touch controls keep clear). With
// the touch controls on screen only the band above the game counts: they may sit in any other, and
// the inset does not always say so (a layout that places the screens keeps none).
import type { GameRect } from './useGameRect'

/** What the Badge needs, in CSS px: its size and the HUD's edge around it. */
export interface SpeedRoom {
  edge: number
  width: number
  height: number
}

// shortcut: the Badge is not measured. `edge` is `--d-hud-edge`, `width` («16×») and `height` are
// control heights (`--size-control-touch` / `--size-control`, TV `-tv` / `-sm-tv`): a longer label
// or a new density needs them again.
export const speedRoom = (tvScale: number | null): SpeedRoom =>
  tvScale === null
    ? { edge: 16, width: 48, height: 32 }
    : { edge: 48 * tvScale, width: 72 * tvScale, height: 56 * tvScale }

/** The style of the box the Badge sits in: the band with the most room to spare (on a tie: left,
 * above, right, below), the Badge in its corner nearest the game's top left. Null: no band holds
 * it. `area` is what is not kept clear; `aboveOnly`: no band but the one above the game. */
export function speedPlace(area: GameRect, game: GameRect, room: SpeedRoom, aboveOnly = false) {
  const right = area.left + area.width
  const bottom = area.top + area.height
  const gameRight = game.left + game.width
  const gameBottom = game.top + game.height
  const needW = room.width + 2 * room.edge
  const needH = room.height + 2 * room.edge
  const band = (
    { left, top, width, height }: GameRect,
    spare: number,
    justify: 'flex-start' | 'flex-end',
    align: 'flex-start' | 'flex-end',
  ) => ({
    spare,
    fits: width >= needW && height >= needH,
    style: {
      left: `${left}px`,
      top: `${top}px`,
      width: `${width}px`,
      height: `${height}px`,
      justifyContent: justify,
      alignItems: align,
    },
  })
  const leftW = game.left - area.left
  const aboveH = game.top - area.top
  const rightW = right - gameRight
  const belowH = bottom - gameBottom
  const beside = { top: game.top, height: bottom - game.top }
  const along = { left: game.left, width: right - game.left }
  const above = band(
    { ...along, top: area.top, height: aboveH },
    aboveH - needH,
    'flex-start',
    'flex-end',
  )
  const bands = [
    band({ ...beside, left: area.left, width: leftW }, leftW - needW, 'flex-end', 'flex-start'),
    above,
    band({ ...beside, left: gameRight, width: rightW }, rightW - needW, 'flex-start', 'flex-start'),
    band({ ...along, top: gameBottom, height: belowH }, belowH - needH, 'flex-start', 'flex-start'),
  ]
  const [best] = (aboveOnly ? [above] : bands).filter(b => b.fits).sort((a, b) => b.spare - a.spare)
  return best?.style ?? null
}
