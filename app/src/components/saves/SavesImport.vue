<script lang="ts">
/** How the card is laid out: the desktop and TV, the phone upright, the phone on its side. */
export type ImportForm = 'side' | 'page' | 'split'
</script>

<script setup lang="ts">
// V05's card (a08-014 … a08-019), under ImportSavePage's head: the file (its recognised format)
// with «Scegli un file…» / «Cambia file…», the game it goes to (found from the file name, or
// chosen) with «Scegli il gioco…» / «Scegli un altro gioco…», the Banner when it replaces an
// in-game save, and High
// «Importa» / «Importa e sostituisci» with Low «Annulla». What cannot be pressed yet says why
// under the buttons («Prima scegli il file.»: `aria-disabled` + `aria-describedby`, PATTERNS
// «Non disponibile»). Under the card, the formats it reads.
// The state lives in useSaveImport; this card shows it and asks for the steps.
import { computed, useId } from 'vue'
import { useI18n } from '@/i18n/typed'
import { Download, FileText, Gamepad2 } from '@lucide/vue'
import type { GameSaves, ImportCandidate, LibraryGame } from '@/emu'
import { whenLabel } from '@/i18n/labels'
import { Banner, BannerTone } from '@/design-system/components/banner'
import { Button, ButtonEmphasis, ButtonSize } from '@/design-system/components/button'
import { Card, CardText, CardTextKind } from '@/design-system/components/card'
import { FieldNote } from '@/design-system/components/field'

const props = defineProps<{
  candidate: ImportCandidate | null
  target: LibraryGame | null
  /** The game was found from the file name, not chosen. */
  targetFound: boolean
  targetSaves: GameSaves | null
  /** The target's saves could not be read. */
  targetFailed?: boolean
  importing: boolean
  /** The file picker is open: its button turns. */
  picking?: boolean
  form: ImportForm
}>()
const emit = defineEmits<{ pickFile: []; chooseGame: []; cancel: []; import: [] }>()

const { t } = useI18n()
const whyId = useId()

const fileLine = computed(() =>
  props.candidate
    ? t(`saves.importer.format.${props.candidate.format}`, { file: props.candidate.fileName })
    : t('saves.importer.noFile'),
)
const gameLine = computed(() =>
  props.target
    ? t(props.targetFound ? 'saves.importer.gameFound' : 'saves.importer.gameChosen', {
        title: props.target.title,
        console: t(`console.${props.target.console}`),
      })
    : t('saves.importer.gameNone'),
)
/** The in-game save the import would replace, when the target has one. */
const replaced = computed(() => (props.target ? (props.targetSaves?.inGame ?? null) : null))
const replaceWarn = computed(() =>
  replaced.value
    ? t('saves.importer.replaceWarn', { when: whenLabel(replaced.value.modified ?? Date.now()) })
    : '',
)
/** Why «Importa» cannot be pressed yet; null when it can. */
const why = computed(() =>
  !props.candidate
    ? t('saves.importer.whyFile')
    : !props.target
      ? t('saves.importer.whyGame')
      : // Until they are read, what the import would replace cannot be said.
        !props.targetSaves
        ? t(props.targetFailed ? 'saves.importer.whySavesFailed' : 'saves.importer.whySaves')
        : null,
)
// The phone upright stacks; on its side (r08-v05-l) the rows keep their button on the right and the
// actions sit at the right end, «Annulla» before «Importa».
const stacked = computed(() => props.form === 'page')
const actions = computed(() =>
  stacked.value
    ? 'flex flex-col items-stretch gap-2'
    : props.form === 'split'
      ? 'flex flex-row-reverse flex-wrap items-center gap-2'
      : 'flex flex-wrap items-center gap-2',
)
const row = computed(() =>
  stacked.value ? 'flex flex-col items-start gap-2' : 'flex items-center justify-between gap-4',
)
</script>

<template>
  <div class="flex min-w-0 flex-col gap-(--d-block-gap)">
    <Card as="section" :class="stacked ? 'gap-3' : 'gap-4'">
      <div :class="row">
        <div class="min-w-0">
          <CardText :kind="CardTextKind.Value">{{ t('saves.importer.file') }}</CardText>
          <CardText :kind="CardTextKind.Path">{{ fileLine }}</CardText>
        </div>
        <Button
          :size="ButtonSize.Small"
          :icon="FileText"
          :busy="picking"
          data-nav-initial
          @click="emit('pickFile')"
        >
          {{ candidate ? t('saves.importer.change') : t('saves.importer.pick') }}
        </Button>
      </div>
      <div :class="row">
        <div class="min-w-0">
          <CardText :kind="CardTextKind.Value">{{ t('saves.importer.game') }}</CardText>
          <CardText :kind="CardTextKind.Path">{{ gameLine }}</CardText>
        </div>
        <Button
          :size="ButtonSize.Small"
          :icon="Gamepad2"
          :disabled="!candidate"
          :aria-describedby="!candidate ? whyId : undefined"
          @click="emit('chooseGame')"
        >
          {{ target ? t('saves.importer.otherGame') : t('saves.importer.chooseGame') }}
        </Button>
      </div>
      <!-- The warning is read from the live region, always there (out of the card's flow, so it
           adds no gap while empty); the Banner only shows it. -->
      <Banner v-if="replaceWarn" :tone="BannerTone.Warning" aria-hidden="true">
        {{ replaceWarn }}
      </Banner>
      <div role="status" class="sr-only">{{ replaceWarn }}</div>
      <div :class="actions">
        <Button
          :emphasis="ButtonEmphasis.High"
          :icon="Download"
          :disabled="why !== null"
          :aria-describedby="why !== null ? whyId : undefined"
          :busy="importing"
          @click="emit('import')"
        >
          {{ targetSaves?.inGame ? t('saves.importer.replace') : t('saves.importer.go') }}
        </Button>
        <!-- The reason under «Importa» in a column (the phone), under both buttons in a row. -->
        <FieldNote v-if="why && stacked" :id="whyId">{{ why }}</FieldNote>
        <Button :emphasis="ButtonEmphasis.Low" @click="emit('cancel')">
          {{ t('saves.importer.cancel') }}
        </Button>
        <FieldNote
          v-if="why && !stacked"
          :id="whyId"
          :class="form === 'split' ? 'basis-full text-right' : 'basis-full'"
          >{{ why }}</FieldNote
        >
      </div>
    </Card>
    <FieldNote>{{ t('saves.importer.formats') }}</FieldNote>
  </div>
</template>
