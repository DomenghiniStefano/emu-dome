// @vitest-environment node
import { describe, expect, it } from 'vitest'
import type { CloudSaves } from '@/emu'
import { cloudSavesView } from './cloudSavesRow'

const when = (at: number) => `@${at}`
const saves = (s: Partial<CloudSaves>): CloudSaves => ({
  state: 'synced',
  at: null,
  device: null,
  ...s,
})

describe('cloudSavesView', () => {
  it('has no row without sync in this build or with the saves sync off', () => {
    expect(cloudSavesView(saves({ state: 'hidden', at: 5 }), when)).toBeNull()
  })

  it('says when the saves went up, and offers «Sincronizza ora»', () => {
    expect(cloudSavesView(saves({ state: 'synced', at: 5 }), when)).toEqual({
      tone: 'ok',
      title: { key: 'details.cloud.synced' },
      line: { key: 'details.cloud.sentAt', params: { when: '@5' } },
      action: 'sync',
    })
  })

  it('says the saves changed since the last push, and offers «Invia ora»', () => {
    expect(cloudSavesView(saves({ state: 'pending', at: 7 }), when)).toEqual({
      tone: 'warn',
      title: { key: 'details.cloud.pending' },
      line: { key: 'details.cloud.changedSince', params: { when: '@7' } },
      action: 'send',
    })
  })

  it('never says a time that is not there: waiting and never sent', () => {
    const view = cloudSavesView(saves({ state: 'pending', at: null }), when)
    expect(view?.line).toEqual({ key: 'details.cloud.notYet' })
    expect(view?.action).toBe('send')
  })

  it('names the other device of a conflict, and offers «Scegli»', () => {
    expect(cloudSavesView(saves({ state: 'conflict', device: 'Deck', at: 3 }), when)).toEqual({
      tone: 'warn',
      title: { key: 'details.cloud.conflict' },
      line: { key: 'details.cloud.conflictWith', params: { device: 'Deck' } },
      action: 'choose',
    })
    const unnamed = cloudSavesView(saves({ state: 'conflict', device: null }), when)
    expect(unnamed?.line).toEqual({ key: 'details.cloud.conflictUnnamed' })
  })

  it('signed out: never sent, and the way to Cloud to sign in', () => {
    expect(cloudSavesView(saves({ state: 'signedOut', at: 9 }), when)).toEqual({
      tone: 'quiet',
      title: { key: 'details.cloud.never' },
      line: { key: 'details.cloud.signIn' },
      action: 'cloud',
    })
  })

  it('signed in but never sent: «Invia ora»', () => {
    expect(cloudSavesView(saves({ state: 'never' }), when)).toEqual({
      tone: 'quiet',
      title: { key: 'details.cloud.never' },
      line: { key: 'details.cloud.notYet' },
      action: 'send',
    })
  })
})
