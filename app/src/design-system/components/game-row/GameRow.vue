<script setup lang="ts">
// A game in a list (Kit «GameRow»), a ListItem in a List. Drawn only: the screen gives the game
// (name, colour, picture) and its line, and does the actions.
//
// - `GameRowKind.Game`: the whole row opens the details (`open`; its link's name is the row's
//   words, state and time included); «Gioca» (`play`) a Low icon above it («Gioca: …», «Riprendi: …»
//   with `resume`, as CoverTile). The line is
//   the console, «3 versioni» from two, then the time («GBA · 3 versioni · 14 h · oggi»).
//   `missing`: the cover dimmed, the name `ink-muted`, why under the line, «Gioca» unavailable and
//   described by it. `remote` (the size on Google Drive): the cover dimmed, the cloud's neutral
//   note as the line. With `download` (package a02-004 / 012) «Scarica» takes «Gioca»'s place (an
//   icon, or words at `downloadEmphasis` when `downloadWords`), «Annulla» while the file moves,
//   the same button, so the focus stays on it; `below` for its progress. «Scarica» in words takes
//   the first focus without scrolling the page to it (`data-nav-still`: the empty library on a
//   phone on its side opens at its top, the illustration whole).
// - `GameRowKind.Saves`: the whole row opens the game's saves (`open`): a thumbnail, the name on
//   two lines, what is saved and its weight («Gioco + 3 rapidi · 2,4 MB», or the console in «Scegli
//   il gioco»), «Messo da parte» (`setAside`); `current`, the open game, «where you are» (desktop
//   and TV); the chevron. `pick`, a row of «Scegli il gioco» (frame r08-v05-p-2): a choice,
//   not a page, so no chevron; on the phone the chosen one (`current`) ends with a check in place
//   of the mark.
import type { HTMLAttributes } from 'vue'
import { computed, useId } from 'vue'
import { Check, ChevronRight, Cloud, CloudDownload, Play, X } from '@lucide/vue'
import { Badge, BadgeTone } from '@/design-system/components/badge'
import { Button, ButtonEmphasis, ButtonSize } from '@/design-system/components/button'
import { FieldNote, NoteTone } from '@/design-system/components/field'
import { gameLine, named, type RemoteDownload } from '@/design-system/components/game'
import { CoverSize, GameCover, GameMissing } from '@/design-system/components/game-cover'
import { ListItem } from '@/design-system/components/list'
import { useDsTexts } from '@/design-system/lib/texts'
import {
  GAMEROW,
  GAMEROW_ASIDE_END,
  GAMEROW_ASIDE_UNDER,
  GAMEROW_CHEVRON,
  GAMEROW_OPEN,
  GAMEROW_PICK,
  GAMEROW_PICKED,
  GAMEROW_PLAY,
  GAMEROW_SAVES,
  GAMEROW_SUB,
  GAMEROW_SUB_ICON,
  GAMEROW_TITLE,
  GAMEROW_WORDS,
  GameRowKind,
} from './variants'

const props = withDefaults(
  defineProps<{
    title: string
    color: string
    src?: string
    icon?: string
    /** The console's short name (`GameRowKind.Game`): «GBA». */
    console?: string
    /** The line under the name: the time («14 h · oggi»); in the Saves what is saved. */
    meta?: string
    kind?: GameRowKind
    versions?: number
    missing?: GameMissing
    /** `play` resumes from the newest save: the button says «Riprendi». */
    resume?: boolean
    /** Only on Google Drive: its size («1,8 GB»). */
    remote?: string
    download?: RemoteDownload
    /** «Scarica» in words, at this emphasis (E02's list); else the icon alone, Low. */
    downloadEmphasis?: ButtonEmphasis
    /** Saves: the game's save was moved aside. */
    setAside?: boolean
    /** Saves: the game open beside the list. */
    current?: boolean
    /** Saves: a row of «Scegli il gioco», a choice among games (no chevron, the phone's check). */
    pick?: boolean
    class?: HTMLAttributes['class']
  }>(),
  { kind: GameRowKind.Game },
)
const emit = defineEmits<{ open: []; play: []; download: []; stop: [] }>()
defineSlots<{ below?: () => unknown }>()
const texts = useDsTexts()

