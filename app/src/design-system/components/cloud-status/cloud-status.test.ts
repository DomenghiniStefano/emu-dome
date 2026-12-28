import { describe, expect, it, vi } from 'vitest'
import { h } from 'vue'
import { dispatchNav } from '@/nav'
import { scope, useNavHarness } from '@/design-system/components/navHarness'
import CloudStatus from './CloudStatus.vue'
import { CloudState } from './variants'

useNavHarness()

describe('CloudStatus', () => {
  it('is named with its state, the app’s words when given, and opens on A', async () => {
    const open = vi.fn()
    const root = await scope(() => [
      h(CloudStatus, { state: CloudState.Ok, detail: 'synced today at 11:06', onClick: open }),
      h(CloudStatus, { state: CloudState.Attention }),
    ])
    const [first, second] = root.querySelectorAll<HTMLElement>('button')
    expect(first?.getAttribute('aria-label')).toBe('Cloud: synced today at 11:06')
    expect(second?.getAttribute('aria-label')).toBe('Cloud: to check')
    first?.focus()
    dispatchNav('confirm')
    expect(open).toHaveBeenCalledTimes(1)
  })

  it('TV’s label says the state and is never focused', async () => {
    const root = await scope(() => [h(CloudStatus, { state: CloudState.Offline })])
    const label = root.querySelector('span[data-state="offline"]')
    expect(label?.textContent).toBe('Cloud not reachable')
    expect(label?.querySelector('[tabindex], button')).toBeNull()
  })
})
