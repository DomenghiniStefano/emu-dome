import { describe, expect, it, vi } from 'vitest'
import { h } from 'vue'
import { FolderOpen } from '@lucide/vue'
import { dispatchNav } from '@/nav'
import { scope, useNavHarness } from '@/design-system/components/navHarness'
import { Button, ButtonEmphasis } from '@/design-system/components/button'
import EmptyState from './EmptyState.vue'
import { EmptyStateShape } from './variants'

useNavHarness()

describe('EmptyState', () => {
  it('its action is reached and pressed with the controller', async () => {
    const choose = vi.fn()
    await scope(() => [
      h(
        EmptyState,
        { title: 'Aggiungi i tuoi giochi', icon: FolderOpen, shape: EmptyStateShape.Framed },
        {
          actions: () =>
            h(Button, { emphasis: ButtonEmphasis.High, onClick: choose }, () => 'Scegli'),
        },
      ),
    ])
    dispatchNav('confirm')
    expect(choose).toHaveBeenCalledTimes(1)
  })

  it('compact: title and text only', async () => {
    const root = await scope(() => [
      h(
        EmptyState,
        {
          title: 'Nessun risultato',
          text: 'Prova con un’altra parola.',
          icon: FolderOpen,
          shape: EmptyStateShape.Compact,
        },
        { actions: () => h(Button, () => 'x') },
      ),
    ])
    expect(root.querySelector('svg')).toBeNull()
    expect(root.querySelector('button')).toBeNull()
  })
})
