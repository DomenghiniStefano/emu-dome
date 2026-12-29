<script setup lang="ts">
// Game details › «File» (#120; Screens r03 L10): two data Cards side by side (one column on the
// phone), then the game file on Google Drive (GameDriveFile, #190; not in the frame, kept).
// - «Come appare»: «Nome mostrato» (the name shown everywhere, #192: sent when the field is left
//   or on Enter; blank goes back to the ROM's title, placeholder; read-only while it is sent, so
//   the focus stays), «Ripristina il nome originale» under it once the game was renamed (as the
//   rename Dialog; not in the frame), «Copertina» with what it is
//   made of and «Scegli la copertina…» (L12; on the phone «Scegli…», named in full), «Nascondi
//   dalla libreria», and «Separa dal gruppo» / «Ripristina il raggruppamento automatico» when the
//   game has one (#192; the hero's «…» is gone, Ridisegno 2 · 08; not in the frame).
// - «File del gioco», about the version «Gioca» starts: where it is on this device and its size
//   (an Android document by its display name and the folder it was picked from, with «Copia il
//   percorso» for its URI, #239; never the raw `content://`), then the facts: play time (once
//   played, #185; not in the frame, kept), region, version, game code, the identity (SHA-1, or
//   the title ID of a 3DS game, in monospace) and the emulation engine.
import { computed, nextTick, ref, watch } from 'vue'
import { Copy, Group, ImageIcon, RotateCcw, Ungroup } from '@lucide/vue'
import { useI18n } from '@/i18n/typed'
import { useDeviceLayout } from '@/composables/useDeviceLayout'
import { useStreamerMode } from '@/composables/useStreamerMode'
import { useErrorSink, useToasts } from '@/composables/useToasts'
import { emu, type GameId, type LibraryGame, type SettingDevice } from '@/emu'
import { playTimeLabel, sizeLabel } from '@/i18n/labels'
import { library, libraryFamilies } from '@/lib/library'
import { useSeparateGame } from '@/composables/useSeparateGame'
import { groupAction } from '@/components/cover/coverMenu'
import { Button, ButtonEmphasis, ButtonSize } from '@/design-system/components/button'
import {
  Card,
  CardFacts,
  CardText,
  CardTextKind,
  CardTitle,
  CardTitleKind,
} from '@/design-system/components/card'
import { Field } from '@/design-system/components/field'
import { Input } from '@/design-system/components/input'
import { CoverSize, GameCover } from '@/design-system/components/game-cover'
import { Switch } from '@/design-system/components/switch'
import { coverOf } from '@/components/cover/coverOf'
import { nameToSend } from '@/components/cover/rename'
import GameDriveFile from './GameDriveFile.vue'
import {
  coverDescription,
  deviceLine,
  documentFolder,
  gameFacts,
  isDocument,
  playFacts,
} from './gameFiles'

const props = defineProps<{ game: LibraryGame; device?: SettingDevice | null }>()
const emit = defineEmits<{
  /** «Scegli la copertina…»: L12. */
  cover: []
  /** The Cloud section. */
  cloud: []
}>()

const { t } = useI18n()
const streamer = useStreamerMode()
const toasts = useToasts()
const failWith = useErrorSink()
const { touchDensity } = useDeviceLayout()

// ---- «Come appare» ----
/** The name in the field; it follows the game's while nothing is being sent. */
const name = ref(props.game.title)
/** The name being sent, and for which game: `reset`, «Ripristina il nome originale». */
const naming = ref<{ id: GameId; reset: boolean } | null>(null)
/** This game's name is being sent: the field holds still (read-only, the focus stays in it). */
const busy = computed(() => naming.value?.id === props.game.id)
// Rule 7: another game shows its own name, whatever was typed or is being sent for the one before.
watch(
  () => props.game.id,
  () => (name.value = props.game.title),
)
watch(
  () => props.game.title,
  title => {
    if (!busy.value) name.value = title
  },
)
/** Sends `next` (#192; '' goes back to the ROM's title); a failure puts the shown name back, in
 * the same game's field only. */
async function sendName(next: string, reset = false) {
  const g = props.game
  naming.value = { id: g.id, reset }
  try {
    await emu.library.setName(g.id, next)
    // Back to the ROM's title: the field says it at once (the library's news may come later).
    if (reset && props.game.id === g.id) name.value = g.romTitle
  } catch (e) {
    failWith(e)
    if (props.game.id === g.id) name.value = props.game.title
  } finally {
    if (naming.value?.id === g.id) naming.value = null
  }
}
/** The field left or Enter: nothing when the name is the one shown. */
function saveName() {
  const next = nameToSend(name.value, props.game)
  if (next === null || busy.value) return
  void sendName(next)
}
function resetName() {
  if (!busy.value) void sendName('', true)
}

async function setHidden(hidden: boolean) {
  try {
    await emu.library.setFlags(props.game.id, { hidden })
  } catch (e) {
    failWith(e)
  }
}
const coverLine = computed(() => coverDescription(props.game, t))

