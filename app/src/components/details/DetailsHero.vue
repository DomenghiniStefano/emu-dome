<script setup lang="ts">
// L04, the head of the game details (board «Dettagli»): «‹ Libreria», the cover, console, title,
// play time and last game, «Riprendi» (or «Gioca»), the favourite and «…». The cover's colour
// fades down behind it and glows around the cover.
// Phone in portrait («Tel-Dettagli»): ‹ and «…» on a bar, the cover beside the title, «Riprendi»
// full width under them.
import { computed, ref } from 'vue'
import { useI18n } from '@/i18n/typed'
import { ChevronLeft, Heart } from '@lucide/vue'
import type { LibraryGame } from '@/emu'
import { startsFresh, type ResumePoint } from '@/lib/gameDetails'
import { errorText, playTimeLabel, saveWhenLabel, sizeLabel } from '@/i18n/labels'
import { library, unavailableError } from '@/lib/library'
import { Button, ButtonSize, ButtonVariant } from '@/design-system-legacy/components/button'
import GameCover from '@/components/cover/GameCover.vue'
import { CoverSize } from '@/components/cover/variants'
import GameMoreButton from './GameMoreButton.vue'
import ResumeButton from './ResumeButton.vue'
import { Heading, HeadingVariant } from '@/design-system-legacy/components/heading'

const props = defineProps<{ game: LibraryGame; phone: boolean; resume: ResumePoint | null }>()
const emit = defineEmits<{
  back: []
  play: []
  /** «Scegli la copertina…»: L12. */
  cover: []
  flags: [{ favourite?: boolean; hidden?: boolean }]
  /** «Rinomina…» (#192). */
  rename: []
  /** «Separa dal gruppo» / «Ripristina il raggruppamento automatico» (#192). */
  separated: [boolean]
  /** «Impostazioni solo per questo gioco» (#120). */
  settings: []
  /** «Rimappa i pulsanti per questo gioco» (#120). */
  remap: []
}>()

const { t } = useI18n()

const meta = computed(() => {
  const g = props.game
  if (g.lastPlayed === null) return t('library.neverPlayed')
  return t(props.phone ? 'details.metaShort' : 'details.meta', {
    time: playTimeLabel(g.playTimeSecs, true),
    when: saveWhenLabel(g.lastPlayed),
  })
})

/** The file's region and size under the play time (the computer's hero only). */
const facts = computed(() =>
  [props.game.region ? t(`details.region.${props.game.region}`) : null, sizeLabel(props.game.size)]
    .filter(f => f !== null)
    .join(' · '),
)
/** Nothing to resume and never played: «Gioca». */
const fresh = computed(() => startsFresh(props.game, props.resume))

/** Why the game does not start (#138: a folder whose permission Android took back says so). */
const unavailable = computed(() =>
  errorText(unavailableError(props.game, library.folders, t('library.folderUnnamed'))),
)

const more = ref<InstanceType<typeof GameMoreButton> | null>(null)
defineExpose({
  /** The focus back on «…» (the cover picker or the rename dialog closed). */
  focusMore: () => more.value?.focus(),
})
</script>

<template>
  <section
    class="relative flex flex-col gap-legacy-section-gap bg-legacy-cover-fade px-legacy-section-x pt-legacy-section-top pb-legacy-20 short:gap-legacy-8 short:pb-legacy-12 touch:gap-legacy-section-touch touch:px-legacy-section-touch touch:pt-legacy-8 touch:pb-legacy-0"
    :style="{ '--cover-tint': game.colour }"
    :aria-label="game.title"
  >
    <div v-if="phone" class="-mx-legacy-8 flex items-center justify-between">
      <Button
        :variant="ButtonVariant.Plain"
        :size="ButtonSize.IconTouch"
        :label="t('details.back')"
        @click="emit('back')"
      >
        <ChevronLeft :size="24" :stroke-width="1.75" aria-hidden="true" />
      </Button>
      <GameMoreButton
        ref="more"
        :game="game"
        phone
        :items="['cover', 'rename', 'settings', 'remap', 'favourite', 'hide', 'group']"
        @cover="emit('cover')"
        @flags="flags => emit('flags', flags)"
        @rename="emit('rename')"
        @separated="s => emit('separated', s)"
        @settings="emit('settings')"
        @remap="emit('remap')"
      />
    </div>
    <Button
      v-else
      :variant="ButtonVariant.Text"
      :size="ButtonSize.Bare"
      class="self-start"
      @click="emit('back')"
    >
      <ChevronLeft :size="16" :stroke-width="1.75" aria-hidden="true" />
      {{ t('shell.library') }}
    </Button>

    <div
      class="flex flex-wrap items-stretch gap-legacy-20 short:flex-nowrap short:items-start short:gap-legacy-14 touch:flex-nowrap touch:items-end touch:gap-legacy-14"
    >
      <GameCover
        :size="CoverSize.Hero"
        class="flex-none shadow-legacy-cover-hero touch:shadow-legacy-cover-glow"
        :game="game"
        :title="false"
      />
      <div
        class="flex min-w-legacy-0 grow basis-legacy-hero-text flex-col justify-center gap-legacy-8 short:justify-start short:gap-legacy-4 touch:flex-1 touch:gap-legacy-4"
      >
        <Heading as="div" :variant="HeadingVariant.Overline">
          {{ t(`console.${game.console}`) }}
        </Heading>
        <Heading as="h1" :variant="HeadingVariant.Hero">
          {{ game.title }}
        </Heading>
        <div class="text-legacy-lead text-legacy-ink-muted tabular-nums touch:text-legacy-body">
          {{ meta }}
        </div>
        <div v-if="!phone" class="text-legacy-caption text-legacy-ink-muted short:hidden">
          {{ facts }}
        </div>
        <p v-if="!game.available" class="m-legacy-0 text-legacy-caption text-legacy-warning">
          {{ unavailable }}
        </p>
        <div v-if="!phone" class="mt-legacy-4 flex flex-wrap gap-legacy-8">
          <ResumeButton :available="game.available" :fresh="fresh" @click="emit('play')" />
          <Button :size="ButtonSize.Tall" @click="emit('flags', { favourite: !game.favourite })">
            <Heart
              :size="16"
              :stroke-width="1.75"
              :fill="game.favourite ? 'currentColor' : 'none'"
              aria-hidden="true"
            />
            {{ t(game.favourite ? 'library.menu.unfavourite' : 'library.menu.favourite') }}
          </Button>
          <GameMoreButton
            ref="more"
            :game="game"
            :phone="false"
            :items="['cover', 'rename', 'settings', 'remap', 'hide', 'group']"
            @cover="emit('cover')"
            @flags="flags => emit('flags', flags)"
            @rename="emit('rename')"
            @separated="s => emit('separated', s)"
            @settings="emit('settings')"
            @remap="emit('remap')"
          />
        </div>
      </div>
    </div>
    <ResumeButton v-if="phone" :available="game.available" :fresh="fresh" @click="emit('play')" />
  </section>
</template>
