<script setup lang="ts">
// A game's cheats (L08, #287): the game details' «Cheat» tab and the quick menu's «Cheat» page.
// No frame (Ridisegno 16): composed like the details' other tabs. A LabelledBlock («Cheat», its
// title shown only in the details: the quick menu's page names it already; the lead as its note)
// with the game's cheats as SettingRows, a Switch each and «Rimuovi» (icon and words, #104), then
// the data Card «Aggiungi un cheat» (name, code one per line) and «Importa un file .cht». Every
// change saves the whole list (the backend sends the enabled codes to the game at once if it is
// open) and shows what was saved. On a console whose emulator takes no cheats (the 3DS) the
// block says why and offers nothing.
//
// Controller / keyboard: the shell's nav scope; the switches take A, the fields type. «Rimuovi»
// leaves the focus on the row now in its place (the previous one at the end; with none left,
// «Aggiungi un cheat»'s name field).
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { FileUp, Plus, Trash2 } from '@lucide/vue'
import { useI18n } from '@/i18n/typed'
import { emu, type Cheat, type GameId } from '@/emu'
import { useDeviceLayout } from '@/composables/useDeviceLayout'
import { useErrorSink, useToasts } from '@/composables/useToasts'
import { Button, ButtonEmphasis, ButtonSize } from '@/design-system/components/button'
import { Card, CardTitle, CardTitleKind } from '@/design-system/components/card'
import { EmptyState, EmptyStateShape } from '@/design-system/components/empty-state'
import { Field } from '@/design-system/components/field'
import { Input, TextArea } from '@/design-system/components/input'
import { LabelledBlock } from '@/design-system/components/labelled-block'
import { List } from '@/design-system/components/list'
import { SettingLayout, SettingRow } from '@/design-system/components/setting-row'
import { Switch } from '@/design-system/components/switch'
import { Text, TextTone } from '@/design-system/components/text'
import { added, cheatTitle, hasCode, removed, switched } from './cheatList'

const props = defineProps<{
  gameId: GameId
  /** The block's title shown (the details); the quick menu's page has its own. */
  titled?: boolean
}>()

const { t } = useI18n()
const failWith = useErrorSink()
const toasts = useToasts()
// «Rimuovi» and the Switch beside the name; on the phone under it (Card 19: beside, in the
// quick menu's narrow sheet and side panel they overran the row and the codes broke on every
// word).
const { touchDensity } = useDeviceLayout()
const rowLayout = computed(() => (touchDensity.value ? SettingLayout.Beside : SettingLayout.Keep))

const supported = ref(true)
const lead = computed(() =>
  t(supported.value ? 'details.cheats.lead' : 'details.cheats.unsupported'),
)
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
  const saved = save(removed(list.value, index))
  void nextTick(() => keepFocus(index))
  if (await saved) toasts.notify(t('details.cheats.removedToast'))
}

const root = ref<HTMLElement | null>(null)
/** A focus the removed row took with it goes to the row now in its place (the previous one at the
 * end); with none left, to «Aggiungi un cheat»'s first field. */
function keepFocus(index: number) {
  const at = document.activeElement
  if (at && at !== document.body && at.isConnected) return
  const rows = root.value?.querySelectorAll<HTMLElement>('[data-slot="ed-setting"]') ?? []
  const row = rows[Math.min(index, rows.length - 1)]
  ;(
    row?.querySelector<HTMLElement>('button') ??
    root.value?.querySelector<HTMLElement>('[data-cheat-add]')
  )?.focus()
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
  <div ref="root" class="flex flex-col gap-(--d-block-gap)">
    <!-- The quick menu's page names it already: the lead alone, the block's head hidden (its
         title stays for the screen reader). -->
    <Text v-if="!titled" :tone="TextTone.Muted">{{ lead }}</Text>
    <LabelledBlock
      v-if="titled || (supported && list)"
      :title="t('details.tabs.cheats')"
      :hide-title="!titled"
      :note="titled ? lead : undefined"
    >
      <template v-if="supported && list">
        <List v-if="list.length">
          <SettingRow
            v-for="(c, i) in list"
            :key="i"
            :title="cheatTitle(c)"
            :desc="c.name ? c.code : undefined"
            :layout="rowLayout"
          >
            <template #default="{ labelledby, describedby }">
              <!-- «Rimuovi» could be misread as an icon alone (#104): icon and words. -->
              <Button
                :emphasis="ButtonEmphasis.Low"
                :size="ButtonSize.Small"
                :icon="Trash2"
                @click="remove(i)"
              >
                {{ t('details.cheats.remove') }}
              </Button>
              <Switch
                :model-value="c.enabled"
                :labelledby="labelledby"
                :describedby="describedby"
                @update:model-value="(on: boolean) => toggle(i, on)"
              />
            </template>
          </SettingRow>
        </List>
        <EmptyState
          v-else
          :shape="EmptyStateShape.Compact"
          :title="t('details.cheats.emptyTitle')"
          :text="t('details.cheats.empty')"
        />
      </template>
    </LabelledBlock>

    <Card v-if="supported && list" as="section">
      <CardTitle :kind="CardTitleKind.Overline" as="h3">{{
        t('details.cheats.addTitle')
      }}</CardTitle>
      <Field v-slot="{ id }" :label="t('details.cheats.name')">
        <Input :id="id" v-model="name" data-cheat-add />
      </Field>
      <Field
        v-slot="{ id, describedby }"
        :label="t('details.cheats.codeLabel')"
        :help="t('details.cheats.codeHelp')"
      >
        <TextArea :id="id" v-model="code" class="font-mono" :aria-describedby="describedby" />
      </Field>
      <div class="flex flex-wrap gap-2">
        <Button
          :size="ButtonSize.Small"
          :icon="Plus"
          :disabled="!canAdd"
          :busy="busy === 'add'"
          @click="add"
        >
          {{ t('details.cheats.add') }}
        </Button>
        <Button
          :size="ButtonSize.Small"
          :icon="FileUp"
          :disabled="busy !== null"
          :busy="busy === 'import'"
          @click="importFile"
        >
          {{ t('details.cheats.import') }}
        </Button>
      </div>
    </Card>
  </div>
</template>