/** «Separa dal gruppo» / «Ripristina il raggruppamento automatico» (#192), once in the «…». */
const group = computed(() =>
  groupAction(props.game, libraryFamilies.value.byGame.has(props.game.id)),
)
const separate = useSeparateGame()
const grouping = ref(false)
async function regroup() {
  if (grouping.value || !group.value) return
  grouping.value = true
  try {
    // `useSeparateGame` says how it ended (toast or error).
    await separate(props.game, group.value === 'separate')
  } finally {
    grouping.value = false
  }
  // Regrouped into no family, the button is gone with the focus: «Scegli la copertina…» takes it.
  await nextTick()
  const at = document.activeElement
  if (!at || at === document.body || !at.isConnected)
    root.value?.querySelector<HTMLElement>('[data-cover-choose]')?.focus()
}
const root = ref<HTMLElement | null>(null)

// ---- «File del gioco» ----
const onDevice = computed(() => deviceLine(props.device, t))
const facts = computed(() =>
  [...playFacts(props.game, t, secs => playTimeLabel(secs, true)), ...gameFacts(props.game, t)].map(
    f => ({ label: f.label, value: f.value, code: f.mono }),
  ),
)
const isDoc = computed(() => isDocument(props.game))
const folder = computed(() =>
  documentFolder(props.game, library.folders, t('library.folderUnnamed')),
)

/** The document's display name as the provider tells it; the game's title until it answers (or
 * when it cannot). */
const documentName = ref('')
watch(
  () => props.game.path,
  async path => {
    documentName.value = props.game.title
    if (!isDocument(props.game)) return
    try {
      const shown = await emu.gameFileTitle(path)
      // Rule 7: the details moved to another game meanwhile.
      if (shown && props.game.path === path) documentName.value = shown
    } catch {
      // Deliberate: the title already shown stands in for a name the provider did not give.
    }
  },
  { immediate: true },
)
const pathLine = computed(() =>
  t('details.files.pathLine', {
    path: isDoc.value ? documentName.value : streamer.path(props.game.path),
    size: sizeLabel(props.game.size),
  }),
)

/** «Copia il percorso»: the document's URI, for whoever needs it. */
async function copyPath() {
  try {
    await navigator.clipboard.writeText(props.game.path)
    toasts.notify(t('details.files.pathCopied'))
  } catch (e) {
    toasts.failWith(e)
  }
}
</script>

<template>
  <div ref="root" class="flex flex-col gap-(--d-block-gap)">
    <div class="grid grid-cols-(--d-details-files-cols) items-start gap-(--d-details-files-gap)">
      <Card as="section">
        <CardTitle :kind="CardTitleKind.Overline" as="h3">{{
          t('details.files.looksTitle')
        }}</CardTitle>
        <Field v-slot="{ id, describedby }" :label="t('details.files.name')">
          <Input
            :id="id"
            v-model="name"
            :aria-describedby="describedby"
            :placeholder="game.romTitle"
            :readonly="busy"
            :aria-busy="busy || undefined"
            @change="saveName"
            @keydown.enter="saveName"
          />
        </Field>
        <Button
          v-if="game.renamed"
          class="self-start"
          :emphasis="ButtonEmphasis.Low"
          :size="ButtonSize.Small"
          :icon="RotateCcw"
          :busy="busy && naming?.reset"
          @click="resetName"
        >
          {{ t('library.rename.reset') }}
        </Button>
        <div class="flex items-center gap-3">
          <GameCover v-bind="coverOf(game)" :size="CoverSize.List" />
          <div class="min-w-0 flex-1">
            <CardText :kind="CardTextKind.Value">{{ t('details.files.cover') }}</CardText>
            <CardText>{{ coverLine }}</CardText>
          </div>
          <Button
            :size="ButtonSize.Small"
            :icon="ImageIcon"
            :aria-label="touchDensity ? t('library.menu.cover') : undefined"
            data-cover-choose
            @click="emit('cover')"
          >
            {{ touchDensity ? t('details.files.coverChange') : t('library.menu.cover') }}
          </Button>
        </div>
        <Switch :model-value="game.hidden" @update:model-value="setHidden">
          {{ t('library.menu.hide') }}
        </Switch>
        <Button
          v-if="group"
          class="self-start"
          :emphasis="ButtonEmphasis.Low"
          :size="ButtonSize.Small"
          :icon="group === 'separate' ? Ungroup : Group"
          :busy="grouping"
          @click="regroup"
        >
          {{ t(group === 'separate' ? 'library.menu.separate' : 'library.menu.regroup') }}
        </Button>
      </Card>

      <Card as="section">
        <CardTitle :kind="CardTitleKind.Overline" as="h3">{{
          t('details.files.fileTitle')
        }}</CardTitle>
        <CardText :kind="CardTextKind.Value">{{ onDevice }}</CardText>
        <CardText :kind="CardTextKind.Path">{{ pathLine }}</CardText>
        <template v-if="isDoc && !streamer.on.value">
          <CardText v-if="folder !== null" :kind="CardTextKind.Path">
            {{ t('details.files.folder', { name: folder }) }}
          </CardText>
          <Button
            class="self-start"
            :emphasis="ButtonEmphasis.Low"
            :size="ButtonSize.Small"
            :icon="Copy"
            @click="copyPath"
          >
            {{ t('details.files.copyPath') }}
          </Button>
        </template>
        <CardFacts :facts="facts" />
      </Card>
    </div>
    <GameDriveFile :game="game" @cloud="emit('cloud')" />
  </div>
</template>
