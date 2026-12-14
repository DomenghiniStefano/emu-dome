<script setup lang="ts">
// One notification of X03 (#386, mockup A): its game's cover with the type's icon in a corner (a
// tile with the icon when it is about no game, or the game is not in this library), the title,
// when it happened and an unread dot, the game, the words, and its action in the row
// («Riprova», «Scegli», «Aggiorna»…). The game's cover colours smear faintly behind it; unread
// rows sit on a lighter ground. Choosing the words marks it read; × removes it.
// Controller: the words, the action and × are three stops of the list's nav scope.
import { computed, ref, watch, type Component } from 'vue'
import {
  AudioLines,
  BookOpen,
  CloudOff,
  Download,
  Gamepad2,
  GitCompareArrows,
  HardDrive,
  Library,
  MonitorX,
  RefreshCw,
  Settings,
  Smartphone,
  Sparkles,
  X,
} from '@lucide/vue'
import type { LibraryGame, Notification } from '@/emu'
import { useI18n } from '@/i18n/typed'
import { cn } from '@/design-system-legacy/lib/cn'
import { Button, ButtonSize, ButtonVariant } from '@/design-system-legacy/components/button'
import GameCover from '@/components/cover/GameCover.vue'
import { CoverSize } from '@/components/cover/variants'
import { coverColours } from '@/lib/ambient'
import { NoticeTone, type NoticeAction, type NoticeIcon, type NoticeView } from './notifications'
import { useDeviceLayout } from '@/composables/useDeviceLayout'
import { swipeOffset, swipeRemoves } from './swipe'

const props = defineProps<{
  n: Notification
  view: NoticeView
  when: string
  cover: LibraryGame | null
  action: NoticeAction | null
  /** Its action is running: the button turns. */
  busy: boolean
  first?: boolean
}>()
const emit = defineEmits<{ open: []; act: [NoticeAction]; remove: [] }>()
const { t } = useI18n()

const ICON: Record<NoticeIcon, Component> = {
  cloudOff: CloudOff,
  versions: GitCompareArrows,
  devices: Smartphone,
  library: Library,
  sync: RefreshCw,
  update: Download,
  news: Sparkles,
  audio: AudioLines,
  video: MonitorX,
  controller: Gamepad2,
  data: HardDrive,
}
const TONE: Record<NoticeTone, string> = {
  [NoticeTone.Accent]: 'text-accent',
  [NoticeTone.Warning]: 'text-warning',
  [NoticeTone.Danger]: 'text-danger',
  [NoticeTone.Faint]: 'text-ink-muted',
}
const ACTION_ICON: Record<NoticeAction, Component> = {
  retryPush: RefreshCw,
  chooseConflict: GitCompareArrows,
  update: Download,
  showLibrary: Library,
  readNews: BookOpen,
  audioSettings: Settings,
  videoSettings: Settings,
}

// The smear: the cover's colours, read once per game (ambient.ts caches them).
const smear = ref<string[] | null>(null)
watch(
  () => props.cover,
  async game => {
    smear.value = null
    if (!game) return
    const colours = await coverColours(game)
    if (props.cover === game) smear.value = colours
  },
  { immediate: true },
)
// The phone: a drag to the left deletes it (swipe.ts); a scroll up or down is the list's.
const layout = useDeviceLayout()
const from = ref<{ x: number; y: number } | null>(null)
const offset = ref(0)
function down(e: PointerEvent) {
  if (layout.touchDensity.value && e.pointerType === 'touch')
    from.value = { x: e.clientX, y: e.clientY }
}
function move(e: PointerEvent) {
  if (from.value) offset.value = swipeOffset(e.clientX - from.value.x, e.clientY - from.value.y)
}
function up(e: PointerEvent) {
  if (!from.value) return
  const gone = swipeRemoves(e.clientX - from.value.x, e.clientY - from.value.y)
  from.value = null
  offset.value = 0
  if (gone) emit('remove')
}
/** The browser took the gesture (a scroll): the row goes back, nothing deleted. */
function cancel() {
  from.value = null
  offset.value = 0
}

const rowStyle = computed(() => ({
  ...(smear.value ? { '--smear-1': smear.value[0], '--smear-2': smear.value[1] } : {}),
  ...(offset.value ? { transform: `translateX(${offset.value}px)` } : {}),
}))
</script>

<template>
  <div
    :class="
      cn(
        'relative flex touch-pan-y gap-12 rounded-card px-12 py-10',
        n.read ? 'bg-surface' : 'bg-surface-raised',
        smear && 'notice-smear',
      )
    "
    :style="rowStyle"
    @pointerdown="down"
    @pointermove="move"
    @pointerup="up"
    @pointercancel="cancel"
  >
    <div class="relative flex-none">
      <GameCover v-if="cover" :game="cover" :size="CoverSize.Row" :title="false" />
      <div
        v-else
        class="flex size-cover-row items-center justify-center rounded-control bg-surface-hover"
      >
        <component
          :is="ICON[view.icon]"
          :size="20"
          :stroke-width="1.75"
          :class="TONE[view.tone]"
          aria-hidden="true"
        />
      </div>
      <span
        v-if="cover"
        class="absolute -right-6 -bottom-6 flex size-20 items-center justify-center rounded-full border-strong border-surface bg-surface-hover"
      >
        <component
          :is="ICON[view.icon]"
          :size="12"
          :stroke-width="1.75"
          :class="TONE[view.tone]"
          aria-hidden="true"
        />
      </span>
    </div>

    <div class="flex min-w-0 flex-1 flex-col gap-4">
      <Button
        :variant="ButtonVariant.Result"
        :size="ButtonSize.Notice"
        :data-nav-initial="first ? '' : undefined"
        @click="emit('open')"
      >
        <span class="flex min-w-0 flex-1 flex-col gap-2">
          <span class="flex items-baseline gap-8">
            <span :class="cn('min-w-0 flex-1', n.read ? 'font-medium' : 'font-semibold')">
              {{ view.title }}
            </span>
            <span class="flex-none text-caption whitespace-nowrap text-ink-faint">{{ when }}</span>
            <span
              v-if="!n.read"
              class="size-8 flex-none self-center rounded-full bg-accent"
              role="img"
              :aria-label="t('notifications.unread')"
            ></span>
          </span>
          <span v-if="view.gameTitle" class="text-caption font-semibold text-ink-muted">
            {{ view.gameTitle }}
          </span>
          <span class="text-caption text-ink-muted">{{ view.text }}</span>
        </span>
      </Button>
      <Button
        v-if="action"
        :variant="ButtonVariant.Soft"
        :size="ButtonSize.Small"
        class="self-start"
        :icon="ACTION_ICON[action]"
        :loading="busy"
        @click="emit('act', action)"
      >
        {{ t(`notifications.action.${action}`) }}
      </Button>
    </div>

    <Button
      :variant="ButtonVariant.Ghost"
      :size="ButtonSize.IconSmall"
      class="flex-none self-start"
      :icon="X"
      :label="t('notifications.remove')"
      @click="emit('remove')"
    />
  </div>
</template>
