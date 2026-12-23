<script setup lang="ts">
// «Spazio» (Trello #29 S1–S3, redesign r12-t01): one page in the place of Settings › Salvataggi's
// (from its `saves.space` row, and on the phone from E13's «Libera spazio»). Its way back on top,
// title and lead; the space card; «Giochi, dal più pesante» (StorageGameRow) and «Altri dati»: the
// quick saves («Scegli…»: the chooser), the screenshots («Apri»: the gallery), the temporary files
// («Svuota…»). The phone shows «Altri dati» first (r12-t01-spazio-p), the desktop the games first
// (-d). Every deletion asks first (StorageConfirm); a game's saves are never deleted here.
// Controller: the shell's nav scope; B goes back from the chooser or the gallery to the page, then
// out (this part's own `back`, nav.ts `useNavSection`).
import { computed, nextTick, onMounted, ref } from 'vue'
import { useI18n } from '@/i18n/typed'
import { Eraser, Trash2 } from '@lucide/vue'
import type { StorageGame } from '@/emu'
import { Button, ButtonEmphasis, ButtonSize, ButtonTone } from '@/design-system/components/button'
import { FieldNote } from '@/design-system/components/field'
import { LabelledBlock } from '@/design-system/components/labelled-block'
import { List, ListItem } from '@/design-system/components/list'
import { SectionPage } from '@/design-system/components/section-page'
import { useDeviceLayout } from '@/composables/useDeviceLayout'
import { sizeLabel } from '@/i18n/labels'
import { focusInitial, useNavSection } from '@/nav'
import QuickSavesChooser from './QuickSavesChooser.vue'
import ScreenshotsGallery from './ScreenshotsGallery.vue'
import StorageWarning from './StorageWarning.vue'
import SpaceCard from './SpaceCard.vue'
import StorageConfirm from './StorageConfirm.vue'
import StorageGameRow from './StorageGameRow.vue'
import { focusAfterRemoval } from './storage'
import { useStorage } from './useStorage'

const emit = defineEmits<{ close: [] }>()
const { t } = useI18n()
const store = useStorage()
// The owner's words are the phone's («Togli dal telefono»); a computer says «computer».
const { device, touchDensity } = useDeviceLayout()
const onPhone = computed(() => device.value === 'phone')
const removeLabel = computed(() =>
  onPhone.value ? t('storage.page.remove') : t('storage.page.removeHere'),
)
const removeTitle = (title: string) =>
  onPhone.value
    ? t('storage.page.askRemoveTitle', { title })
    : t('storage.page.askRemoveTitleHere', { title })

/** The page, or one of its two lists. */
type View = 'page' | 'quick' | 'shots'
const view = ref<View>('page')
const heading = computed(() =>
  view.value === 'quick'
    ? { title: t('storage.page.quick'), lead: t('storage.quick.intro') }
    : view.value === 'shots'
      ? { title: t('storage.page.shots'), lead: t('storage.shots.intro') }
      : { title: t('storage.page.title'), lead: t('storage.page.lead') },
)
// r12-t01-spazio-d draws the page as a Settings entry with no way back on top (the phone's frame has
// one): the desktop shows it only on the two lists under the page, which a mouse could not leave
// otherwise. B / Esc go back everywhere.
const backTo = computed(() => {
  if (view.value !== 'page') return t('storage.page.title')
  return touchDensity.value ? t('settingsUi.title') : undefined
})
/** «Altri dati» before the games on the phone (upright or on its side), after them elsewhere. */
const otherFirst = computed(() => touchDensity.value)

type Ask = { kind: 'game'; game: StorageGame } | { kind: 'temp' }
/** The deletion waiting for its answer; `shown` keeps its words while the dialog fades out. */
const asking = ref<Ask | null>(null)
const shown = ref<Ask>({ kind: 'temp' })
function ask(a: Ask) {
  asking.value = a
  shown.value = a
}
const askOpen = computed({
  get: () => asking.value !== null,
  set: open => {
    if (!open) cancel()
  },
})
/** The removed game's place in the list: its neighbour takes the focus once the dialog has gone. */
let removedAt: number | null = null

const root = ref<HTMLElement | null>(null)
async function show(v: View) {
  view.value = v
  await nextTick()
  if (root.value) focusInitial(root.value)
}
function back() {
  if (view.value !== 'page') void show('page')
  else emit('close')
}
useNavSection(root, {
  back: () => {
    back()
    return true
  },
})
onMounted(() => root.value && focusInitial(root.value))

/** The low-room warning's action: the games list, the heaviest first, is where room is freed. */
function goToGames() {
  const block = root.value?.querySelector<HTMLElement>('[data-storage-games]')
  block?.scrollIntoView({ block: 'start', behavior: 'smooth' })
  block?.querySelector<HTMLElement>('[data-storage-game] button')?.focus({ preventScroll: true })
}

function askRemove(game: StorageGame) {
  removedAt = store.games.value.indexOf(game)
  ask({ kind: 'game', game })
}

// The question stays open while the deletion runs: its button turns. The toast and the new sizes
// say how it went; a second press or the way out meanwhile is ignored.
async function confirm() {
  const a = asking.value
  if (!a || store.busy.value) return
  if (a.kind === 'game') await store.removeGame(a.game)
  else await store.clearTemp()
  asking.value = null
}
function cancel() {
  if (store.busy.value) return
  asking.value = null
  removedAt = null
}
/** The dialog has gone: after a game went, its neighbour's action (next, else previous, else
 * «Altri dati»'s first) takes the focus; a game still there keeps it (the dialog gave it back). */
