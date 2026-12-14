<script setup lang="ts">
// A game's cheats (L08, #287): the game details' «Cheat» tab and the quick menu's «Cheat» page.
// A functional placeholder until L08 is designed: the game's cheats with a switch each and
// «Rimuovi», then a card to add one (name, code) or import a RetroArch .cht file. Every change saves the whole list (the backend sends the enabled codes to
// the game at once if it is open) and shows what was saved. On a console whose emulator takes no
// cheats (the 3DS) the tab says why and offers nothing.
//
// Controller / keyboard: the shell's nav scope; the switches take A, the fields type.
import { computed, onMounted, ref, watch } from 'vue'
import { FileUp, Plus, Trash2 } from '@lucide/vue'
import { useI18n } from '@/i18n/typed'
import { emu, type Cheat, type GameId } from '@/emu'
import { useErrorSink, useToasts } from '@/composables/useToasts'
import { Button, ButtonSize, ButtonVariant } from '@/design-system-legacy/components/button'
import { Heading, HeadingVariant } from '@/design-system-legacy/components/heading'
import { Input, InputVariant } from '@/design-system-legacy/components/input'
import { Switch } from '@/design-system-legacy/components/switch'
import DetailsAction from './DetailsAction.vue'
import DetailsCard from './DetailsCard.vue'
import { added, cheatTitle, hasCode, removed, switched } from './cheatList'

const props = defineProps<{ gameId: GameId }>()

const { t } = useI18n()
const failWith = useErrorSink()
const toasts = useToasts()

const supported = ref(true)
const list = ref<Cheat[] | null>(null)
/** The action under way: its button shows it is working. */
const busy = ref<'add' | 'import' | null>(null)
const name = ref('')
const code = ref('')

async function load() {
  const id = props.gameId
  try {
    const got = await emu.cheats.get(id)
    // Rule 7: the details show another game now.
    if (props.gameId !== id) return
    supported.value = got.supported
    list.value = got.cheats
  } catch (e) {
    if (props.gameId === id) failWith(e)
  }
}
watch(() => props.gameId, load)
onMounted(load)

/** The saves go to the backend one after another; the last one's answer is what the list shows. */
let tail: Promise<unknown> = Promise.resolve()
let queued = 0

/**
 * Saves `next` as the game's cheats; true when saved. The list shows `next` at once (so a second
 * press starts from it) and, when the last save is done, what the backend kept; after a failure,
 * what the backend has.
 */
async function save(next: Cheat[]): Promise<boolean> {
  const id = props.gameId
  list.value = next
  queued++
  const run = tail.then(() => emu.cheats.set(id, next))
  // A failed save does not stop the ones after it; its error is reported below.
  tail = run.catch(() => undefined)
  try {
    const saved = await run
    queued--
    if (props.gameId === id && queued === 0) list.value = saved
    return true
  } catch (e) {
    queued--
    if (props.gameId === id) {
      failWith(e)
      if (queued === 0) await load()
    }
    return false
  }
}

// `save` reports its own failure (`failWith`): what it resolves is not needed here.
const toggle = (index: number, on: boolean) =>
  list.value && void save(switched(list.value, index, on))
/** Removes a cheat and says so once it is saved (a failure says itself through `save`). */
async function remove(index: number) {
  if (!list.value) return
  if (await save(removed(list.value, index))) toasts.notify(t('details.cheats.removedToast'))
}

const canAdd = computed(() => hasCode(code.value) && busy.value === null)
async function add() {
  if (!list.value || !canAdd.value) return
  busy.value = 'add'
  if (await save(added(list.value, name.value, code.value))) {
    name.value = ''
    code.value = ''
    toasts.notify(t('details.cheats.addedToast'))
  }
  busy.value = null
}

async function importFile() {
  const id = props.gameId
  const before = list.value?.length ?? 0
  busy.value = 'import'
  try {
    const got = await emu.cheats.import(id)
    if (got && props.gameId === id) {
      list.value = got
      const n = got.length - before
      toasts.notify(t('details.cheats.imported', { n }, n))
    }
  } catch (e) {
    if (props.gameId === id) failWith(e)
  } finally {
    busy.value = null
  }
}
</script>

<template>
  <div class="flex flex-col gap-legacy-8">
    <p class="m-legacy-0 text-legacy-ink-muted">
      {{ supported ? t('details.cheats.lead') : t('details.cheats.unsupported') }}
    </p>
    <template v-if="supported && list">
      <DetailsCard
        v-if="list.length"
        class="divide-y divide-legacy-line overflow-hidden p-legacy-0 touch:p-legacy-0"
      >
        <div
          v-for="(c, i) in list"
          :key="i"
          class="flex items-center gap-legacy-10 px-legacy-12 py-legacy-8 touch:px-legacy-14"
        >
          <Switch
            :model-value="c.enabled"
            :aria-label="cheatTitle(c)"
            @update:model-value="(on: boolean) => toggle(i, on)"
          />
          <div class="flex min-w-legacy-0 flex-1 flex-col gap-legacy-2">
            <span class="truncate font-legacy-medium">{{ cheatTitle(c) }}</span>
            <span
              v-if="c.name"
              class="truncate font-legacy-mono text-legacy-caption text-legacy-ink-muted"
            >
              {{ c.code }}
            </span>
          </div>
          <!-- «Remove» could be misread as an icon alone (#104): icon + words. -->
          <Button
            :variant="ButtonVariant.GhostRegular"
            :size="ButtonSize.Small"
            :icon="Trash2"
            class="flex-none"
            @click="remove(i)"
          >
            {{ t('details.cheats.remove') }}
          </Button>
        </div>
      </DetailsCard>
      <p v-else class="m-legacy-0 text-legacy-ink-muted">{{ t('details.cheats.empty') }}</p>

      <DetailsCard class="flex flex-col gap-legacy-8">
        <Heading as="h2" :variant="HeadingVariant.Overline">{{
          t('details.cheats.addTitle')
        }}</Heading>
        <Input
          v-model="name"
          :variant="InputVariant.Block"
          :placeholder="t('details.cheats.name')"
          :aria-label="t('details.cheats.name')"
        />
        <Input
          v-model="code"
          multiline
          :variant="InputVariant.Area"
          class="font-legacy-mono"
          :placeholder="t('details.cheats.code')"
          :aria-label="t('details.cheats.code')"
        />
        <div class="flex flex-wrap gap-legacy-8">
          <DetailsAction :icon="Plus" :disabled="!canAdd" :loading="busy === 'add'" @click="add">
            {{ t('details.cheats.add') }}
          </DetailsAction>
          <DetailsAction
            :icon="FileUp"
            :disabled="busy !== null"
            :loading="busy === 'import'"
            @click="importFile"
          >
            {{ t('details.cheats.import') }}
          </DetailsAction>
        </div>
      </DetailsCard>
    </template>
  </div>
</template>
