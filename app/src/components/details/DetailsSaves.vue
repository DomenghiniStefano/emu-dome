<script setup lang="ts">
// Game details › «Salvataggi» (L05, #120; Screens r03 L04 / L05): first this game's saves on
// Google Drive (GameCloudRow, #190; the frame does not draw it), then «Salvataggi rapidi» as slot
// tiles (Saves' SaveSlot: «Gioca da qui», the Menu «…» with «Esporta…» and «Elimina lo slot…», the
// automatic slot's Dialog), beside them the data Card «Salvataggio del gioco» (its last change,
// «Importa…» into this game, «Esporta…») and «Backup del salvataggio del gioco», newest first,
// each with «Ripristina» (E04's Banner first when an unreadable save was set aside).
// The desktop and TV in two columns (1fr · 420, TV 760: `--d-details-saves-cols`), the phone one.
// The Card's actions: «Mostra i backup» (the Saves section; unavailable with no backup, the note
// says why), «Importa…», and «Esporta…» once the game has written a save. Nothing saved yet (r03
// «senza salvataggi»): the empty state for the quick saves, the Card says the game has not
// written a save.
// A deleted slot gives the focus to its neighbour once the saves are loaded again.
//
// Controller / keyboard: the shell's nav scope; the slots' Menu and Dialogs open their own.
import { computed, nextTick, onMounted, ref, useId, watch } from 'vue'
import { useI18n } from '@/i18n/typed'
import { ArchiveRestore, Download, History as HistoryIcon, Upload } from '@lucide/vue'
import { emu, type GameSaves, type LibraryGame } from '@/emu'
import { useErrorSink, useToasts } from '@/composables/useToasts'
import { useDeviceLayout } from '@/composables/useDeviceLayout'
import { sizeLabel, whenLabel } from '@/i18n/labels'
import { uiMode } from '@/composables/useUiMode'
import { Banner, BannerTone } from '@/design-system/components/banner'
import { Button, ButtonEmphasis, ButtonSize } from '@/design-system/components/button'
import {
  Card,
  CardFacts,
  CardText,
  CardTextKind,
  CardTitle,
  CardTitleKind,
} from '@/design-system/components/card'
import { EmptyState, EmptyStateShape } from '@/design-system/components/empty-state'
import { FieldNote } from '@/design-system/components/field'
import { LabelledBlock } from '@/design-system/components/labelled-block'
import { List, ListItem } from '@/design-system/components/list'
import { SlotTiles } from '@/design-system/components/slot-tile'
import { focusInitial } from '@/nav'
import SaveSlot from '@/components/saves/SaveSlot.vue'
import { focusNeighbourSlot } from '@/components/saves/savesFocus'
import { loadGameSaves } from './gameSaves'
import GameCloudRow from './GameCloudRow.vue'

const props = defineProps<{ game: LibraryGame }>()
const emit = defineEmits<{
  /** «Gioca da qui» on a slot. */
  play: [slot: number]
  /** «Mostra i backup»: the Saves section on this game. */
  backups: []
  /** «Importa…»: the Saves section's import, for this game. */
  import: []
  /** A quick save was deleted or a backup restored: «Riprendi» may change. */
  changed: []
  /** The Cloud row's way to sign in. */
  cloud: []
}>()

const { t } = useI18n()
const toasts = useToasts()
const failWith = useErrorSink()
const { touchDensity, portrait } = useDeviceLayout()
const device = computed(() => (touchDensity.value ? 'phone' : uiMode.tv ? 'tv' : 'desk'))
const noteId = useId()

const saves = ref<GameSaves | null>(null)

async function load() {
  const id = props.game.id
  try {
    const loaded = await loadGameSaves(props.game)
    // Rule 7: the details show another game now; its own load shows.
    if (props.game.id === id) saves.value = loaded
  } catch (e) {
    if (props.game.id === id) failWith(e)
  }
}
watch(
  () => `${props.game.id}:${props.game.lastPlayed}`,
  () => void load(),
)
onMounted(load)

const inGameValue = computed(() => {
  const g = saves.value?.inGame
  return g
    ? t('saves.inGameValue', { when: whenLabel(g.modified ?? 0), size: sizeLabel(g.size) })
    : ''
})
const hasBackups = computed(() => !!saves.value?.backups.length)

