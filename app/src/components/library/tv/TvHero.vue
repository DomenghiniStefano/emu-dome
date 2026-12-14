<script setup lang="ts">
// The focused game, large, over the shelves (TV mode, #30, mockup «TV-Libreria» option A): the
// title (no overline: the shelf's own title and the line under it already say where the game is
// and which console it is, #233 n.41), when and how long it was played, the main action («Riprendi» with something to resume, else «Gioca») and «Dettagli
// del gioco», each with the controller button that does it from a cover too; its cover with the
// cover's glow. It follows the focus across the shelves.
import { computed } from 'vue'
import { useI18n } from '@/i18n/typed'
import GameCover from '@/components/cover/GameCover.vue'
import { CoverSize } from '@/components/cover/variants'
import TvGlyph from '@/components/shell/TvGlyph.vue'
import { Button, ButtonSize, ButtonVariant } from '@/design-system-legacy/components/button'
import { KbdVariant } from '@/design-system-legacy/components/kbd'
import type { LibraryGame } from '@/emu'
import { playTimeLabel, saveWhenLabel } from '@/i18n/labels'

const props = defineProps<{
  game: LibraryGame
  /** Something to pick up from: «Riprendi», else «Gioca». */
  resumable: boolean
}>()
const emit = defineEmits<{ play: []; details: [] }>()

const { t } = useI18n()

const meta = computed(() => {
  const console = t(`console.${props.game.console}`)
  const when = props.game.lastPlayed
  return when === null
    ? t('tv.hero.metaNew', { console })
    : t('tv.hero.meta', {
        console,
        time: playTimeLabel(props.game.playTimeSecs, true),
        when: saveWhenLabel(when),
      })
})
</script>

<template>
  <!-- As tall as the mockup's band, less on a short screen (40% of it), so a shelf shows under it. -->
  <section
    class="flex h-[min(var(--spacing-legacy-tv-hero),40vh)] shrink-0 items-center gap-legacy-tv-hero-gap px-legacy-tv-gutter py-legacy-20"
    :aria-label="game.title"
  >
    <div class="flex min-w-legacy-0 flex-1 flex-col gap-legacy-16">
      <h1 class="m-legacy-0 truncate text-legacy-tv-display">{{ game.title }}</h1>
      <span class="truncate text-legacy-tv-lead text-legacy-ink-muted tabular-nums">{{
        meta
      }}</span>
      <div class="mt-legacy-16 flex gap-legacy-16">
        <Button
          :variant="ButtonVariant.Primary"
          :size="ButtonSize.Tv"
          data-nav-initial
          :aria-disabled="!game.available || undefined"
          @click="emit('play')"
        >
          <TvGlyph action="confirm" :variant="KbdVariant.OnAccent" aria-hidden="true" />
          {{ t(resumable ? 'library.hero.resume' : 'library.hero.play') }}
        </Button>
        <Button :size="ButtonSize.Tv" @click="emit('details')">
          <TvGlyph action="more" aria-hidden="true" />
          {{ t('tv.hint.details') }}
        </Button>
      </div>
    </div>
    <GameCover
      :game="game"
      :size="CoverSize.TvHero"
      :badge="false"
      :title="false"
      class="shrink-0 shadow-legacy-cover-hero"
    />
  </section>
</template>
