<script setup lang="ts">
// «Riprendere da dove eri?» (frames r04-g01-riprendere-da-dove-eri-d / -p / -t): `saves.resume` =
// ask, the game paused until the answer. A Dialog over the game: the game and its console as the
// meta, when the save it resumes from was made (read from the slots when it opens; the automatic
// save's or the user's own, #197), «Ricomincia dal salvataggio del gioco» (Medium) and «Riprendi»
// (the High, the first focus). The way out (B, the ×) starts over, as before; the quick menu does
// not open while it is asked (`setMenu` refuses it: the question holds the game). A game whose
// core cannot load states (Trello #93) keeps «Riprendi» unavailable with the reason as the foot's
// note, and the focus on «Ricomincia».
import { computed, ref } from 'vue'
import { useI18n } from '@/i18n/typed'
import { Play, Save } from '@lucide/vue'
import { emu, isAutoSlot, LAST_SLOT, type GameInfo } from '@/emu'
import { ButtonEmphasis } from '@/design-system/components/button'
import { Dialog, type DialogAction } from '@/design-system/components/dialog'
import { ignore } from '@/lib/errors'
import { saveWhenLabel, stateLoadBlockText } from '@/i18n/labels'

const props = defineProps<{
  game: Pick<GameInfo, 'title' | 'consoleId' | 'newestSave' | 'stateLoadBlock'>
}>()
const emit = defineEmits<{ answer: [resume: boolean] }>()
const { t } = useI18n()

// One answer only: B reaches the Dialog's scope and the × too (as CloseUnsavedDialog).
let answered = false
function answer(resume: boolean) {
  if (answered) return
  answered = true
  emit('answer', resume)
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
  const when = saveWhenLabel(at.value)
  return isAutoSlot(slot)
    ? t('flow.resumeWhenAuto', { when })
    : t('flow.resumeWhenLatest', { when })
})

const blocked = computed(() => props.game.stateLoadBlock !== null)
const actions = computed<DialogAction[]>(() => [
  {
    label: t('flow.restart'),
    icon: Save,
    emphasis: ButtonEmphasis.Medium,
    run: () => answer(false),
  },
  {
    label: t('flow.resume'),
    icon: Play,
    emphasis: ButtonEmphasis.High,
    disabled: blocked.value,
    run: () => answer(true),
  },
])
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
    @update:open="open => !open && answer(false)"
  />
</template>
