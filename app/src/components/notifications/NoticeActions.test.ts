// X03's head (Ridisegno 2 · 14, frames a13-011 … a13-014): check-check marks every one read and says how
// many (unavailable, with its reason, with nothing unread); «…» on the phone is a sheet titled
// «Notifiche» with «Delete the read ones» (at once, then how many; unavailable with its reason
// when none is read) and «Delete all…», which closes the sheet and asks first in a basic Dialog:
// cancelled nothing goes and the focus is back on «…», confirmed every one goes. Nothing at all:
// no actions.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { computed, defineComponent, h, nextTick, ref } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { i18n } from '@/i18n'
import { createToasts, provideToasts } from '@/composables/useToasts'
import { track, useNavHarness } from '@/design-system/components/navHarness'
import NoticeActions from './NoticeActions.vue'
import type { useNoticeRows } from './useNoticeRows'

vi.mock('@/emu', () => ({ emu: {} }))

useNavHarness()

afterEach(() => {
  delete document.documentElement.dataset.density
})

async function head(all: number, unread: number) {
  const counts = ref({ all, todo: 0, unread })
  const markAllRead = vi.fn(async () => true)
  const clearRead = vi.fn(async () => true)
  const clearAll = vi.fn(async () => true)
  const rows = {
    counts: computed(() => counts.value),
    markAllRead,
    clearRead,
    clearAll,
  } as unknown as ReturnType<typeof useNoticeRows>
  const toasts = createToasts()
  const w = track(
    mount(
      defineComponent({
        setup() {
          provideToasts(toasts)
          return () => h(NoticeActions, { rows })
        },
      }),
      { global: { plugins: [i18n] }, attachTo: document.body },
    ),
  )
  await nextTick()
  const said = () => toasts.list.value.map(t => t.text)
  return { w, counts, markAllRead, clearRead, clearAll, said }
}

const settle = async () => {
  await flushPromises()
  for (let i = 0; i < 6; i++) await nextTick()
}
const button = (name: string) =>
  [...document.querySelectorAll<HTMLElement>('button')].find(
    b => b.getAttribute('aria-label') === name || b.textContent?.trim() === name,
  )

describe('NoticeActions', () => {
  it('check-check marks every one read and says how many', async () => {
    const { markAllRead, said } = await head(3, 2)
    button('Mark all as read')?.click()
    await settle()
    expect(markAllRead).toHaveBeenCalledTimes(1)
    expect(said()).toEqual(['2 notifications marked as read'])
  })

  it('check-check with nothing unread: unavailable, its reason tied to it, a press does nothing', async () => {
    const { markAllRead, said } = await head(3, 0)
    const b = button('Mark all as read')
    expect(b?.getAttribute('aria-disabled')).toBe('true')
    const why = document.getElementById(b?.getAttribute('aria-describedby') ?? '')
    expect(why?.textContent).toBe('No unread notifications')
    b?.click()
    await settle()
    expect(markAllRead).not.toHaveBeenCalled()
    expect(said()).toEqual([])
  })

  it('no notification at all: no actions', async () => {
    const { w } = await head(0, 0)
    expect(w.findAll('button')).toHaveLength(0)
  })

  it('phone: «…» opens the sheet «Notifications»; «Delete the read ones» runs at once and says how many', async () => {
    document.documentElement.dataset.density = 'touch'
    const { clearRead, said } = await head(3, 1)
    button('More actions on the notifications')?.click()
    await settle()
    const sheet = document.querySelector('[role="dialog"]')
    expect(sheet?.textContent).toContain('Notifications')
    button('Delete the read ones')?.click()
    await settle()
    expect(clearRead).toHaveBeenCalledTimes(1)
    expect(said()).toEqual(['2 notifications deleted'])
    expect(document.querySelector('[role="menu"]')).toBeNull()
  })

  it('phone: none read, «Delete the read ones» is unavailable and says why', async () => {
    document.documentElement.dataset.density = 'touch'
    const { clearRead } = await head(2, 2)
    button('More actions on the notifications')?.click()
    await settle()
    const item = [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')][0]
    expect(item?.getAttribute('aria-disabled')).toBe('true')
    expect(item?.textContent).toContain('No notification read')
    item?.click()
    await settle()
    expect(clearRead).not.toHaveBeenCalled()
  })

  it('«Delete all…»: the sheet closes, the question asks; cancelled, nothing goes and «…» has the focus', async () => {
    document.documentElement.dataset.density = 'touch'
    const { clearAll } = await head(3, 2)
    const more = button('More actions on the notifications')
    more?.focus()
    more?.click()
    await settle()
    button('Delete all…')?.click()
    await settle()
    expect(document.querySelector('[role="menu"]')).toBeNull()
    const ask = document.querySelector('[role="alertdialog"]')
    expect(ask?.textContent).toContain('Delete all notifications?')
    expect(ask?.textContent).toContain('You also delete the 2 unread ones.')
    button('Cancel')?.click()
    await settle()
    expect(clearAll).not.toHaveBeenCalled()
    expect(document.querySelector('[role="alertdialog"]')).toBeNull()
    expect(document.activeElement).toBe(button('More actions on the notifications'))
  })

  it('«Delete all…» confirmed: every one goes, no Snackbar (the empty state says it)', async () => {
    document.documentElement.dataset.density = 'touch'
    const { clearAll, said } = await head(3, 0)
    button('More actions on the notifications')?.click()
    await settle()
    button('Delete all…')?.click()
    await settle()
    const ask = document.querySelector('[role="alertdialog"]')
    expect(ask?.textContent).not.toContain('unread')
    ;[...(ask?.querySelectorAll<HTMLElement>('button') ?? [])]
      .find(b => b.textContent?.trim() === 'Delete all')
      ?.click()
    await settle()
    expect(clearAll).toHaveBeenCalledTimes(1)
    expect(said()).toEqual([])
  })

  it('check-check turns while it works: a second press sends nothing, one Snackbar', async () => {
    const { markAllRead, said } = await head(3, 2)
    let answer!: (ok: boolean) => void
    markAllRead.mockImplementationOnce(() => new Promise<boolean>(r => (answer = r)))
    button('Mark all as read')?.click()
    await settle()
    expect(button('Mark all as read')?.getAttribute('aria-busy')).toBe('true')
    button('Mark all as read')?.click()
    answer(true)
    await settle()
    expect(markAllRead).toHaveBeenCalledTimes(1)
    expect(said()).toEqual(['2 notifications marked as read'])
  })

  it('«Delete the read ones» failed: a notice arriving later does not move the focus', async () => {
    document.documentElement.dataset.density = 'touch'
    const { w, counts, clearRead } = await head(3, 1)
    clearRead.mockImplementationOnce(async () => false)
    button('More actions on the notifications')?.click()
    await settle()
    button('Delete the read ones')?.click()
    await settle()
    ;(document.activeElement as HTMLElement | null)?.blur()
    counts.value = { all: 4, todo: 0, unread: 2 }
    await settle()
    expect(w.findComponent(NoticeActions).emitted('changed')).toBeUndefined()
  })
})
