<script setup lang="ts">
// «Spazio › Screenshot» (r12-t01-spazio-p «Scegli gli screenshot»): each game's screenshots, newest
// first, in a block named by the game: a grid of choice cards (the picture, its date under it, the
// check in the corner when picked), each a checkbox that A or a press toggles. «Elimina N» asks
// first and deletes only the shots picked. A cover made from a screenshot is a copy of its own: it
// stays. Two columns on the phone (the frame); the desktop and TV (no frame) take as many columns
// as the stat tiles' grid fits, with the density's gutter.
import { computed, onMounted, ref } from 'vue'
import { useI18n } from '@/i18n/typed'
import { Trash2 } from '@lucide/vue'
import { emu, type GameId, type GameScreenshot, type StorageScreenshotCount } from '@/emu'
import { ChoiceCard } from '@/design-system/components/card'
import { EmptyState, EmptyStateShape } from '@/design-system/components/empty-state'
import { LabelledBlock } from '@/design-system/components/labelled-block'
import { useErrorSink, useToasts } from '@/composables/useToasts'
import { whenLabel } from '@/i18n/labels'
import { latest } from '@/lib/latest'
import { library } from '@/lib/library'
import StorageConfirm from './StorageConfirm.vue'
import StorageDeleteBar from './StorageDeleteBar.vue'
import { pickKey } from './storage'

const props = defineProps<{ games: StorageScreenshotCount[] }>()
const emit = defineEmits<{ changed: [] }>()
const { t } = useI18n()
const toasts = useToasts()
const failWith = useErrorSink()

interface GameShots {
  id: GameId
  shots: GameScreenshot[]
}
const groups = ref<GameShots[] | null>(null)
const picked = ref<Set<string>>(new Set())
const asking = ref(false)
/** The count the question says, kept while the dialog fades out (the choice is cleared at once). */
const shownCount = ref(0)
const busy = ref(false)
const loads = latest()

async function load() {
  const fresh = loads.next()
  try {
    const all = await Promise.all(
      props.games.map(async g => ({ id: g.id, shots: await emu.library.screenshots(g.id) })),
    )
    if (fresh()) groups.value = all.filter(g => g.shots.length > 0)
  } catch (e) {
    if (fresh()) failWith(e)
  }
}
onMounted(load)

const titleOf = (id: GameId) =>
  library.games.find(x => x.id === id)?.title ?? t('storage.quick.unknownGame')
const count = computed(() => picked.value.size)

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
  let n = 0
  try {
    for (const g of groups.value ?? []) {
      const names = g.shots.filter(s => picked.value.has(pickKey(g.id, s.name))).map(s => s.name)
      if (names.length > 0) n += await emu.storage.deleteScreenshots(g.id, names)
    }
    toasts.notify(t('storage.shots.deleted', { n }, n))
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
  shownCount.value = count.value
  asking.value = true
}
function cancelAsk() {
  if (!busy.value) asking.value = false
}
</script>

<template>
  <div class="flex flex-col gap-(--d-block-gap)">
    <EmptyState
      v-if="groups && groups.length === 0"
      :shape="EmptyStateShape.Compact"
      :title="t('storage.shots.none')"
    />
    <LabelledBlock v-for="(g, gi) in groups ?? []" :key="g.id" :title="titleOf(g.id)">
      <div
        role="group"
        :aria-label="titleOf(g.id)"
        class="grid grid-cols-stats gap-layout-gutter touch:grid-cols-2 touch:gap-layout-gutter-touch tv:grid-cols-stats-tv tv:gap-layout-gutter-tv"
      >
        <ChoiceCard
          v-for="(s, si) in g.shots"
          :key="s.name"
          :checked="picked.has(pickKey(g.id, s.name))"
          :aria-label="t('library.cover.shots.taken', { date: whenLabel(s.takenAt) })"
          :text="whenLabel(s.takenAt)"
          :data-nav-initial="gi === 0 && si === 0 ? '' : undefined"
          @click="toggle(pickKey(g.id, s.name))"
        >
          <template #media>
            <img class="block size-full object-contain" :src="s.url" alt="" loading="lazy" />
          </template>
        </ChoiceCard>
      </div>
    </LabelledBlock>
    <StorageDeleteBar
      v-if="groups && groups.length > 0"
      :label="count === 0 ? t('storage.shots.deleteNone') : t('storage.shots.delete', { n: count })"
      :none="count === 0"
      :busy
      @press="ask"
    />
    <StorageConfirm
      v-model:open="asking"
      :title="t('storage.shots.askTitle', { n: shownCount }, shownCount)"
      :text="t('storage.shots.askText')"
      :confirm="t('storage.shots.askConfirm')"
      :icon="Trash2"
      :busy
      @confirm="remove"
      @cancel="cancelAsk"
    />
  </div>
</template>
