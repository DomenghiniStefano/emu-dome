// «Sincronizza da solo»: the moments that are on, in order, a choice with its value, and Wi-Fi as
// a condition apart.
import { describe, expect, it } from 'vitest'
import { syncSummary } from './syncSummary'

describe('syncSummary', () => {
  it('lists the moments on in their order, a choice with its value, Wi-Fi apart', () => {
    expect(
      syncSummary([
        { key: 'cloud.spull', value: true },
        { key: 'cloud.spush', value: false },
        { key: 'cloud.speriod', value: '10min' },
        { key: 'cloud.sbg', value: true },
        { key: 'cloud.swifi', value: true },
      ]),
    ).toEqual({
      moments: [
        { key: 'cloud.spull' },
        { key: 'cloud.speriod', option: '10min' },
        { key: 'cloud.sbg' },
      ],
      wifiOnly: true,
    })
  })

  it('leaves out a choice set to «No» and a row not read yet', () => {
    expect(
      syncSummary([
        { key: 'cloud.speriod', value: 'off' },
        { key: 'cloud.sstart', value: undefined },
        { key: 'cloud.swifi', value: false },
      ]),
    ).toEqual({ moments: [], wifiOnly: false })
  })
})