/** «Scarica» in words: asked for, and not yet «Annulla». */
const downloadWords = computed(() =>
  props.download && !props.download.stop ? props.downloadEmphasis : undefined,
)
const id = useId()
const warning = `${id}-warning`
const line = computed(() =>
  props.remote !== undefined
    ? named(texts.value.gameRemote, { size: props.remote })
    : gameLine(texts.value, props.meta, props.versions, props.console),
)
</script>

<template>
  <ListItem
    v-if="kind === GameRowKind.Game"
    as="div"
    :data-gamerow="kind"
    :class="[GAMEROW, downloadEmphasis && GAMEROW_WORDS, props.class]"
  >
    <template #lead>
      <GameCover
        :title
        :color
        :src
        :icon
        :size="CoverSize.List"
        :missing="missing !== undefined"
        :remote="remote !== undefined"
      />
    </template>
    <button
      type="button"
      data-slot="ed-gamerow__open"
      data-ring="inner"
      :class="GAMEROW_OPEN"
      @click="emit('open')"
    >
      <span
        data-slot="ed-item__title"
        :class="GAMEROW_TITLE[missing ? 'missing' : downloadEmphasis ? 'saves' : 'plain']"
        >{{ title }}</span
      >
      <span data-slot="ed-item__sub" :class="GAMEROW_SUB"
        ><Cloud v-if="remote !== undefined" :class="GAMEROW_SUB_ICON" aria-hidden="true" /><span>{{
          line
        }}</span></span
      >
    </button>
    <FieldNote v-if="missing" :id="warning" :tone="NoteTone.Warning">{{
      missing === GameMissing.File ? texts.gameFileMissing : texts.gameFolderMissing
    }}</FieldNote>
    <slot name="below" />
    <template #trail>
      <!-- One button for «Scarica» and «Annulla»: replaced, it would drop the focus. -->
      <Button
        v-if="download"
        :emphasis="downloadWords ?? ButtonEmphasis.Low"
        :size="downloadWords ? ButtonSize.Small : ButtonSize.Medium"
        :icon="download.stop ? X : CloudDownload"
        :label="download.stop?.name ?? (downloadWords ? undefined : download.name)"
        v-bind="
          downloadWords
            ? { 'aria-label': download.name, 'data-nav-initial': '', 'data-nav-still': '' }
            : {}
        "
        :busy="!download.stop && download.busy"
        @click="download.stop ? emit('stop') : emit('download')"
        >{{ download.words }}</Button
      >
      <Button
        v-else
        :emphasis="ButtonEmphasis.Low"
        :icon="Play"
        :label="named(resume ? texts.gameResumeName : texts.gamePlayName, { name: title })"
        :aria-describedby="missing ? warning : undefined"
        :disabled="missing !== undefined"
        :class="GAMEROW_PLAY"
        @click="emit('play')"
      />
    </template>
  </ListItem>
  <ListItem
    v-else
    :data-gamerow="kind"
    :aria-current="current ? 'true' : undefined"
    :class="[GAMEROW_SAVES, pick && GAMEROW_PICK, props.class]"
    @click="emit('open')"
  >
    <template #lead>
      <GameCover :title :color :src :icon :size="CoverSize.Thumb" />
    </template>
    <span data-slot="ed-item__title" :class="GAMEROW_TITLE.saves">{{ title }}</span>
    <span data-slot="ed-item__sub" :class="GAMEROW_SUB">{{ meta }}</span>
    <span v-if="setAside" data-slot="ed-gamerow__aside" :class="GAMEROW_ASIDE_UNDER"
      ><Badge :tone="BadgeTone.Warning">{{ texts.savesSetAside }}</Badge></span
    >
    <template #trail>
      <span v-if="setAside" data-slot="ed-gamerow__aside" :class="GAMEROW_ASIDE_END"
        ><Badge :tone="BadgeTone.Warning">{{ texts.savesSetAside }}</Badge></span
      >
      <Check v-if="pick && current" :class="GAMEROW_PICKED" aria-hidden="true" />
      <ChevronRight v-else-if="!pick" :class="GAMEROW_CHEVRON" aria-hidden="true" />
    </template>
  </ListItem>
</template>
