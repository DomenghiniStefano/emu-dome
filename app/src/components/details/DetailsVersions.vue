<script setup lang="ts">
// Game details › «Versioni» (#102, mockup «Versioni regionali in libreria», owner 2026-11-22;
// #192): shown when the game is one of several versions. One row per version, in a fixed order
// (by region, Rust's `group::region_rank`: choosing or launching another never moves a row): its
// region's tag, its own title, region · play time · last played. Which version the library's tile
// shows is a choice among the rows: that one says «In libreria», each other one offers «Mostra
// questa in libreria» with its words (DetailsAction: pins it, then the details switch to it,
// `show`). Every row has «Gioca questa» (starts that version) and «Separa dal gruppo» (that game
// becomes a game of its own tile), each an icon alone (#104: repeated on every row; the words are its name and tooltip).
//
// Controller / keyboard: the rows' buttons are plain buttons in the details' nav section.
import { computed, ref } from 'vue'
import { useI18n } from '@/i18n/typed'
import { Play, Ungroup } from '@lucide/vue'
import { Badge, BadgeSize, BadgeVariant } from '@/design-system-legacy/components/badge'
import { Button, ButtonSize, ButtonVariant } from '@/design-system-legacy/components/button'
import { Card, CardVariant } from '@/design-system-legacy/components/card'
import { LabelledBlock } from '@/design-system-legacy/components/labelled-block'
import { useErrorSink } from '@/composables/useToasts'
import { useSeparateGame } from '@/composables/useSeparateGame'
import { emu, type LibraryGame } from '@/emu'
import { lastPlayedLabel, playTimeLabel } from '@/i18n/labels'
import { library, libraryFamilies } from '@/lib/library'
import VersionShown from './VersionShown.vue'
import { regionTagKey, versionRows } from './gameVersions'

const props = defineProps<{ game: LibraryGame }>()
const emit = defineEmits<{
  /** «Gioca questa»: start that version. */
  play: [LibraryGame]
  /** «Mostra questa in libreria» done: the details switch to that version. */
  show: [LibraryGame]
}>()

const { t } = useI18n()
const failWith = useErrorSink()
const setSeparated = useSeparateGame()
/** The version whose «Separa dal gruppo» is running. */
const separating = ref<string | null>(null)

const rows = computed(() =>
  versionRows(libraryFamilies.value.byGame.get(props.game.id), library.games),
)

function meta(g: LibraryGame): string {
  const region = g.region ? t(`details.region.${g.region}`) : t('details.versions.noRegion')
  return g.lastPlayed === null
    ? t('details.versions.metaNew', { region })
    : t('details.versions.meta', {
        region,
        time: playTimeLabel(g.playTimeSecs),
        when: lastPlayedLabel(g.lastPlayed),
      })
}

/** «Mostra questa in libreria»: the families come back as `library://changed`. */
async function show(g: LibraryGame) {
  try {
    await emu.library.pinVersion(g.id, true)
    emit('show', g)
  } catch (e) {
    failWith(e)
  }
}

/** «Separa dal gruppo»: its row and the families come back as `library://changed`. */
async function separate(g: LibraryGame) {
  separating.value = g.id
  try {
    await setSeparated(g, true)
  } finally {
    separating.value = null
  }
}
</script>

<template>
  <LabelledBlock v-if="rows.length > 1" :title="t('details.versions.title')">
    <Card :variant="CardVariant.List">
      <div
        v-for="r in rows"
        :key="r.game.id"
        class="flex flex-wrap items-center gap-legacy-8 border-t border-legacy-line px-legacy-12 py-legacy-6 first:border-t-0"
        :class="{ 'bg-legacy-accent-soft': r.inLibrary }"
      >
        <!-- The tag and the text, at least a menu's width: in a narrow window the buttons go
             under them, not beside a title squeezed over three lines. On the phone upright the
             text takes what the two icons leave and «In libreria» / «Mostra questa in libreria»
             goes under it, so the row stays one compact block (#239). -->
        <div
          class="flex min-w-legacy-0 flex-1 basis-legacy-menu-min items-center gap-legacy-8 touch:basis-legacy-0"
        >
          <!-- One column for the tags (US, JP… are not as wide): the titles line up. -->
          <span class="flex w-legacy-28 flex-none justify-center">
            <Badge :variant="BadgeVariant.Neutral" :size="BadgeSize.Tag">
              {{ t(regionTagKey(r.game.region)) }}
            </Badge>
          </span>
          <div class="flex min-w-legacy-0 flex-1 flex-col items-start gap-legacy-2">
            <span class="font-legacy-semibold wrap-anywhere">{{ r.game.title }}</span>
            <span class="text-legacy-caption text-legacy-ink-muted">{{ meta(r.game) }}</span>
            <VersionShown
              class="mt-legacy-4 hidden touch:not-short:flex"
              :in-library="r.inLibrary"
              @pin="show(r.game)"
            />
          </div>
        </div>
        <VersionShown
          class="touch:not-short:hidden"
          :in-library="r.inLibrary"
          @pin="show(r.game)"
        />
        <Button
          :variant="ButtonVariant.Soft"
          :size="ButtonSize.IconRow"
          :icon="Play"
          icon-filled
          :label="t('details.versions.play')"
          :aria-disabled="!r.game.available || undefined"
          @click="emit('play', r.game)"
        />
        <Button
          :variant="ButtonVariant.GhostRegular"
          :size="ButtonSize.IconRow"
          :icon="Ungroup"
          :label="t('library.menu.separate')"
          :loading="separating === r.game.id"
          @click="separate(r.game)"
        />
      </div>
    </Card>
  </LabelledBlock>
</template>
