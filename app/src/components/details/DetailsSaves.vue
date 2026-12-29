<script setup lang="ts">
// Game details › «Salvataggi» (L05, #120; package SCHERMATE.md «L04 / L05 · Scheda Salvataggi»,
// a03-000 … a03-002, a03-026 … a03-031): first this game's saves on Google Drive (GameCloudRow,
// #190; not in the frames, kept), then two blocks, side by side on the desktop and TV (1fr · 420,
// TV 760: `--d-details-saves-cols`, bundle.css `.ed-gamesaves`), one column on the phone:
// - «Salvataggi rapidi»: the full slots as a SlotList (`ed-slotlist--game`), newest first, the 3
//   newest and «Mostra altri N» / «Mostra meno» (the list keeps the focus on it; in TV, A takes
//   it to the first slot shown). Each row is Saves' SaveSlot as a row: the row opens the slot's
//   details (V03), «Gioca da qui», «…» (Esporta…, Elimina lo slot…). None yet: the compact
//   EmptyState with `ed-illo--saves`.
// - «Salvataggio del gioco»: E04's Banner first when an unreadable save was set aside; a List
//   with the in-game save (when it last changed, «Ultima modifica · size», «Esporta…») or «Non hai
//   ancora salvato dal menu del gioco.», then «Importa un salvataggio…» › (V05 with this game
//   chosen); under it «Backup» (always open), newest first, each with «Ripristina», or the note
//   that there is none yet.
// A deleted slot gives the focus to the row now in its place once the saves are loaded again.
//
// Controller / keyboard: the shell's nav scope; the slots' Menu and Dialogs open their own.
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from '@/i18n/typed'
import { ArchiveRestore, Upload } from '@lucide/vue'
import { emu, type GameSaves, type LibraryGame } from '@/emu'
import { useErrorSink, useToasts } from '@/composables/useToasts'
import { useDeviceLayout } from '@/composables/useDeviceLayout'
import { sizeLabel, whenLabel } from '@/i18n/labels'
import { uiMode } from '@/composables/useUiMode'
import { Banner, BannerTone } from '@/design-system/components/banner'
import { Button, ButtonEmphasis, ButtonSize } from '@/design-system/components/button'
import { EmptyState, EmptyStateShape, IlloScene } from '@/design-system/components/empty-state'
import { BlockSub, LabelledBlock } from '@/design-system/components/labelled-block'
import { List, ListItem, ListItemTrail } from '@/design-system/components/list'
import { SlotList, SlotListForm } from '@/design-system/components/slot-tile'
import { Text } from '@/design-system/components/text'
import { focusInitial } from '@/nav'
import SaveSlot from '@/components/saves/SaveSlot.vue'
import { useSlotName } from '@/components/saves/useSlotName'
import { gameScopeOf } from '@/lib/gameDetails'
import { readSetting } from '@/lib/settingsModel'
import { loadGameSaves, newestQuick } from './gameSaves'
import { backupSub } from './backupSub'
import { tvSlotAt } from './tvSlotAt'
import GameCloudRow from './GameCloudRow.vue'

const props = defineProps<{ game: LibraryGame }>()
const emit = defineEmits<{
  /** «Gioca da qui» on a slot. */
  play: [slot: number]
  /** «Importa un salvataggio…»: V05, for this game. */
  import: []
  /** A quick save was deleted or a backup restored: «Riprendi» may change. */
  changed: []
  /** The Cloud row's way to sign in. */
  cloud: []
}>()

const { t } = useI18n()
const slotName = useSlotName()
const toasts = useToasts()
const failWith = useErrorSink()
const { touchDensity } = useDeviceLayout()
const device = computed(() => (touchDensity.value ? 'phone' : uiMode.tv ? 'tv' : 'desk'))

const saves = ref<GameSaves | null>(null)
const quick = computed(() => newestQuick(saves.value?.quick ?? []))
/** The automatic slot's tag: this game's `saves.autoq`, null when off. */
const autoEvery = ref<string | null>(null)