function closed() {
  const at = removedAt
  removedAt = null
  if (at === null || !root.value) return
  const rows = [...root.value.querySelectorAll<HTMLElement>('[data-storage-game]')]
  const actions = rows.map(r => r.querySelector<HTMLElement>('button'))
  const fallback = root.value.querySelector<HTMLElement>('[data-storage-other] button')
  focusAfterRemoval(actions, at, fallback)
}
</script>

<template>
  <div ref="root" class="flex min-w-0 flex-col">
    <SectionPage
      as="div"
      grow
      :title="heading.title"
      :lead="heading.lead"
      :back="backTo"
      @back="back"
    >
      <template v-if="view === 'page'">
        <!-- The phone has E13's own warning at the top of the shell. -->
        <StorageWarning v-if="!onPhone" :free-up="goToGames" />
        <template v-if="store.breakdown.value">
          <SpaceCard :breakdown="store.breakdown.value" :phone="onPhone" />
          <template
            v-for="part in otherFirst ? ['other', 'games'] : ['games', 'other']"
            :key="part"
          >
            <LabelledBlock
              v-if="part === 'games'"
              :title="t('storage.page.games')"
              data-storage-games
            >
              <List v-if="store.games.value.length > 0">
                <StorageGameRow
                  v-for="g in store.games.value"
                  :key="g.id"
                  :game="g"
                  :action="store.actionOf(g)"
                  :busy="store.busy.value"
                  :opening="store.opening.value === g.id"
                  :remove-label="removeLabel"
                  :touch="touchDensity"
                  @remove="askRemove(g)"
                  @open-folder="store.openFolder(g)"
                />
              </List>
              <FieldNote v-else>{{ t('storage.page.noGames') }}</FieldNote>
              <FieldNote>
                {{ onPhone ? t('storage.page.yourFiles') : t('storage.page.yourFilesHere') }}
              </FieldNote>
            </LabelledBlock>
            <LabelledBlock v-else :title="t('storage.page.otherData')" data-storage-other>
              <List>
                <ListItem
                  as="div"
                  :title="t('storage.page.quick')"
                  :sub="
                    t(
                      'storage.page.quickLine',
                      {
                        size: sizeLabel(store.breakdown.value.quickBytes),
                        slots: store.breakdown.value.quickSlots,
                        games: store.breakdown.value.quickGames,
                      },
                      store.breakdown.value.quickGames,
                    )
                  "
                >
                  <template #trail>
                    <Button
                      :emphasis="ButtonEmphasis.Low"
                      :size="ButtonSize.Small"
                      :disabled="store.breakdown.value.quickSlots === 0"
                      @click="show('quick')"
                    >
                      {{ t('storage.page.choose') }}
                    </Button>
                  </template>
                </ListItem>
                <ListItem
                  as="div"
                  :title="t('storage.page.shots')"
                  :sub="
                    t(
                      'storage.page.shotsLine',
                      {
                        size: sizeLabel(store.breakdown.value.screenshotBytes),
                        n: store.breakdown.value.screenshotCount,
                      },
                      store.breakdown.value.screenshotCount,
                    )
                  "
                >
                  <template #trail>
                    <Button
                      :emphasis="ButtonEmphasis.Low"
                      :size="ButtonSize.Small"
                      :disabled="store.breakdown.value.screenshotCount === 0"
                      @click="show('shots')"
                    >
                      {{ t('storage.page.open') }}
                    </Button>
                  </template>
                </ListItem>
                <ListItem
                  as="div"
                  :title="t('storage.page.temp')"
                  :sub="
                    t('storage.page.tempLine', {
                      size: sizeLabel(store.breakdown.value.tempBytes),
                    })
                  "
                >
                  <template #trail>
                    <Button
                      :emphasis="ButtonEmphasis.Low"
                      :tone="ButtonTone.Danger"
                      :size="ButtonSize.Small"
                      :disabled="store.breakdown.value.tempBytes === 0 || store.busy.value"
                      @click="ask({ kind: 'temp' })"
                    >
                      {{ t('storage.page.empty') }}
                    </Button>
                  </template>
                </ListItem>
              </List>
            </LabelledBlock>
          </template>
        </template>
        <FieldNote v-else>{{ t('storage.page.measuring') }}</FieldNote>
      </template>

      <QuickSavesChooser v-else-if="view === 'quick'" @changed="store.load" />

      <ScreenshotsGallery
        v-else
        :games="store.breakdown.value?.screenshotGames ?? []"
        @changed="store.load"
      />
    </SectionPage>

    <StorageConfirm
      v-model:open="askOpen"
      :title="
        shown.kind === 'game' ? removeTitle(shown.game.title) : t('storage.page.askTempTitle')
      "
      :text="
        shown.kind === 'game' ? t('storage.page.askRemoveText') : t('storage.page.askTempText')
      "
      :confirm="shown.kind === 'game' ? removeLabel : t('storage.page.emptyTemp')"
      :icon="shown.kind === 'game' ? Trash2 : Eraser"
      :busy="store.busy.value"
      @confirm="confirm"
      @cancel="cancel"
      @closed="closed"
    />
  </div>
</template>
