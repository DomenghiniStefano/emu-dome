<script setup lang="ts">
// X03's arriving notifications (#386; Ridisegno 27, composed as X06's floating Banner, frame
// r13-x06): a notification that arrives while the app runs shows for a moment, like a message. A
// Kit Banner, on a computer top right under the bar, on the phone at the top, in TV top right in
// the safe area: the type's icon and the Banner's tone from the notice's (noticeIcons.ts), the
// title, the game and the words, its action and «Più tardi», then «ora» and a bar counting its
// time down (6 s). The pointer on it stops the time; «Più tardi» puts it away (it stays in the
// bell's list). At most two at once, then «+N nel centro notifiche» (banners.ts). In game one line
// handed to the app's Snackbars (useToasts, ToastStack: the one host over the game, so a notice and
// a toast never draw on each other; no action, 3 s, top centre; none in streamer mode).
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Clock } from '@lucide/vue'
import { emu, type Notification } from '@/emu'
import { useListeners } from '@/composables/useListeners'
import { ignore, report } from '@/lib/errors'
import { systemNotice } from './systemNotice'
import { useI18n } from '@/i18n/typed'
import { uiMode } from '@/composables/useUiMode'
import { streamerMode } from '@/lib/streamerMode'
import { useToasts } from '@/composables/useToasts'
import { Banner } from '@/design-system/components/banner'
import { Button, ButtonEmphasis, ButtonSize } from '@/design-system/components/button'
import { Progress } from '@/design-system/components/progress'
import { arrive, bannerMs, dismiss, shownBanners, type BannerState } from './banners'
import { NOTICE_ACTION_ICON, NOTICE_BANNER_TONE, NOTICE_ICON } from './noticeIcons'
import { NOTICE_BANNERS, NOTICE_TIMER, NOTICE_TIMER_BAR } from './variants'
import type { NoticeAction } from './notifications'
import { useNoticeRows } from './useNoticeRows'
import { useNotifications } from './useNotifications'

const props = defineProps<{ inGame?: boolean }>()
const { t } = useI18n()
const { list, loaded } = useNotifications()
const rows = useNoticeRows()

// The first list (read at start) raises nothing; every later change may bring new ones.
const state = ref<BannerState | null>(null)
const mounted = Date.now()
watch([list, loaded], ([l, ready]) => {
  if (!ready) return
  const before = new Set(state.value?.queue ?? [])
  state.value = arrive(state.value, l, mounted)
  // EmuDome not in front: each one that just arrived is a system notification too (#386 part 2).
  if (!document.hasFocus()) {
    for (const id of state.value.queue.filter(id => !before.has(id))) toast(id)
  }
})

function toast(id: number) {
  const n = list.value.find(x => x.id === id)
  if (!n) return
  const r = rows.rowOf(n)
  const notice = systemNotice(n, r.view, r.action, a => t(`notifications.action.${a}`))
  // A system notification not shown is only logged by Rust; the banner and the bell still have it.
  if (notice) ignore(emu.notifications.toast(notice), 'system notification of a notice')
}

// Its system notification pressed: the shell carries out its action as the bell's row does (in
// game the press is taken and dropped: EmuDome only comes to the front). The press is
// taken from Rust once the list is loaded, at its event and when the list or the listener is
// ready (a tap that started the app came before both, #390); taken once, so never acted on twice.
async function takePressed() {
  const p = await emu.notifications.takePressed()
  if (!p || props.inGame) return
  const n = list.value.find(x => x.id === p.id)
  if (!n) return
  const action = rows.rowOf(n).action
  if (p.action && action === p.action) await rows.act(n, action)
  else await rows.open(n)
}
const takeWhenLoaded = () => {
  if (loaded.value) report(takePressed())
}
watch(loaded, takeWhenLoaded)
const listeners = useListeners()
onMounted(() => {
  report(listeners.add(emu.notifications.onPressed(takeWhenLoaded)).then(takeWhenLoaded))
})

const shown = computed(() => (state.value ? shownBanners(state.value) : { ids: [], more: 0 }))
const quiet = computed(() => !!props.inGame && streamerMode.value)
const banners = computed(() =>
  shown.value.ids.flatMap(id => {
    const n = list.value.find(x => x.id === id)
    if (!n) return []
    const r = rows.rowOf(n)
    return [{ ...r, action: props.inGame ? null : r.action }]
  }),
)