async function load() {
  const id = props.game.id
  void readSetting('saves.autoq', gameScopeOf(props.game))
    .then(row => {
      const v = row?.value
      if (props.game.id === id) autoEvery.value = typeof v === 'string' && v !== 'never' ? v : null
    })
    .catch(failWith)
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

const inGameSub = computed(() => {
  const g = saves.value?.inGame
  return g ? t('details.saves.inGameSub', { size: sizeLabel(g.size) }) : ''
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

// ---- TV's keys' bar on a slot's row ----
function trackFocus(e: FocusEvent) {
  const el = e.target instanceof Element ? e.target : null
  tvSlotAt.value = !!el?.closest('[data-slot="ed-slotrow__hit"]')
}
onBeforeUnmount(() => (tvSlotAt.value = false))

// ---- The focus after a delete ----
const root = ref<HTMLElement | null>(null)
// The deleted slot's place in the list and its game: another game's saves arriving later must not
// move the focus. The list holds the full slots only, so the deleted one is gone from it: the row
// now at its place takes the focus (the last one when it was the last), else the first control.
let focusAfter: { index: number; game: string } | null = null
async function deleted(slot: number) {
  focusAfter = { index: quick.value.findIndex(q => q.slot === slot), game: props.game.id }
  await load()
  emit('changed')
}
watch(saves, async () => {
  const after = focusAfter
  focusAfter = null
  if (after?.game !== props.game.id) return
  await nextTick()
  const el = root.value
  if (!el) return
  const rows = [...el.querySelectorAll<HTMLElement>('[data-save-slot]')]
  const row = rows[Math.min(Math.max(after.index, 0), rows.length - 1)]
  const button = row?.querySelector<HTMLElement>('button')
  if (button) button.focus()
  else focusInitial(el)
})
</script>

<template>
  <div
    ref="root"
    class="grid grid-cols-(--d-details-saves-cols) items-start gap-(--d-block-gap)"
    @focusin="trackFocus"
    @focusout="tvSlotAt = false"
  >
    <GameCloudRow class="col-span-full" :game="game" @cloud="emit('cloud')" />

    <LabelledBlock
      v-slot="{ titleId }"
      :title="t('saves.quickBlock')"
      :note="quick.length ? t('details.saves.noQuickText') : undefined"
    >
      <SlotList
        v-if="quick.length"
        :items="quick"
        :item-key="q => q.slot"
        :form="SlotListForm.Game"
        :labelledby="titleId"
        :more-label="n => t('details.saves.moreName', { n }, n)"
        :less-label="t('details.saves.lessName')"
      >
        <template #row="{ item, hidden }">
          <SaveSlot
            :hidden
            :game="game"
            :quick="item"
            :device="device"
            :auto-every="autoEvery"
            @play="slot => emit('play', slot)"
            @deleted="deleted"
          />
        </template>
      </SlotList>
      <EmptyState
        v-else-if="saves"
        :shape="EmptyStateShape.Compact"
        :illo="IlloScene.Saves"
        :title="t('details.saves.noQuickTitle')"
        :text="t('details.saves.noQuickText')"
      />
    </LabelledBlock>

    <LabelledBlock
      v-if="saves"
      :title="t('saves.inGameCard')"
      :note="t('details.saves.inGameNote')"
    >
      <!-- E04: the unreadable in-game save was set aside. -->
      <Banner v-if="saves.broken.length" :tone="BannerTone.Warning">
        {{
          t(hasBackups ? 'details.saves.brokenNote' : 'details.saves.brokenNoBackup', {
            file: saves.broken[0],
          })
        }}
      </Banner>
      <List>
        <ListItem
          v-if="saves.inGame"
          as="div"
          :title="whenLabel(saves.inGame.modified ?? 0)"
          :sub="inGameSub"
        >
          <template #trail>
            <Button
              :emphasis="ButtonEmphasis.Low"
              :size="ButtonSize.Small"
              :icon="Upload"
              :busy="exporting"
              :aria-label="t('details.saves.exportName')"
              @click="exportInGame"
            >
              {{ t('saves.export') }}
            </Button>
          </template>
        </ListItem>
        <!-- Running text, not a title: it wraps at 360 (a03-001). -->
        <ListItem v-else as="div">
          <Text>{{ t('details.saves.noInGame') }}</Text>
        </ListItem>
        <ListItem
          :title="t('saves.importOne')"
          :sub="t('details.saves.importSub')"
          :trail="ListItemTrail.Page"
          @click="emit('import')"
        />
      </List>
      <BlockSub
        v-slot="{ titleId }"
        :title="t('details.saves.backupsTitle')"
        :note="hasBackups ? t('details.saves.backupNote') : t('details.saves.noBackups')"
      >
        <List v-if="hasBackups" :aria-labelledby="titleId">
          <ListItem
            v-for="b in saves.backups"
            :key="b.name"
            as="div"
            :title="whenLabel(b.at)"
            :sub="backupSub(b, t, slotName)"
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
      </BlockSub>
    </LabelledBlock>
  </div>
</template>
