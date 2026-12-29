// @vitest-environment node
import { describe, expect, it } from 'vitest'
import {
  drawnByPage,
  isCloudPage,
  LOCAL_JUMPS,
  ROUTE_SUBPAGES,
  subpageForRow,
} from './settingsSubpages'

describe('settingsSubpages', () => {
  it('opens the Cloud subpage that holds a found row, the page itself for the account', () => {
    expect(subpageForRow('cloud.sgames')).toBe('games')
    expect(subpageForRow('cloud.ssaves')).toBe('sync')
    expect(subpageForRow('cloud.swifi')).toBe('sync')
    expect(subpageForRow('cloud.acct')).toBeNull()
    expect(subpageForRow('cloud.space')).toBeNull()
    expect(subpageForRow('saves.slots')).toBeNull()
  })
  it('maps the route and the rows’ jumps onto the subpages', () => {
    expect(ROUTE_SUBPAGES.cloudGames).toBe('games')
    expect(ROUTE_SUBPAGES.importSave).toBe('importSave')
    expect(LOCAL_JUMPS.importSave).toEqual({ page: 'saves', sub: 'importSave' })
    expect(LOCAL_JUMPS.cloudGames).toEqual({ page: 'cloud', sub: 'games' })
    expect(LOCAL_JUMPS.remapPad).toBeUndefined()
    expect(isCloudPage('sync')).toBe(true)
    expect(isCloudPage('allSaves')).toBe(false)
  })
  it('leaves out only the rows Salvataggi’s own page draws', () => {
    expect(drawnByPage('saves', 'manage')).toBe(true)
    expect(drawnByPage('saves', 'settings')).toBe(false)
    expect(drawnByPage('video', 'manage')).toBe(false)
  })
})
