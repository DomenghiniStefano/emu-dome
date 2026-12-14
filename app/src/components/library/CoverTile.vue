<script setup lang="ts">
// One game of the grid (#59 item 2): a click on the cover opens its details (L04), as does a
// right click; with the pointer over it or the focus in it, a ring, «Gioca» (starts the game)
// and «…» (CoverMenu: rename, favourite, hide, separate from the group or back in it). A game that is not reachable (E01) is shown faded and
// not launchable.
//
// The cover's click area stops above the action strip, so the controller reaches «Gioca» and
// «…» by moving down from it: the grid moves by row and column over the parts marked
// `data-cover-part` (coverGridNav.ts), the same moves nav.ts's rects make. The ring is the frame's, so the buttons
// inside draw none of their own (focus-ring-none / focus-ring-tight, utilities.css).
import { computed, ref } from 'vue'
import { useI18n } from '@/i18n/typed'
import { Ellipsis, Play } from '@lucide/vue'
import {
  Button,
  ButtonFade,
  ButtonSize,
  ButtonVariant,
} from '@/design-system-legacy/components/button'
import type { LibraryGame } from '@/emu'
import { gamePlayedLabel } from '@/i18n/labels'
import CoverMenu from '@/components/cover/CoverMenu.vue'
import GameCover from '@/components/cover/GameCover.vue'
import { CoverStackLayer, coverStackVariants } from '@/components/cover/variants'
import { COVER_OF } from './useLibraryFocus'

const props = withDefaults(
  defineProps<{
    game: LibraryGame
    menuOpen: boolean
    /** Its family's regional versions (#102): from 2, a deck behind it and the «N versioni» tag. */
    versions?: number
  }>(),
  { versions: 0 },
)
const emit = defineEmits<{
  details: []
  play: []
  toggleMenu: [Event]
  closeMenu: []
  flags: [{ favourite?: boolean; hidden?: boolean }]
  rename: []
  separated: [boolean]
}>()

const { t } = useI18n()

const more = ref<InstanceType<typeof Button> | null>(null)
const moreEl = computed(() => (more.value?.$el as HTMLElement | undefined) ?? null)

const off = computed(() => !props.game.available)
const meta = computed(() => gamePlayedLabel(props.game))
</script>

<template>
  <div class="flex min-w-legacy-0 flex-col gap-legacy-6" :data-game="game.id">
    <div
      class="group/frame relative rounded-legacy-card shadow-legacy-card outline-legacy-ring outline-offset-legacy-ring outline-transparent transition-[outline-color] hover:outline-legacy-focus-ring focus-within:outline-legacy-focus-ring data-open:outline-legacy-focus-ring"
      :data-open="menuOpen ? '' : undefined"
      @contextmenu.prevent="emit('details')"
    >
      <!-- Regional versions (#102): two covers' edges behind it, drawn first so it covers them. -->
      <template v-if="versions > 1">
        <div :class="coverStackVariants({ layer: CoverStackLayer.Far })" aria-hidden="true"></div>
        <div :class="coverStackVariants({ layer: CoverStackLayer.Near })" aria-hidden="true"></div>
      </template>
      <!-- The title is written once, under the cover (#223), not on it. Faded to 45% (design: `disabled` is 40%), edged in dashes: GameCover's own look. -->
      <GameCover :game="game" :versions="versions" :missing="off" :title="false" />
      <!-- The action strip (its 8px inset and a 30px cover action, plus 10), which the click area stops above. -->
      <Button
        :variant="ButtonVariant.Bare"
        :size="ButtonSize.Area"
        class="legacy-focus-ring-none absolute inset-x-legacy-0 top-legacy-0 bottom-legacy-48 rounded-t-legacy-card rounded-b-none"
        v-bind="{ [COVER_OF]: game.id }"
        data-cover-part="cover"
        :aria-label="t('library.openDetails', { title: game.title })"
        @click="emit('details')"
      ></Button>
      <div
        class="absolute right-legacy-8 bottom-legacy-8 left-legacy-8 flex gap-legacy-6 opacity-0 transition-opacity group-hover/frame:opacity-100 group-focus-within/frame:opacity-100 group-data-open/frame:opacity-100"
      >
        <Button
          :variant="ButtonVariant.Inverse"
          :size="ButtonSize.CoverAction"
          :fade="ButtonFade.None"
          class="legacy-focus-ring-tight min-w-legacy-0 flex-1"
          data-cover-part="play"
          :aria-disabled="off || undefined"
          @click="emit('play')"
        >
          <Play :size="14" fill="currentColor" :stroke-width="0" aria-hidden="true" />
          {{ t('library.hero.play') }}
        </Button>
        <div class="relative">
          <Button
            ref="more"
            :variant="ButtonVariant.Veil"
            :size="ButtonSize.CoverActionIcon"
            class="legacy-focus-ring-tight"
            data-cover-part="more"
            :icon="Ellipsis"
            :label="t('library.moreFor', { title: game.title })"
            :title="t('library.more')"
            aria-haspopup="menu"
            :aria-expanded="menuOpen"
            @click="(e: Event) => emit('toggleMenu', e)"
          />
          <CoverMenu
            v-if="menuOpen"
            :game="game"
            :items="['rename', 'favourite', 'hide', 'group']"
            :anchor="moreEl"
            @flags="f => emit('flags', f)"
            @rename="emit('rename')"
            @separated="s => emit('separated', s)"
            @close="emit('closeMenu')"
          />
        </div>
      </div>
    </div>
    <div class="flex flex-col gap-legacy-2" :class="{ 'opacity-legacy-missing-label': off }">
      <div class="min-w-legacy-0 font-legacy-medium wrap-anywhere">{{ game.title }}</div>
      <div class="text-legacy-caption text-legacy-ink-muted tabular-nums">{{ meta }}</div>
    </div>
  </div>
</template>
