<script setup lang="ts">
// Game details › «Versioni» (#102, #192; Screens r03 L04 «Blocco versioni»), above the tabs when the
// game is one of several versions. A LabelledBlock with a List, one row per version in a fixed
// order (by region, Rust's `group::region_rank`: choosing or launching another never moves a row):
// that version's title, its region's tag and how much it was played («US · 12 h · 8 dic»). The
// version the library's tile shows says «In libreria» (a Badge); every row has «Gioca questa»
// (Medium icon: the library's version too, as before, though the frame draws only the Badge
// there), each other one «Mostra questa in libreria» (Low icon: pins it, then the details switch
// to it, `show`), each named with the version («Gioca questa: Dual Screen Tales, Europa»). Every
// row keeps «Separa dal gruppo» (#192, a Low icon; the frame does not draw it).
//
// A version whose file is missing keeps «Gioca questa»: its press asks the shell's question (why,
// and the way back), as before.
//
// Controller / keyboard: the rows' buttons are plain buttons in the details' nav section.
import { computed, ref } from 'vue'
import { useI18n } from '@/i18n/typed'
import { Pin, Play, Ungroup } from '@lucide/vue'
import { Badge } from '@/design-system/components/badge'
import { Button, ButtonEmphasis, ButtonSize } from '@/design-system/components/button'
import { LabelledBlock } from '@/design-system/components/labelled-block'
import { List, ListItem } from '@/design-system/components/list'
import { useErrorSink } from '@/composables/useToasts'
import { useSeparateGame } from '@/composables/useSeparateGame'
import { emu, type LibraryGame } from '@/emu'
import { gamePlayedLabel } from '@/i18n/labels'
import { library, libraryFamilies } from '@/lib/library'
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
/** The version whose «Mostra questa in libreria» / «Separa dal gruppo» is running. */
const pinning = ref<string | null>(null)
const separating = ref<string | null>(null)

const rows = computed(() =>
  versionRows(libraryFamilies.value.byGame.get(props.game.id), library.games),
)

const sub = (g: LibraryGame) =>
  t('details.versions.meta', { region: t(regionTagKey(g.region)), played: gamePlayedLabel(g) })
/** The version as its buttons name it: «Dual Screen Tales, Europa». */
const named = (g: LibraryGame) => ({
  title: g.title,
  region: g.region ? t(`details.region.${g.region}`) : t('details.versions.noRegion'),
})

/** «Mostra questa in libreria»: the families come back as `library://changed`. */
async function show(g: LibraryGame) {
  pinning.value = g.id
  try {
    await emu.library.pinVersion(g.id, true)
    emit('show', g)
  } catch (e) {
    failWith(e)
  } finally {
    pinning.value = null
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
    <List>
      <ListItem
        v-for="r in rows"
        :key="r.game.id"
        as="div"
        :title="r.game.title"
        :sub="sub(r.game)"
      >
        <template #trail>
          <Badge v-if="r.inLibrary">{{ t('details.versions.inLibrary') }}</Badge>
          <Button
            :size="ButtonSize.Small"
            :icon="Play"
            :label="t('details.versions.playName', named(r.game))"
            @click="emit('play', r.game)"
          />
          <Button
            v-if="!r.inLibrary"
            :emphasis="ButtonEmphasis.Low"
            :size="ButtonSize.Small"
            :icon="Pin"
            :label="t('details.versions.pinName', named(r.game))"
            :busy="pinning === r.game.id"
            @click="show(r.game)"
          />
          <Button
            :emphasis="ButtonEmphasis.Low"
            :size="ButtonSize.Small"
            :icon="Ungroup"
            :label="t('details.versions.separateName', named(r.game))"
            :busy="separating === r.game.id"
            @click="separate(r.game)"
          />
        </template>
      </ListItem>
    </List>
  </LabelledBlock>
</template>
