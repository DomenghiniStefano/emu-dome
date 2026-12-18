<script setup lang="ts">
// «Continua a giocare» (Kit «ContinueCard», r02 L01): the games played last, whatever the filters,
// the most recent first. Each card: the newest save's picture, «GBA · 3 h · ieri», «Riprendi» from
// where its newest save is (or «Gioca» with nothing saved), «Riparte da: …»; «Riprendi» High on the
// first card only (`lead`: the Library's one accent and first focus; in TV the cards have no button,
// so none leads: the desk view in TV with the hidden games shown). The card opens
// the game's saves; a game that cannot be reached says why and its button is unavailable.
import { computed } from 'vue'
import { useI18n } from '@/i18n/typed'
import { ContinueCard, ContinueCards } from '@/design-system/components/continue-card'
import { LabelledBlock } from '@/design-system/components/labelled-block'
import type { LibraryGame } from '@/emu'
import { uiMode } from '@/composables/useUiMode'
import { lastPlayedLabel, playTimeLabel } from '@/i18n/labels'
import type { ResumePoint } from '@/lib/gameDetails'
import { library } from '@/lib/library'
import { missingOf, resumeSource } from './libraryView'

const props = defineProps<{
  games: LibraryGame[]
  resume: Record<string, ResumePoint>
}>()
const emit = defineEmits<{
  resume: [LibraryGame]
  openSaves: [LibraryGame]
  /** The pointer or the focus is on this game: its cover tints the haze. */
  foreground: [LibraryGame]
}>()

const { t } = useI18n()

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
      shot: point?.thumbUrl ?? undefined,
      missing: missingOf(g, library.folders),
    }
  }),
)
</script>

<template>
  <LabelledBlock :title="t('library.continue.title')">
    <ContinueCards>
      <ContinueCard
        v-for="(c, i) in cards"
        :key="c.game.id"
        :title="c.game.title"
        :color="c.game.colour"
        :shot="c.shot"
        :meta="c.meta"
        :from="c.from"
        :lead="i === 0 && !uiMode.tv"
        :missing="c.missing"
        @open="emit('openSaves', c.game)"
        @play="emit('resume', c.game)"
        @mouseenter="emit('foreground', c.game)"
        @focusin="emit('foreground', c.game)"
      />
    </ContinueCards>
  </LabelledBlock>
</template>
