import { describe, expect, it, vi } from 'vitest'
import { h } from 'vue'
import { FolderOpen } from '@lucide/vue'
import { dispatchNav } from '@/nav'
import { scope, useNavHarness } from '@/design-system/components/navHarness'
import { Button, ButtonEmphasis } from '@/design-system/components/button'
import EmptyState from './EmptyState.vue'
import { ILLO_SCENES } from './illoScenes'
import { EmptyStateShape, IlloScene, IlloSize } from './variants'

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

  it('compact: no icon, but its actions stay (DS.md §4: a03-102)', async () => {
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
    expect(root.querySelector('button')).not.toBeNull()
    expect(root.querySelector('.ed-empty')?.classList.contains('ed-empty--compact')).toBe(true)
  })

  it('an illustration in place of the icon: the scene, its size, still, hidden from readers', async () => {
    const root = await scope(() => [
      h(EmptyState, {
        title: 'Nessun salvataggio',
        illo: IlloScene.Saves,
        illoSize: IlloSize.Xl,
        icon: FolderOpen,
        still: true,
        shape: EmptyStateShape.Framed,
        dropping: true,
      }),
    ])
    const illo = root.querySelector('[data-slot=ed-illo]')!
    expect([...illo.classList]).toEqual([
      'ed-illo',
      'ed-illo--saves',
      'is-live',
      'ed-illo--xl',
      'is-still',
    ])
    expect(illo.getAttribute('aria-hidden')).toBe('true')
    expect(illo.querySelector('.ed-domi')).not.toBeNull()
    expect(root.querySelector('[data-slot=ed-empty__icon]')).toBeNull()
    expect(root.querySelector('.ed-empty')?.classList.contains('is-drop')).toBe(true)
  })

  it('in the compact shape the illustration keeps 4 below it (one root: the class reaches it)', async () => {
    const root = await scope(() => [
      h(EmptyState, {
        title: 'Nessun trucco',
        illo: IlloScene.Cheats,
        shape: EmptyStateShape.Compact,
      }),
    ])
    expect(root.querySelector('[data-slot=ed-illo]')?.classList.contains('mb-1')).toBe(true)
  })

  it('every scene has its markup, with Domì in it', () => {
    for (const scene of Object.values(IlloScene)) expect(ILLO_SCENES[scene]).toContain('ed-domi')
  })

  it('the list sits before the actions', async () => {
    const root = await scope(() => [
      h(
        EmptyState,
        { title: 'Nessun gioco su Drive' },
        { list: () => h('ul', 'list'), actions: () => h(Button, () => 'Scegli') },
      ),
    ])
    const order = [...root.querySelector('.ed-empty')!.children].map(e =>
      e.getAttribute('data-slot'),
    )
    expect(order).toEqual(['ed-empty__title', 'ed-empty__list', 'ed-empty__actions'])
  })
})
