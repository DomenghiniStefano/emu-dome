import { describe, expect, it, vi } from 'vitest'
import type { CloudGame, LibraryGame } from '@/emu'
import { driveOnly, driveTile } from './driveGames'

vi.mock('@/emu', () => ({ emu: {}, AUTO_SLOT: 0, isAutoSlot: (s: number) => s === 0 }))

const row = (title: string, over: Partial<CloudGame> = {}): CloudGame => ({
  id: `gba:${title}` as CloudGame['id'],
  title,
  console: 'gba',
  size: 1,
  state: 'driveOnly',
  here: false,
  onDrive: true,
  savesOnDrive: false,
  devices: [],
  ...over,
})
const own = (title: string, available: boolean) =>
  ({ id: `gba:${title}`, title, available, favourite: true }) as LibraryGame

describe('the games only on Google Drive', () => {
  it('lists those not on this device, by title, a library entry without its file among them', () => {
    const games = [row('Zed'), row('Coral'), row('Here', { here: true }), row('Gone')]
    const library = [own('Here', true), own('Gone', false)]
    expect(driveOnly(games, library).map(g => g.title)).toEqual(['Coral', 'Gone', 'Zed'])
  })

  it('leaves out a game the library has again (downloaded since the list was read)', () => {
    expect(driveOnly([row('Coral')], [own('Coral', true)])).toEqual([])
  })

  it('a tile keeps the library entry, else is a never played game', () => {
    expect(driveTile(row('A'), own('A', false))).toMatchObject({ favourite: true, available: true })
    expect(driveTile(row('B'), undefined)).toMatchObject({ lastPlayed: null, available: true })
  })
})
