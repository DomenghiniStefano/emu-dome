<script setup lang="ts">
// A game in «Continua a giocare» (Kit «ContinueCard»), inside ContinueCards. Drawn only: the
// screen gives the game (name, colour), its last moment's picture (`shot`), the meta («GBA · 14 h ·
// oggi») and where it resumes from (`from`: «Automatico», «Slot 3», «Salvataggio del gioco»), and
// does the actions: `open` (the details, on the Saves tab) and `play`.
//
// - One action: «Riprendi» when there is somewhere to resume from (`from`, or the screen's own
//   rule, `resume`), else «Gioca»; High on
//   the most recent game (`lead`, the first card: the Library's one accent, and the page's first
//   focus, `data-nav-initial`: in TV its link), Medium on the others.
//   It takes the name as its description.
// - The whole card opens the details (its name is the link, `ed-continue__open`); the button sits
//   above it. In TV there is no button: A on the card opens the details too.
// - `missing`: the picture dimmed, the name `ink-muted`, «Riparte da» stays, why under it; the
//   button unavailable and described by it.
import { computed, onMounted, ref, useId, useTemplateRef } from 'vue'
import { Play, Save } from '@lucide/vue'
import { Button, ButtonEmphasis } from '@/design-system/components/button'
import { CardText } from '@/design-system/components/card'
import { FieldNote, NoteTone } from '@/design-system/components/field'
import { named } from '@/design-system/components/game'
import { GameMissing } from '@/design-system/components/game-cover'
import { GAME_CARD, GAME_WELL, gameColour } from '@/design-system/components/game-cover/gameCover'
import { Surface } from '@/design-system/lib/surface'
import { useDsTexts } from '@/design-system/lib/texts'
import {
  CONTINUE,
  CONTINUE_ACTIONS,
  CONTINUE_BODY,
  CONTINUE_FROM,
  CONTINUE_OPEN,
  CONTINUE_SHOT_ICON,
  CONTINUE_TEXT,
  CONTINUE_WARNING,
  continueShotImageVariants,
  continueShotVariants,
  continueTitleVariants,
} from './variants'

const props = withDefaults(
  defineProps<{
    title: string
    color: string
    /** The last moment's picture. */
    shot?: string
    /** The picture's top kept (a DS game's upper screen, `ed-shot--top`). */
    shotTop?: boolean
    meta: string
    /** Where it resumes from; none: nothing saved. */
    from?: string
    /** «Riprendi» rather than «Gioca», when the screen decides it (the Library: the row's and the
     * cover's rule); not given, «Riprendi» when there is a `from`. */
    resume?: boolean
    /** The most recent game: «Riprendi» High. */
    lead?: boolean
    missing?: GameMissing
  }>(),
  // Not given stays undefined (not false), so `from` decides.
  { resume: undefined },
)
const emit = defineEmits<{ open: []; play: [] }>()
const texts = useDsTexts()

const id = useId()
const ids = { title: `${id}-title`, warning: `${id}-warning` }
const colours = computed(() => ({
  '--game-card': gameColour(props.color, GAME_CARD),
  '--game-well': gameColour(props.color, GAME_WELL),
}))
const describedby = computed(() => (props.missing ? `${ids.title} ${ids.warning}` : ids.title))

// In TV the card has no button: A on it opens the details as a press does (package DS.md
// «ContinueCard», a02-007 «A Apri»). There the card's link is the first focus of the most recent
// game; TV is read again on each focus (the layout can change while the card is shown).
const inTv = (el: Element | null | undefined) => !!el?.closest('[data-layout="tv"]')
const link = useTemplateRef<HTMLElement>('link')
// The app's TV mode is on the root from the first render (the first focus reads it); a Kit sample's
// TV container is found once mounted.
const tv = ref(document.documentElement.dataset.layout === 'tv')
onMounted(() => (tv.value = inTv(link.value)))
const linkName = computed(() => named(texts.value.continueOpen, { name: props.title }))
</script>

<template>
  <article
    data-slot="ed-continue"
    :data-surface="Surface.Continue"
    :aria-labelledby="ids.title"
    :class="CONTINUE"
    :style="colours"
  >
    <span
      data-slot="ed-continue__shot"
      aria-hidden="true"
      :class="continueShotVariants({ missing: missing !== undefined })"
    >
      <img
        v-if="shot"
        :src="shot"
        alt=""
        loading="lazy"
        decoding="async"
        :class="continueShotImageVariants({ top: shotTop })"
      />
      <Save v-else :class="CONTINUE_SHOT_ICON" />
    </span>
    <div data-slot="ed-continue__body" :class="CONTINUE_BODY">
      <h3
        :id="ids.title"
        data-slot="ed-card__title"
        :class="continueTitleVariants({ missing: missing !== undefined })"
      >
        <button
          type="button"
          data-slot="ed-continue__open"
          data-ring="inner"
          :class="CONTINUE_OPEN"
          ref="link"
          :aria-label="linkName"
          :data-nav-initial="lead && tv ? '' : undefined"
          @focus="tv = inTv(link)"
          @click="emit('open')"
        >
          {{ title }}
        </button>
      </h3>
      <CardText :class="CONTINUE_TEXT">{{ meta }}</CardText>
      <p v-if="from" data-slot="ed-continue__from" :class="CONTINUE_FROM">
        {{ named(texts.continueFrom, { from }) }}
      </p>
      <div data-slot="ed-continue__actions" :class="CONTINUE_ACTIONS">
        <Button
          :emphasis="lead ? ButtonEmphasis.High : ButtonEmphasis.Medium"
          :icon="Play"
          :aria-describedby="describedby"
          :disabled="missing !== undefined"
          :data-nav-initial="lead && !tv ? '' : undefined"
          @click="emit('play')"
          >{{ (resume ?? !!from) ? texts.gameResume : texts.gamePlay }}</Button
        >
      </div>
      <FieldNote
        v-if="missing"
        :id="ids.warning"
        :tone="NoteTone.Warning"
        :class="CONTINUE_WARNING"
        >{{
          missing === GameMissing.File ? texts.gameFileMissing : texts.gameFolderMissing
        }}</FieldNote
      >
    </div>
  </article>
</template>
