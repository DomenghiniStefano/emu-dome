<script setup lang="ts">
// V02, one game's saves (r08-v02): the head (cover, title, «{console} · what it has saved»,
// «Dettagli del gioco»); «Salvataggi rapidi» as slot tiles (SaveSlot: play, export, delete, the
// automatic slot's details); the card «Salvataggio del gioco» (when it last changed and its size,
// «Importa…» into this game, «Esporta…»); «Backup del salvataggio del gioco», newest first, each
// with «Ripristina» (E04's Banner first when an unreadable in-game save was set aside).
// A deleted slot gives the focus to its neighbour (the next slot with actions, else the one
// before, else the panel's first control) once the saves are loaded again.
import { computed, nextTick, ref, watch } from 'vue'
import { useI18n } from '@/i18n/typed'
import { ArchiveRestore, Download, Info, Upload } from '@lucide/vue'
import type { GameSaves, LibraryGame } from '@/emu'
import { sizeLabel, whenLabel } from '@/i18n/labels'
import { Banner, BannerTone } from '@/design-system/components/banner'
import { Button, ButtonEmphasis, ButtonSize } from '@/design-system/components/button'
import {
  Card,
  CardFacts,
  CardText,
  CardTitle,
  CardTitleKind,
} from '@/design-system/components/card'
import { CoverSize, GameCover } from '@/design-system/components/game-cover'
import { LabelledBlock } from '@/design-system/components/labelled-block'
import { List, ListItem } from '@/design-system/components/list'
import { SlotTiles } from '@/design-system/components/slot-tile'
import { focusInitial } from '@/nav'
import { coverOf } from './savesModel'
import SaveSlot from './SaveSlot.vue'
import SavesPanel, { type PanelForm } from './SavesPanel.vue'

const props = defineProps<{
  game: LibraryGame
  saves: GameSaves
  /** What the game has saved, as the list says it. */
  detail: string
  form: PanelForm
  device: 'desk' | 'phone' | 'tv'
  /** The in-game save's export is running: its button turns. */
  exporting?: boolean
  /** The backup being restored (its name): its button turns. */
  restoring?: string | null
}>()
const emit = defineEmits<{
  back: []
  openDetails: []
  exportInGame: []
  /** «Importa…» on the in-game save: the import, for this game. */
  importHere: []
  /** «Gioca da qui» on a quick save. */
  play: [slot: number]
  restore: [name: string]
  /** A slot was deleted: the saves are out of date. */
  changed: []
}>()

const { t } = useI18n()

const lead = computed(() =>
  t('saves.gameMeta', { console: t(`console.${props.game.console}`), meta: props.detail }),
)
const inGameValue = computed(() =>
  props.saves.inGame
    ? t('saves.inGameValue', {
        when: whenLabel(props.saves.inGame.modified ?? 0),
        size: sizeLabel(props.saves.inGame.size),
      })
    : t('saves.noInGame'),
)
const touch = computed(() => props.device === 'phone')

// ---- The focus after a delete ----

const root = ref<HTMLElement | null>(null)
// The deleted slot and its game: a reload that failed leaves it set, and another game's saves
// arriving later must not take the focus from the list (rule 7).
let focusAfter: { slot: number; game: string } | null = null

function deleted(slot: number) {
  focusAfter = { slot, game: props.game.id }
  emit('changed')
}

watch(
  () => props.saves,
  async () => {
    const after = focusAfter
    focusAfter = null
    if (after?.game !== props.game.id) return
    const { slot } = after
    await nextTick()
    const el = root.value
    if (!el) return
    const tiles = [...el.querySelectorAll<HTMLElement>('[data-save-slot]')]
    const at = tiles.findIndex(x => x.dataset.saveSlot === String(slot))
    const withActions = (x: HTMLElement) => x.querySelector<HTMLElement>('button')
    const next =
      tiles.slice(at + 1).find(withActions) ??
      tiles.slice(0, Math.max(at, 0)).reverse().find(withActions)
    const button = next ? withActions(next) : null
    if (button) button.focus()
    else focusInitial(el)
  },
)
</script>

<template>
  <div ref="root" class="contents">
    <SavesPanel :title="game.title" :lead="lead" :form="form" @back="emit('back')">
      <template #cover>
        <GameCover v-bind="coverOf(game)" :size="CoverSize.Row" />
      </template>
      <template #action>
        <Button
          :emphasis="ButtonEmphasis.Low"
          :size="ButtonSize.Small"
          :icon="Info"
          @click="emit('openDetails')"
        >
          {{ t('saves.details') }}
        </Button>
      </template>

      <LabelledBlock
        :title="t('saves.quickBlock')"
        :aside="touch ? undefined : t('saves.quickAside')"
        :note="touch ? t('saves.quickAside') : undefined"
      >
        <SlotTiles v-if="saves.quick.length">
          <SaveSlot
            v-for="q in saves.quick"
            :key="q.slot"
            :game="game"
            :quick="q"
            :device="device"
            :landscape="form === 'split'"
            @play="slot => emit('play', slot)"
            @deleted="deleted"
          />
        </SlotTiles>
        <CardText v-else>{{ t('saves.noQuick') }}</CardText>
      </LabelledBlock>

      <Card as="section">
        <CardTitle :kind="CardTitleKind.Overline" as="h2">{{ t('saves.inGameCard') }}</CardTitle>
        <CardText>{{ t('saves.inGameText') }}</CardText>
        <CardFacts :facts="[{ label: t('saves.inGameModified'), value: inGameValue }]" />
        <div class="mt-1 flex flex-wrap gap-2">
          <Button :size="ButtonSize.Small" :icon="Download" @click="emit('importHere')">
            {{ t('saves.import') }}
          </Button>
          <Button
            v-if="saves.inGame"
            :size="ButtonSize.Small"
            :icon="Upload"
            :busy="exporting"
            @click="emit('exportInGame')"
          >
            {{ t('saves.export') }}
          </Button>
        </div>
      </Card>

      <LabelledBlock :title="t('saves.backupsTitle')" :note="t('saves.backupNote')">
        <!-- E04: the unreadable in-game save was set aside. -->
        <Banner v-if="saves.broken.length" :tone="BannerTone.Warning">
          {{ t('saves.brokenNote', { file: saves.broken[0] }) }}
        </Banner>
        <List v-if="saves.backups.length">
          <ListItem
            v-for="b in saves.backups"
            :key="b.name"
            as="div"
            :title="whenLabel(b.at)"
            :sub="t(`saves.reason.${b.reason}`)"
          >
            <template #trail>
              <Button
                :emphasis="ButtonEmphasis.Low"
                :size="ButtonSize.Small"
                :icon="ArchiveRestore"
                :busy="restoring === b.name"
                :aria-label="t('saves.restoreName', { when: whenLabel(b.at) })"
                @click="emit('restore', b.name)"
              >
                {{ t('saves.restore') }}
              </Button>
            </template>
          </ListItem>
        </List>
        <CardText v-else>{{ t('saves.noBackups') }}</CardText>
      </LabelledBlock>
    </SavesPanel>
  </div>
</template>
