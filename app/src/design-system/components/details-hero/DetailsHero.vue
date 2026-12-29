<script setup lang="ts">
// The head of a game's details (Kit «DetailsHero»), a `section` named by the game's name (`h1`).
// Drawn only: the screen gives the game (name, colour, picture), the console's full name, the time
// played («14 h 20 min di gioco · ultima partita: Oggi, 18:18», «Mai giocato») and sets the haze's
// `--cover-1/2/3` on an ancestor (or on this one, `style`); it does the actions: `play`,
// `favourite`, and the Menu «…» (its items in the `menu` slot). Ridisegno 2 · 05: no way back in
// it; the shell's bar holds it (DS.md §4 «AppShell»: the pill `ed-btn--back` «Libreria», Button
// `back`).
//
// - «Riprendi» (`resume`) or «Gioca», the Scene's High, where the focus starts in TV; the
//   favourites (`favourite`: the heart full, «Togli dai preferiti») a Medium, «…» a Low icon; all
//   Large. On the phone «Riprendi» wide, the other two icons (their names kept for a screen reader).
// - `missing`: the cover dimmed, the name `ink-muted`, «Riprendi» unavailable and described by the
//   warning under it (what to do). `reason`: the screen's own words for why the game cannot start
//   (a folder blocked or out of reach, a permission taken back, the file gone); given, the warning
//   says them and «Riprendi» stays pressable, so the screen's `play` can offer the way back.
// - `form`: HeroForm.Game, the phone's band in the game's light, the actions after it (the screen
//   puts the top bar in the same light); HeroForm.Center, the scenes that open and close a game, the
//   default slot under the time (the state, a Progress). `compact`: the cover 200 in TV (the
//   Library's head, the «Continua a giocare» row under it), with no ground, haze or margins of
//   its own: the page's.
// - `actions` slot: other actions in place of the details' own (the Library's head in TV:
//   «Riprendi» and «Dettagli del gioco», r02 L01 `-t`), in the same row.
import { computed, useId } from 'vue'
import { cn } from '@/design-system/lib/cn'
import { FieldNote, NoteTone } from '@/design-system/components/field'
import { CoverSize, GameCover } from '@/design-system/components/game-cover'
import { GAME_CARD, gameColour } from '@/design-system/components/game-cover/gameCover'
import { Surface } from '@/design-system/lib/surface'
import { useDsTexts } from '@/design-system/lib/texts'
import HeroActions from './HeroActions.vue'
import {
  HERO_BARE,
  HERO_BARE_HAZE,
  HERO_CONSOLE,
  HERO_COVER,
  HERO_HAZE,
  HERO_MAIN,
  HERO_META,
  HERO_TEXT,
  HERO_WARNING,
  HeroActionsPlace,
  HeroForm,
  heroActionsVariants,
  heroTitleVariants,
  heroVariants,
} from './variants'

defineOptions({ inheritAttrs: false })
const props = withDefaults(
  defineProps<{
    title: string
    color: string
    src?: string
    icon?: string
    /** The console's full name: «Game Boy Advance». */
    consoleName: string
    /** The console's short name, the generated cover's Badge: «GBA». */
    console?: string
    meta: string
    resume?: boolean
    favourite?: boolean
    /** The game's file is gone. */
    missing?: boolean
    /** Why it cannot start, in the screen's words; «Riprendi» then stays pressable. */
    reason?: string
    form?: HeroForm
    compact?: boolean
  }>(),
  { form: HeroForm.Plain },
)
const emit = defineEmits<{ play: []; favourite: [] }>()
const menu = defineModel<boolean>('menu', { default: false })
defineSlots<{ default?: () => unknown; menu?: () => unknown; actions?: () => unknown }>()
const texts = useDsTexts()

const id = useId()
const ids = { title: `${id}-title`, warning: `${id}-warning` }
const colours = computed(() => ({ '--game-card': gameColour(props.color, GAME_CARD) }))
const center = computed(() => props.form === HeroForm.Center)
// The Game form draws its actions twice, in the head and after the phone's band; CSS shows one.
const band = computed(() => props.form === HeroForm.Game)
</script>

<template>
  <section
    v-bind="$attrs"
    data-slot="ed-hero"
    :data-hero="form"
    :data-surface="Surface.Hero"
    :aria-labelledby="ids.title"
    :class="cn(heroVariants({ form }), compact && HERO_BARE)"
    :style="colours"
  >
    <span :class="cn(HERO_HAZE, compact && HERO_BARE_HAZE)" aria-hidden="true" />
    <div data-slot="ed-hero__main" :class="HERO_MAIN">
      <GameCover
        :title
        :color
        :src
        :icon
        :console="props.console"
        :size="compact ? CoverSize.HeroCompact : CoverSize.Hero"
        :missing
        :class="HERO_COVER"
      />
      <div data-slot="ed-hero__text" :class="HERO_TEXT">
        <p data-slot="ed-hero__console" :class="HERO_CONSOLE">{{ consoleName }}</p>
        <h1 :id="ids.title" data-slot="ed-hero__title" :class="heroTitleVariants({ missing })">
          {{ title }}
        </h1>
        <p data-slot="ed-hero__meta" :class="HERO_META">{{ meta }}</p>
        <slot />
        <div
          v-if="$slots.actions"
          data-slot="ed-hero__actions"
          :class="heroActionsVariants({ place: HeroActionsPlace.Head })"
        >
          <slot name="actions" />
        </div>
        <HeroActions
          v-else-if="!center"
          v-model:menu="menu"
          :title
          :console-name="consoleName"
          :resume
          :favourite
          :missing
          :warning="ids.warning"
          :explained="!!reason"
          :place="band ? HeroActionsPlace.HeadWide : HeroActionsPlace.Head"
          @play="emit('play')"
          @favourite="emit('favourite')"
          ><template v-if="$slots.menu" #menu><slot name="menu" /></template
        ></HeroActions>
        <FieldNote
          v-if="missing"
          :id="ids.warning"
          :tone="NoteTone.Warning"
          :class="HERO_WARNING"
          >{{ reason || texts.gameFileMissing }}</FieldNote
        >
      </div>
    </div>
  </section>
  <HeroActions
    v-if="band"
    v-model:menu="menu"
    :title
    :console-name="consoleName"
    :resume
    :favourite
    :missing
    :warning="ids.warning"
    :explained="!!reason"
    :place="HeroActionsPlace.Band"
    @play="emit('play')"
    @favourite="emit('favourite')"
    ><template v-if="$slots.menu" #menu><slot name="menu" /></template
  ></HeroActions>
</template>
