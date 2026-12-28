<script setup lang="ts">
// «Continua a giocare» (Kit «ContinueCard», r02 L01): the games played last, whatever the filters,
// the most recent first. Each card: the newest save's picture, «GBA · 3 h · ieri», «Riprendi» or
// «Gioca» by the row's and the cover's rule (libraryView.ts `resumes`), «Riparte da: …» from where
// its newest save is; «Riprendi» High on the
// first card only (`lead`: the Library's one accent and first focus; in TV, the desk view with the
// hidden games shown, the card's link). The card opens the game's details, its button starts the
// game (package DS.md «ContinueCard»; in TV, no button, A on the card opens the details); a game
// that cannot be reached says why and its button is unavailable. On the computer the row is a
// carousel, its arrows ‹ › in the block's head (`ed-block__actions`, Ridisegno 2 · 04).
import { computed, useId } from 'vue'
import { useI18n } from '@/i18n/typed'
import { ContinueCard, ContinueCards, ContinueNav } from '@/design-system/components/continue-card'
import { LabelledBlock } from '@/design-system/components/labelled-block'
import type { LibraryGame } from '@/emu'
import { lastPlayedLabel, playTimeLabel } from '@/i18n/labels'
import type { ResumePoint } from '@/lib/gameDetails'
import { library } from '@/lib/library'
import { missingOf, resumeSource, resumes } from './libraryView'

const props = defineProps<{
  games: LibraryGame[]
  resume: Record<string, ResumePoint>
}>()
const emit = defineEmits<{
  /** The card's button: «Riprendi» / «Gioca». */
  play: [LibraryGame]
  /** The card: the game's details. */
  details: [LibraryGame]
  /** The pointer or the focus is on this game: its cover tints the haze. */
  foreground: [LibraryGame]
}>()

const { t } = useI18n()
// The row the computer's arrows scroll (ContinueNav, hidden on the phone and in TV).
const row = useId()

const cards = computed(() =>
  props.games.map(g => {
    const point = props.resume[g.id]
    const from = resumeSource(point)
    return {
      game: g,
      meta: t('library.continue.meta', {
        console: t(`consoleShort.${g.console}`),
        time: playTimeLabel(g.playTimeSecs),
        when: lastPlayedLabel(g.lastPlayed ?? 0),
      }),
      from: from ? t(from.key, from.params ?? {}) : undefined,
      resume: resumes(g),
      shot: point?.thumbUrl ?? undefined,
      // A DS or 3DS picture holds both screens: the card keeps the upper one.
      shotTop: g.console === 'nds' || g.console === '3ds',
      missing: missingOf(g, library.folders),
    }
  }),
)
</script>

<template>
  <LabelledBlock :title="t('library.continue.title')">
    <template #actions><ContinueNav :controls="row" /></template>
    <ContinueCards :id="row">
      <ContinueCard
        v-for="(c, i) in cards"
        :key="c.game.id"
        :title="c.game.title"
        :color="c.game.colour"
        :shot="c.shot"
        :shot-top="c.shotTop"
        :meta="c.meta"
        :from="c.from"
        :resume="c.resume"
        :lead="i === 0"
        :missing="c.missing"
        @open="emit('details', c.game)"
        @play="emit('play', c.game)"
        @mouseenter="emit('foreground', c.game)"
        @focusin="emit('foreground', c.game)"
      />
    </ContinueCards>
  </LabelledBlock>
</template>