// ---- Export, restore ----
/** The export is running: its button turns, a second press is ignored. */
const exporting = ref(false)
async function exportInGame() {
  if (exporting.value) return
  exporting.value = true
  try {
    if (await emu.saves.export(props.game.id, { kind: 'inGame' }))
      toasts.notify(t('saves.exported'))
  } catch (e) {
    failWith(e)
  } finally {
    exporting.value = false
  }
}

/** The backup being restored (its button turns), its name. */
const restoring = ref<string | null>(null)
async function restore(name: string) {
  if (restoring.value !== null) return
  restoring.value = name
  try {
    await emu.saves.restore(props.game.id, name)
    toasts.notify(t('saves.restored'))
  } catch (e) {
    failWith(e)
  } finally {
    restoring.value = null
  }
  await load()
  emit('changed')
}

// ---- The focus after a delete ----
const root = ref<HTMLElement | null>(null)
// The deleted slot and its game: another game's saves arriving later must not move the focus.
let focusAfter: { slot: number; game: string } | null = null
async function deleted(slot: number) {
  focusAfter = { slot, game: props.game.id }
  await load()
  emit('changed')
}
watch(saves, async () => {
  const after = focusAfter
  focusAfter = null
  if (after?.game !== props.game.id) return
  await nextTick()
  const el = root.value
  if (el && !focusNeighbourSlot(el, after.slot)) focusInitial(el)
})
</script>

<template>
  <div ref="root" class="grid grid-cols-(--d-details-saves-cols) items-start gap-(--d-block-gap)">
    <GameCloudRow class="col-span-full" :game="game" @cloud="emit('cloud')" />

    <LabelledBlock
      :title="t('saves.quickBlock')"
      :aside="touchDensity ? undefined : t('saves.quickAside')"
      :note="touchDensity ? t('saves.quickAside') : undefined"
    >
      <SlotTiles v-if="saves?.quick.length">
        <SaveSlot
          v-for="q in saves.quick"
          :key="q.slot"
          :game="game"
          :quick="q"
          :device="device"
          :landscape="touchDensity && !portrait"
          @play="slot => emit('play', slot)"
          @deleted="deleted"
        />
      </SlotTiles>
      <EmptyState
        v-else-if="saves"
        :shape="EmptyStateShape.Compact"
        :title="t('details.saves.noQuickTitle')"
        :text="t('details.saves.noQuickText')"
      />
    </LabelledBlock>

    <div v-if="saves" class="flex min-w-0 flex-col gap-(--d-block-gap)">
      <Card as="section">
        <CardTitle :kind="CardTitleKind.Overline" as="h2">{{ t('saves.inGameCard') }}</CardTitle>
        <template v-if="saves.inGame">
          <CardText>{{ t('saves.inGameText') }}</CardText>
          <CardFacts :facts="[{ label: t('saves.inGameModified'), value: inGameValue }]" />
        </template>
        <CardText v-else :kind="CardTextKind.Value">{{ t('saves.noInGame') }}</CardText>
        <div class="mt-1 flex flex-wrap gap-2">
          <Button
            :size="ButtonSize.Small"
            :icon="HistoryIcon"
            :disabled="!hasBackups"
            :aria-describedby="hasBackups ? undefined : noteId"
            @click="emit('backups')"
          >
            {{ t('details.saves.showBackups') }}
          </Button>
          <Button :size="ButtonSize.Small" :icon="Download" @click="emit('import')">
            {{ t('saves.import') }}
          </Button>
          <Button
            v-if="saves.inGame"
            :size="ButtonSize.Small"
            :icon="Upload"
            :busy="exporting"
            @click="exportInGame"
          >
            {{ t('saves.export') }}
          </Button>
          <FieldNote v-if="!hasBackups" :id="noteId" class="basis-full">
            {{ t('saves.noBackups') }}
          </FieldNote>
        </div>
      </Card>

      <LabelledBlock
        v-if="hasBackups || saves.broken.length"
        :title="t('saves.backupsTitle')"
        :note="t('saves.backupNote')"
      >
        <!-- E04: the unreadable in-game save was set aside. -->
        <Banner v-if="saves.broken.length" :tone="BannerTone.Warning">
          {{ t('saves.brokenNote', { file: saves.broken[0] }) }}
        </Banner>
        <List v-if="hasBackups">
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
                @click="restore(b.name)"
              >
                {{ t('saves.restore') }}
              </Button>
            </template>
          </ListItem>
        </List>
      </LabelledBlock>
    </div>
  </div>
</template>
