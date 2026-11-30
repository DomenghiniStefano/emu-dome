// How a game file's action and a sync the user started say their end: done, or stopped by the X
// (the backend answers a stopped one like one that ended).
import { describe, expect, it, vi } from 'vitest'
import type { CloudGame, GameId } from '@/emu'
import { actionEnd } from './useGameFileActions'
import { saySync, stopAsk } from './useCloudSync'

vi.mock('@/emu', () => ({ emu: { cloud: {} } }))
vi.mock('@/lib/errors', () => ({ reportError: vi.fn() }))

const row = (over: Partial<CloudGame>): CloudGame => ({
  id: 'gba:01' as GameId,
  title: 'A',
  console: 'gba',
  size: 1,
  state: 'both',
  here: true,
  onDrive: true,
  savesOnDrive: false,
  devices: [],
  ...over,
})

describe('actionEnd', () => {
  it('says done when the answer shows the change, stopped when the row came back as it was', () => {
    expect(actionEnd('upload', row({ onDrive: true }))).toBe('done')
    expect(actionEnd('upload', row({ onDrive: false }))).toBe('stopped')
    expect(actionEnd('download', row({ here: true }))).toBe('done')
    expect(actionEnd('download', row({ here: false }))).toBe('stopped')
    expect(actionEnd('remove', null)).toBe('done')
    expect(actionEnd('remove', row({ onDrive: false }))).toBe('done')
    expect(actionEnd('remove', row({ onDrive: true }))).toBe('stopped')
  })
})

describe('saySync', () => {
  it('says done, or stopped when the X was pressed while it ran, and nothing on a failure', async () => {
    const said: string[] = []
    await saySync(
      async () => {},
      end => said.push(end),
    )
    await saySync(
      async () => stopAsk(),
      end => said.push(end),
    )
    await saySync(
      async () => {
        throw new Error('offline')
      },
      end => said.push(end),
    )
    // The X of an earlier sync does not make the next one «stopped».
    await saySync(
      async () => {},
      end => said.push(end),
    )
    expect(said).toEqual(['done', 'stopped', 'done'])
  })
})