// Each banner's time, from when it shows; stopped while the pointer is on it.
const started = new Map<number, number>()
const held = ref<number | null>(null)
const now = ref(Date.now())
function step() {
  now.value = Date.now()
  const ms = bannerMs(!!props.inGame)
  for (const id of shown.value.ids) {
    if (!started.has(id)) started.set(id, now.value)
    if (held.value !== id && now.value - (started.get(id) ?? now.value) >= ms) put(id)
  }
}
/** The share of its time left, for its bar (full while the pointer holds it). */
const left = (id: number) => {
  if (held.value === id) return 100
  const ms = bannerMs(!!props.inGame)
  return Math.max(0, 100 - ((now.value - (started.get(id) ?? now.value)) / ms) * 100)
}
// The clock runs only while a banner shows.
let tick: number | null = null
watch(
  () => shown.value.ids.length > 0,
  showing => {
    if (showing && tick === null) {
      step()
      tick = window.setInterval(step, 100)
    } else if (!showing && tick !== null) {
      window.clearInterval(tick)
      tick = null
    }
  },
  { immediate: true },
)
onBeforeUnmount(() => {
  if (tick !== null) window.clearInterval(tick)
})

function put(id: number) {
  started.delete(id)
  if (state.value) state.value = dismiss(state.value, id)
}
function hold(id: number) {
  held.value = id
}
function release(id: number) {
  held.value = null
  // A fresh time once the pointer leaves.
  started.set(id, Date.now())
}

async function act(n: Notification, action: NoticeAction) {
  put(n.id)
  await rows.act(n, action)
}

/** In game, one line: the game (or the title), then the title (or the words). */
const line = (b: (typeof banners.value)[number]) =>
  b.view.gameTitle ? `${b.view.gameTitle} · ${b.view.title}` : `${b.view.title} · ${b.view.text}`
// In game each one that shows is handed once to the app's Snackbars (a system event: Kit
// «Snackbar», «Durata e coda»); in streamer mode none.
const toasts = useToasts()
const told = new Set<number>()
watch(
  banners,
  list => {
    if (!props.inGame || quiet.value) return
    for (const b of list) {
      if (told.has(b.n.id)) continue
      told.add(b.n.id)
      toasts.notify(line(b), { system: true })
    }
  },
  { immediate: true },
)
</script>

<template>
  <!-- In game nothing of its own: the line goes to the app's Snackbars (ToastStack). -->
  <div v-if="!inGame && banners.length" :class="NOTICE_BANNERS">
    <Banner
      v-for="b in banners"
      :key="b.n.id"
      :title="b.view.title"
      :tone="NOTICE_BANNER_TONE[b.view.tone]"
      :icon="NOTICE_ICON[b.view.icon]"
      @pointerenter="hold(b.n.id)"
      @pointerleave="release(b.n.id)"
    >
      {{ b.view.gameTitle ? `${b.view.gameTitle} · ${b.view.text}` : b.view.text }}
      <template #actions>
        <Button
          v-if="b.action"
          :size="ButtonSize.Small"
          :icon="NOTICE_ACTION_ICON[b.action]"
          @click="act(b.n, b.action)"
          >{{ t(`notifications.action.${b.action}`) }}</Button
        >
        <Button
          :emphasis="ButtonEmphasis.Low"
          :size="ButtonSize.Small"
          :icon="Clock"
          @click="put(b.n.id)"
          >{{ t('notifications.later') }}</Button
        >
      </template>
      <template #foot>
        <span :class="NOTICE_TIMER">
          <span>{{ t('notifications.now') }}</span>
          <Progress
            :value="left(b.n.id)"
            :aria-label="t('notifications.timeLeft')"
            :class="NOTICE_TIMER_BAR"
          />
        </span>
      </template>
    </Banner>
    <!-- TV has no notification centre (package DS.md §4): the count alone there. -->
    <Banner
      v-if="shown.more"
      :title="t(uiMode.tv ? 'notifications.moreTv' : 'notifications.more', { n: shown.more })"
    />
  </div>
</template>
