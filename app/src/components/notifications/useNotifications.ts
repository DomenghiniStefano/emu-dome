// X03: the notifications the bell shows (`list`; `all` has «Attività»'s lines too), kept in step
// with Rust (`notifications://changed` sends the whole list after every change), the ways to read
// them and to remove them (#386). A failure reaches the user (useErrorSink); an answer older than
// the latest event or load is dropped (rule 7).
import { computed, onMounted, ref } from 'vue'
import { emu, type Notification } from '@/emu'
import { useListeners } from '@/composables/useListeners'
import { useErrorSink } from '@/composables/useToasts'
import { latest } from '@/lib/latest'
import { isHistory, unreadCount } from './notifications'

export function useNotifications() {
  const failWith = useErrorSink()
  const listeners = useListeners()
  const all = ref<Notification[]>([])
  const list = computed(() => all.value.filter(n => !isHistory(n)))
  /** The first list came (read, failed or sent by an event): what is there now is not new. */
  const loaded = ref(false)
  const loads = latest()

  async function load() {
    const fresh = loads.next()
    try {
      const answer = await emu.notifications.list()
      if (fresh()) all.value = answer
    } catch (e) {
      if (fresh()) failWith(e)
    } finally {
      loaded.value = true
    }
  }

  onMounted(async () => {
    try {
      await listeners.add(
        emu.notifications.onChanged(l => {
          // Newer than any list still on its way.
          loads.next()
          all.value = l
          loaded.value = true
        }),
      )
    } catch (e) {
      failWith(e)
    }
    await load()
  })

  async function markRead(id: number) {
    try {
      await emu.notifications.markRead(id)
    } catch (e) {
      failWith(e)
    }
  }

  /** True once done; a failure reaches the user and answers false. */
  async function markAllRead(): Promise<boolean> {
    try {
      await emu.notifications.markAllRead()
      return true
    } catch (e) {
      failWith(e)
      return false
    }
  }

  async function remove(ids: number[]) {
    try {
      await emu.notifications.remove(ids)
    } catch (e) {
      failWith(e)
    }
  }

  /** True once done; a failure reaches the user and answers false. */
  async function clearRead(): Promise<boolean> {
    try {
      await emu.notifications.clearRead()
      return true
    } catch (e) {
      failWith(e)
      return false
    }
  }

  /** True once done; a failure reaches the user and answers false. */
  async function clearAll(): Promise<boolean> {
    try {
      await emu.notifications.clearAll()
      return true
    } catch (e) {
      failWith(e)
      return false
    }
  }

  return {
    list,
    all,
    loaded,
    unread: computed(() => unreadCount(list.value)),
    markRead,
    markAllRead,
    remove,
    clearRead,
    clearAll,
  }
}
