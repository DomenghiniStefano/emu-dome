// The Kit page's fake games (Ridisegno 09): the Kit cards' own invented titles and colours, and
// pictures drawn here in code (abstract shapes, a pixel icon). Never a real game's name, art or logo.

export interface SampleGame {
  title: string
  color: string
  short: string
  console: string
}

export const GAMES: SampleGame[] = [
  { title: 'Pocket Quest Advance', color: '#3d4a6d', short: 'GBA', console: 'Game Boy Advance' },
  { title: 'Dual Screen Tales', color: '#5b3c6b', short: 'DS', console: 'Nintendo DS' },
  { title: 'Mountain Ranger 3D', color: '#3a3a6a', short: '3DS', console: 'Nintendo 3DS' },
  {
    title:
      'The Extraordinarily Long Adventures of Captain Pixel and the Kingdom of Forgotten Cartridges',
    color: '#3f6d52',
    short: 'GB',
    console: 'Game Boy',
  },
  { title: 'Colour Runner DX', color: '#6b4239', short: 'GBC', console: 'Game Boy Color' },
  { title: 'Starlight Harbor', color: '#2f5a6b', short: 'GBA', console: 'Game Boy Advance' },
]

/** The five colours of the Kit's generated covers, with their initials' titles. */
export const MARKS = [
  { title: 'Pocket Quest', color: '#2f5d8a' },
  { title: 'Dual Screen', color: '#6e3d8f' },
  { title: 'Sky Pilot', color: '#1f6f78' },
  { title: 'Crystal Run', color: '#b0552f' },
  { title: 'Tiny Blocks', color: '#2f7d4a' },
]

const uri = (svg: string) => `data:image/svg+xml,${encodeURIComponent(svg)}`

/** An abstract picture: a sky, two hills and a sun, in two colours (a user's cover, a moment). */
export const art = (sky: string, hill: string, w = 160, h = 200) =>
  uri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="${sky}"/><circle cx="${w * 0.7}" cy="${h * 0.3}" r="${h * 0.12}" fill="#f2d16b"/><path d="M0 ${h * 0.75} Q${w * 0.3} ${h * 0.45} ${w * 0.6} ${h * 0.7} T${w} ${h * 0.6} V${h} H0Z" fill="${hill}"/></svg>`,
  )

/** A 16 × 16 pixel icon, as a ROM carries one (a small house). */
export const pixelIcon = uri(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" shape-rendering="crispEdges"><path d="M8 2 2 8h2v6h8V8h2z" fill="#f2efe9"/><path d="M7 10h2v4H7z" fill="#6b4239"/></svg>`,
)
