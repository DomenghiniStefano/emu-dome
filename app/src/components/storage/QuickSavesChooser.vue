<script setup lang="ts">
// «Spazio › Salvataggi rapidi» (r12-t01-spazio-p «Scegli i salvataggi rapidi»): every game's quick
// saves, the heaviest games first, one list per game (named by it): the game's row (its cover, its
// box on when all its slots are, the dash when some) and a row per slot («Automatico», «Slot 3»;
// when and how much). Each row is a checkbox: A or a press toggles it. «Elimina N · 24 MB» asks
// first and deletes only the quick saves picked: never a game's in-game save. The open game's are
// refused by Rust (`saveGameOpen`).
import { computed, onMounted, ref } from 'vue'
import { useI18n } from '@/i18n/typed'
import { Trash2 } from '@lucide/vue'
import { emu, type StorageQuickGame } from '@/emu'
import { EmptyState, EmptyStateShape } from '@/design-system/components/empty-state'
import { CoverSize, GameCover } from '@/design-system/components/game-cover'
import { List, ListItem } from '@/design-system/components/list'
import { useErrorSink, useToasts } from '@/composables/useToasts'
import { sizeLabel, whenLabel } from '@/i18n/labels'
import { latest } from '@/lib/latest'
import { library } from '@/lib/library'
import { coverOf } from '@/components/cover/coverOf'
import { useSlotName } from '@/components/saves/useSlotName'
import StorageConfirm from './StorageConfirm.vue'
import StorageDeleteBar from './StorageDeleteBar.vue'
import {
  byWeight,
  gamePicked,
  pickKey,
  pickedBytes,
  pickedSlots,
  rowChecked,
  toggleGame,
} from './storage'

const emit = defineEmits<{ changed: [] }>()
const { t } = useI18n()
const toasts = useToasts()
const failWith = useErrorSink()
const slotName = useSlotName()

const games = ref<StorageQuickGame[] | null>(null)
const picked = ref<Set<string>>(new Set())
const asking = ref(false)
/** The count the question says, kept while the dialog fades out (the choice is cleared at once). */
const shownCount = ref(0)
const busy = ref(false)
const loads = latest()

async function load() {
  const fresh = loads.next()
  try {
    const list = await emu.storage.quickSaves()
    if (fresh()) games.value = byWeight(list)
  } catch (e) {
    if (fresh()) failWith(e)
  }
}
onMounted(load)

const entryOf = (g: StorageQuickGame) => library.games.find(x => x.id === g.id)
const titleOf = (g: StorageQuickGame) => entryOf(g)?.title ?? t('storage.quick.unknownGame')
/** A game no longer in the library keeps its row, on the generated cover. */
const coverFor = (g: StorageQuickGame) => {
  const entry = entryOf(g)
  return entry ? coverOf(entry) : { color: '' }
}
const chosen = computed(() => pickedSlots(games.value ?? [], picked.value))
const chosenBytes = computed(() => pickedBytes(games.value ?? [], picked.value))
const label = computed(() =>
  chosen.value.length === 0
    ? t('storage.quick.deleteNone')
    : t('storage.quick.delete', { n: chosen.value.length, size: sizeLabel(chosenBytes.value) }),
)

function toggle(key: string) {
  const next = new Set(picked.value)
  if (next.has(key)) next.delete(key)
  else next.add(key)
  picked.value = next
}

// The question stays open while the deletion runs (its button turns); the way out is ignored
// meanwhile, and a second press cannot start a second deletion.
async function remove() {
  if (busy.value) return
  busy.value = true
  try {
    const n = await emu.storage.deleteQuick(chosen.value)
    toasts.notify(t('storage.quick.deleted', { n }, n))
  } catch (e) {
    failWith(e)
  } finally {
    busy.value = false
    asking.value = false
    picked.value = new Set()
    emit('changed')
    await load()
  }
}
function ask() {
  shownCount.value = chosen.value.length
  asking.value = true
}
function cancelAsk() {
  if (!busy.value) asking.value = false
}
</script>

<template>
  <div class="flex flex-col gap-3">
    <EmptyState
      v-if="games && games.length === 0"
      :shape="EmptyStateShape.Compact"
      :title="t('storage.quick.none')"
    />
    <List v-for="(g, gi) in games ?? []" :key="g.id" role="group" :aria-label="titleOf(g)">
      <ListItem
        :checked="rowChecked(gamePicked(g, picked))"
        :title="titleOf(g)"
        :data-nav-initial="gi === 0 ? '' : undefined"
        @click="picked = toggleGame(g, picked)"
      >
        <template #lead>
          <GameCover
            v-bind="coverFor(g)"
            :title="titleOf(g)"
            :size="CoverSize.Thumb"
            aria-hidden="true"
          />
        </template>
      </ListItem>
      <ListItem
        v-for="s in g.slots"
        :key="s.slot"
        :checked="picked.has(pickKey(g.id, s.slot))"
        :title="slotName(s.slot)"
        :sub="
          s.savedAt !== null
            ? t('storage.quick.slotLine', { when: whenLabel(s.savedAt), size: sizeLabel(s.size) })
            : sizeLabel(s.size)
        "
        @click="toggle(pickKey(g.id, s.slot))"
      />
    </List>
    <StorageDeleteBar
      v-if="games && games.length > 0"
      :label
      :none="chosen.length === 0"
      :busy
      @press="ask"
    />
    <StorageConfirm
      v-model:open="asking"
      :title="t('storage.quick.askTitle', { n: shownCount }, shownCount)"
      :text="t('storage.quick.askText')"
      :confirm="t('storage.quick.askConfirm')"
      :icon="Trash2"
      :busy
      @confirm="remove"
      @cancel="cancelAsk"
    />
  </div>
</template>
