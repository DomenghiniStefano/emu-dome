<script setup lang="ts">
// «Riprendere da dove eri?» (frames r04-g01-riprendere-da-dove-eri-d / -p / -t): `saves.resume` =
// ask, the game paused until the answer. A Dialog over the game: the game and its console as the
// meta, when the save it resumes from was made (read from the slots when it opens; the automatic
// save's or the user's own, #197), «Ricomincia dal salvataggio del gioco» (Medium: the game boots as a console would, its own saves picked inside it) and «Riprendi»
// (the High, the first focus). The way out (B, the ×) is «Torna alla libreria»: the game closes
// writing nothing (useGameLaunch.answerResume); in TV the frame's keys bar names it. The quick
// menu does not open while it is asked (`setMenu` refuses it: the question holds the game). A
// game whose core cannot load states (Trello #93) keeps «Riprendi» unavailable with the reason as
// the foot's note, and the focus on the other choice.
import { computed, ref } from 'vue'
import { useI18n } from '@/i18n/typed'
import { Play, Save } from '@lucide/vue'
import { emu, isAutoSlot, LAST_SLOT, type GameInfo } from '@/emu'
import { ButtonEmphasis } from '@/design-system/components/button'
import { Dialog, type DialogAction } from '@/design-system/components/dialog'
import { uiMode } from '@/composables/useUiMode'
import TvButtonBar from '@/components/shell/TvButtonBar.vue'
import type { TvHint } from '@/components/shell/tvHints'
import { ignore } from '@/lib/errors'
import { saveOfWhenLabel, stateLoadBlockText } from '@/i18n/labels'
import { ResumeAnswer } from './gameFlow'

const props = defineProps<{
  game: Pick<GameInfo, 'title' | 'consoleId' | 'newestSave' | 'stateLoadBlock'>
}>()
const emit = defineEmits<{ answer: [answer: ResumeAnswer] }>()
const { t } = useI18n()

// One answer only: B reaches the Dialog's scope and the × too (as CloseUnsavedDialog).
let answered = false
function answer(a: ResumeAnswer) {
  if (answered) return
  answered = true
  emit('answer', a)
}

/** When the save «Riprendi» loads was made; unknown until the slots are read (or if they cannot be:
 * the question works without it). */
const at = ref<number | null>(null)
const slot = props.game.newestSave
if (slot !== null)
  ignore(
    emu.listSlots(LAST_SLOT).then(slots => {
      at.value = slots.find(s => s.slot === slot)?.savedAt ?? null
    }),
    'the time is a detail of the question, which works without it',
  )
const text = computed(() => {
  if (at.value === null || slot === null) return undefined
  const when = saveOfWhenLabel(at.value)
  return isAutoSlot(slot)
    ? t('flow.resumeWhenAuto', { when })
    : t('flow.resumeWhenLatest', { when })
})

const blocked = computed(() => props.game.stateLoadBlock !== null)
const actions = computed<DialogAction[]>(() => [
  {
    label: t('flow.restart'),
    // To the beginning: the game boots as a console would (its own saves are picked inside it).
    icon: Save,
    emphasis: ButtonEmphasis.Medium,
    run: () => answer(ResumeAnswer.GameSave),
  },
  {
    label: t('flow.resume'),
    icon: Play,
    emphasis: ButtonEmphasis.High,
    disabled: blocked.value,
    run: () => answer(ResumeAnswer.Resume),
  },
])

/** TV's keys (frame -t): «A Scegli · B Torna alla libreria». */
const hints: TvHint[] = [
  { actions: ['confirm'], label: 'tv.hint.choose' },
  { actions: ['back'], label: 'flow.backToLibrary' },
]
</script>

<template>
  <Dialog
    :open="true"
    :title="t('flow.resumeTitle')"
    :meta="t('flow.resumeMeta', { title: game.title, console: t(`console.${game.consoleId}`) })"
    :text
    :actions
    :note="game.stateLoadBlock !== null ? stateLoadBlockText(game.stateLoadBlock) : undefined"
    over-game
    @update:open="open => !open && answer(ResumeAnswer.Library)"
  />
  <!-- Over the Dialog's veil, at the screen's foot (the game layer has no shell bar). -->
  <Teleport v-if="uiMode.tv" to="body">
    <TvButtonBar :hints on-scrim class="fixed inset-x-0 bottom-layout-margin-y-tv" />
  </Teleport>
</template>
