<script setup lang="ts">
// X03's arriving notifications (#386, mockup A «notifica in arrivo»): a notification that arrives
// while the app runs shows for a moment, like a message. On a computer top right under the bar,
// on the phone at the top; with its game's cover or the type's icon, the title, the game, the
// words, its action and «Più tardi», and a bar counting its time down (6 s). The pointer on it
// stops the time; × or «Più tardi» puts it away (it stays in the bell's list). At most two at
// once, then «+N nel centro notifiche» (banners.ts). In game one line, no actions, 3 s, at the top
// centre, never over the game's middle; none over a game in streamer mode.
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { X } from '@lucide/vue'
import { emu, type Notification } from '@/emu'
import { useListeners } from '@/composables/useListeners'
import { ignore, report } from '@/lib/errors'
import { systemNotice } from './systemNotice'
import { useI18n } from '@/i18n/typed'
import { streamerMode } from '@/lib/streamerMode'
import { cn } from '@/design-system-legacy/lib/cn'
import { Button, ButtonSize, ButtonVariant } from '@/design-system-legacy/components/button'
import { Progress } from '@/design-system-legacy/components/progress'
import GameCover from '@/components/cover/GameCover.vue'
import { CoverSize } from '@/components/cover/variants'
import { arrive, bannerMs, dismiss, shownBanners, type BannerState } from './banners'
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
// game nothing is carried out: EmuDome only comes to the front, the bell keeps it).
const listeners = useListeners()
onMounted(() => {
  if (props.inGame) return
  report(
    listeners.add(
      emu.notifications.onPressed(p => {
        const n = list.value.find(x => x.id === p.id)
        if (!n) return
        const action = rows.rowOf(n).action
        if (p.action && action === p.action) report(rows.act(n, action))
        else report(rows.open(n))
      }),
    ),
  )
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

const left = (id: number) => {
  const ms = bannerMs(!!props.inGame)
  return Math.max(0, 100 - ((now.value - (started.get(id) ?? now.value)) / ms) * 100)
}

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

const stackClass = computed(() =>
  props.inGame
    ? 'top-legacy-12 left-1/2 -translate-x-1/2 items-center'
    : 'top-legacy-titlebar right-legacy-12 items-end touch:top-legacy-safe-top touch:right-legacy-0 touch:left-legacy-0 touch:px-legacy-8',
)
</script>

<template>
  <div
    v-if="!quiet && banners.length"
    :class="cn('pointer-events-none fixed z-legacy-toast flex flex-col gap-legacy-8', stackClass)"
    aria-live="polite"
  >
    <template v-if="inGame">
      <div
        v-for="b in banners"
        :key="b.n.id"
        class="legacy-glass-thick flex max-w-legacy-toast min-h-legacy-control-lg items-center gap-legacy-8 rounded-legacy-card px-legacy-10 text-legacy-caption"
      >
        <span class="font-legacy-semibold">{{ b.view.gameTitle ?? b.view.title }}</span>
        <span class="text-legacy-ink-muted">{{
          b.view.gameTitle ? b.view.title : b.view.text
        }}</span>
      </div>
    </template>
    <template v-else>
      <div
        v-for="b in banners"
        :key="b.n.id"
        class="legacy-glass-thick pointer-events-auto flex w-legacy-notifications max-w-full flex-col gap-legacy-8 rounded-legacy-panel px-legacy-12 pt-legacy-10 pb-legacy-6 touch:w-full"
        role="status"
        @pointerenter="hold(b.n.id)"
        @pointerleave="release(b.n.id)"
      >
        <div class="flex gap-legacy-12">
          <GameCover
            v-if="b.cover"
            :game="b.cover"
            :size="CoverSize.Row"
            :title="false"
            class="flex-none"
          />
          <div class="flex min-w-legacy-0 flex-1 flex-col gap-legacy-2">
            <span class="flex items-baseline gap-legacy-8">
              <span class="min-w-legacy-0 flex-1 font-legacy-semibold">{{ b.view.title }}</span>
              <span class="flex-none text-legacy-caption text-legacy-ink-faint">{{
                t('notifications.now')
              }}</span>
            </span>
            <span
              v-if="b.view.gameTitle"
              class="text-legacy-caption font-legacy-semibold text-legacy-ink-muted"
            >
              {{ b.view.gameTitle }}
            </span>
            <span class="text-legacy-caption text-legacy-ink-muted">{{ b.view.text }}</span>
          </div>
          <Button
            :variant="ButtonVariant.Ghost"
            :size="ButtonSize.IconSmall"
            class="flex-none self-start"
            :icon="X"
            :label="t('notifications.later')"
            @click="put(b.n.id)"
          />
        </div>
        <div v-if="b.action" class="flex gap-legacy-8">
          <Button
            :variant="ButtonVariant.Soft"
            :size="ButtonSize.Small"
            @click="act(b.n, b.action)"
          >
            {{ t(`notifications.action.${b.action}`) }}
          </Button>
          <Button :variant="ButtonVariant.Ghost" :size="ButtonSize.Small" @click="put(b.n.id)">
            {{ t('notifications.later') }}
          </Button>
        </div>
        <Progress :value="left(b.n.id)" :label="t('notifications.timeLeft')" />
      </div>
      <span
        v-if="shown.more"
        class="legacy-glass-thick rounded-legacy-card px-legacy-10 py-legacy-4 text-legacy-caption"
      >
        {{ t('notifications.more', { n: shown.more }) }}
      </span>
    </template>
  </div>
</template>
