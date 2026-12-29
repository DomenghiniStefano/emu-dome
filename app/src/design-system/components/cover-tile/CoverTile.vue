<script setup lang="ts">
// A game in the Library's grid (Kit «CoverTile»), inside CoverTiles. Drawn only: the screen gives
// the game (name, colour, picture), its console («GBA»), the meta («14 h · oggi», «Mai giocato»)
// and its state, and does the actions: `open` (the details), `play` (resume when `resume`, else
// play), the Menu «…» (its items in the `menu` slot; `v-model:menu` opens it, Start in TV).
//
// - The whole tile opens the details (`ed-tile__open`, «Apri i dettagli di …»); on the desktop
//   «Gioca» / «Riprendi» and «…» appear over the cover under the pointer or with the focus in the
//   tile, on the glass. Never the accent here: the Library's is «Riprendi» in «Continua a giocare».
// - `versions` (2 or more): «3 versioni» between the console and the meta, the ring a little
//   further out.
// - `missing`: the cover dimmed, the name `ink-muted`, why under the meta; «Gioca» unavailable and
//   described by it. `remote` (the size on Google Drive; package a02-022): the cover dimmed with
//   «Su Google Drive» on it, the size in the meta; the name stays `ink`, never a warning. With
//   `download`, «Scarica» (or «Annulla» while it moves) takes «Gioca»'s place, `…` only with a
//   `menu` slot; `below` for its progress. The three are one button, so the focus stays on it.
// - TV (Kit «Riprendere un gioco in TV»): no buttons on the cover; A opens the details, X (nav.ts's
//   `contextmenu` on the focused tile) resumes or plays, Start (its `navstart`, in every layout)
//   opens the Menu. The cover grows to `scale-focus-tv` with `shadow-md`.
import { computed, useId } from 'vue'
import { Cloud, CloudDownload, Ellipsis, Play, X } from '@lucide/vue'
import { Badge, BadgeTone } from '@/design-system/components/badge'
import { Button, ButtonEmphasis, ButtonSize } from '@/design-system/components/button'
import { FieldNote, NoteTone } from '@/design-system/components/field'
import { GameCover, GameMissing } from '@/design-system/components/game-cover'
import { Menu } from '@/design-system/components/menu'
import { Surface } from '@/design-system/lib/surface'
import { useDsTexts } from '@/design-system/lib/texts'
import { gameLine, named, type RemoteDownload } from '@/design-system/components/game'
import {
  TILE,
  TILE_ACTIONS,
  TILE_BADGE_ICON,
  TILE_COVER,
  TILE_META,
  TILE_META_TEXT,
  TILE_OPEN,
  TILE_TEXT,
  TILE_TITLE,
} from './variants'

const props = defineProps<{
  title: string
  color: string
  src?: string
  icon?: string
  /** The console's short name: «GBA». */
  console?: string
  /** The time and the date: «14 h · oggi», «Mai giocato». */
  meta?: string
  versions?: number
  resume?: boolean
  missing?: GameMissing
  /** Only on Google Drive: its size («1,8 GB»). */
  remote?: string
  download?: RemoteDownload
}>()
const emit = defineEmits<{ open: []; play: []; download: []; stop: [] }>()
const menu = defineModel<boolean>('menu', { default: false })
const slots = defineSlots<{ menu?: () => unknown; below?: () => unknown }>()
const texts = useDsTexts()

const id = useId()
const ids = { title: `${id}-title`, warning: `${id}-warning` }
const line = computed(() =>
  gameLine(texts.value, props.remote ?? props.meta, props.versions, props.console),
)
const stack = computed(() => (props.versions ?? 0) > 1)
const playName = computed(() =>
  named(props.resume ? texts.value.gameResumeName : texts.value.gamePlayName, {
    name: props.title,
  }),
)

/** «Gioca» / «Riprendi», «Scarica» or «Annulla»: one button, replaced it would drop the focus. */
const action = computed(() => {
  const d = props.download
  if (d?.stop) return { icon: X, ...d.stop, busy: false, run: () => emit('stop') }
  if (d)
    return {
      icon: CloudDownload,
      name: d.name,
      words: d.words,
      busy: d.busy,
      run: () => emit('download'),
    }
  return {
    icon: Play,
    name: playName.value,
    words: props.resume ? texts.value.gameResume : texts.value.gamePlay,
    busy: false,
    run: () => emit('play'),
  }
})

// Start: the Menu «…», where the tile has one.
function start(e: Event) {
  if (!slots.menu) return
  e.preventDefault()
  menu.value = true
}

// X in TV: the shortcut to play, without the details; a mouse's right button does nothing here.
function more(e: MouseEvent) {
  if (
    e.button === 2 ||
    props.missing ||
    props.download ||
    !(e.currentTarget as Element).closest('[data-layout="tv"]')
  )
    return
  e.preventDefault()
  emit('play')
}
</script>

<template>
  <article data-slot="ed-tile" :class="TILE" :aria-labelledby="ids.title" @navstart="start">
    <GameCover
      :title
      :color
      :src
      :icon
      :console="remote === undefined ? props.console : undefined"
      :missing="missing !== undefined"
      :remote="remote !== undefined"
      :class="stack ? TILE_COVER.stack : TILE_COVER.plain"
    >
      <template v-if="remote !== undefined" #badges
        ><Badge :tone="BadgeTone.Cover"
          ><Cloud :class="TILE_BADGE_ICON" aria-hidden="true" />{{ texts.gameRemoteBadge }}</Badge
        ></template
      >
    </GameCover>
    <button
      type="button"
      data-slot="ed-tile__open"
      data-ring="inner"
      :class="TILE_OPEN"
      :aria-label="named(texts.gameOpen, { name: title })"
      @click="emit('open')"
      @contextmenu="more"
    />
    <div data-slot="ed-tile__actions" :data-surface="Surface.CoverTile" :class="TILE_ACTIONS">
      <Button
        :emphasis="ButtonEmphasis.Medium"
        :size="ButtonSize.Small"
        :icon="action.icon"
        :aria-label="action.name"
        :aria-describedby="!download && missing ? ids.warning : undefined"
        :disabled="!download && missing !== undefined"
        :busy="action.busy"
        @click="action.run"
        >{{ action.words }}</Button
      >
      <Menu v-if="$slots.menu" v-model:open="menu" :label="texts.gameActions" :title :meta="line">
        <template #trigger>
          <Button
            :emphasis="ButtonEmphasis.Medium"
            :size="ButtonSize.Small"
            :icon="Ellipsis"
            :label="named(texts.orderMore, { name: title })"
          />
        </template>
        <template #thumb><GameCover :title :color :src :icon :console="props.console" /></template>
        <slot name="menu" />
      </Menu>
    </div>
    <div data-slot="ed-tile__text" :class="TILE_TEXT">
      <h3
        :id="ids.title"
        data-slot="ed-tile__title"
        :class="TILE_TITLE[missing ? 'missing' : 'plain']"
      >
        {{ title }}
      </h3>
      <p data-slot="ed-tile__meta" :class="TILE_META">
        <span :class="TILE_META_TEXT">{{ line }}</span>
      </p>
      <slot name="below" />
      <FieldNote v-if="missing" :id="ids.warning" :tone="NoteTone.Warning">{{
        missing === GameMissing.File ? texts.gameFileMissing : texts.gameFolderMissing
      }}</FieldNote>
    </div>
  </article>
</template>
