<script setup lang="ts">
// L12 «Scegli la copertina» (Trello #85; Screens r03 L12): a fit Dialog «Copertina di «{title}»»
// with an ImagePick: «Generata», the ROM's icon (when it has one), the image the game shows now
// (when it has one), each of this game's screenshots, and «Scegli un'immagine…» (the native
// picker). «Usa questa copertina»: generated and icon apply at once and close, the image shown is
// kept, a screenshot or a picked image goes on to «Adatta la copertina» (CoverCrop, its own
// Dialog; cancelling the picker keeps the choice open). Rust makes the 600 × 900 cover.
// Every safe exit (B, Esc, the ×, the scrim, «Annulla») closes from the choice and goes back to
// it from «Adatta la copertina» (for a screenshot or an image alike).
import { computed, onMounted, ref } from 'vue'
import { useI18n } from '@/i18n/typed'
import { Check } from '@lucide/vue'
import { ButtonEmphasis } from '@/design-system/components/button'
import {
  Dialog,
  DialogSize,
  ImagePick,
  ImagePickAdd,
  ImagePickOption,
} from '@/design-system/components/dialog'
import { NoteTone } from '@/design-system/components/field'
import { GameCover } from '@/design-system/components/game-cover'
import { emu, type GameScreenshot, type LibraryGame } from '@/emu'
import { errorText, whenLabel } from '@/i18n/labels'
import { latest } from '@/lib/latest'
import CoverCrop from './CoverCrop.vue'
import { coverOf } from './coverOf'
import { choiceNext, coverChoices, type CoverChoice } from './coverChoice'
import type { CropSource } from './useCoverCrop'

const props = defineProps<{ game: LibraryGame }>()
const emit = defineEmits<{ close: [] }>()

const { t } = useI18n()

const choice = ref<CoverChoice>(props.game.cover)
const shots = ref<GameScreenshot[]>([])
/** The image «Adatta la copertina» frames; null on the choice. */
const source = ref<CropSource | null>(null)
const busy = ref(false)
const error = ref<string | null>(null)
const requests = latest()

onMounted(async () => {
  const id = props.game.id
  try {
    const list = await emu.library.screenshots(id)
    if (props.game.id === id) shots.value = list
  } catch (e) {
    if (props.game.id === id) error.value = errorText(e)
  }
})

const title = computed(() => t('library.cover.title', { title: props.game.title }))
const choices = computed(() => coverChoices(props.game, shots.value))
const shotOf = (c: CoverChoice) => {
  const next = choiceNext(c)
  return next.kind === 'crop' ? shots.value.find(s => s.name === next.shot) : undefined
}
const caption = (c: CoverChoice) =>
  shotOf(c) ? t('library.cover.shot') : t(`library.cover.${c as 'generated' | 'icon' | 'user'}`)
const detail = (c: CoverChoice) => {
  const shot = shotOf(c)
  if (shot) return whenLabel(shot.takenAt)
  return c === 'user' ? undefined : t(`library.cover.${c as 'generated' | 'icon'}Desc`)
}
const generated = computed(() => coverOf({ ...props.game, cover: 'generated', coverUrl: null }))
const previewOf = (c: CoverChoice) =>
  c === props.game.cover ? coverOf(props.game) : generated.value

async function use() {
  if (busy.value) return
  error.value = null
  const next = choiceNext(choice.value)
  switch (next.kind) {
    case 'apply':
      return apply(next.cover)
    case 'keep':
      return emit('close')
    case 'crop': {
      const shot = shots.value.find(s => s.name === next.shot)
      if (shot) frame({ kind: 'screenshot', name: shot.name }, shot)
      return
    }
  }
}

/** Generated or icon: at once. */
async function apply(cover: 'generated' | 'icon') {
  const fresh = requests.next()
  busy.value = true
  try {
    await emu.library.setCover(props.game.id, cover)
    if (fresh()) emit('close')
  } catch (e) {
    if (fresh()) error.value = errorText(e)
  } finally {
    if (fresh()) busy.value = false
  }
}

/** «Scegli un'immagine…»: the native picker, then «Adatta la copertina». */
async function pick() {
  if (busy.value) return
  error.value = null
  const fresh = requests.next()
  busy.value = true
  try {
    const picked = await emu.library.pickCoverImage()
    if (fresh() && picked) frame({ kind: 'picked', token: picked.token }, picked)
  } catch (e) {
    if (fresh()) error.value = errorText(e)
  } finally {
    if (fresh()) busy.value = false
  }
}

function frame(
  from: CropSource['source'],
  image: { url: string; width: number | null; height: number | null },
) {
  source.value = { source: from, url: image.url, width: image.width, height: image.height }
}

/** The choice's Dialog: any safe exit closes. */
const open = computed({
  get: () => true,
  set: (v: boolean) => v || emit('close'),
})
const actions = computed(() => [
  {
    label: t('library.cover.cancel'),
    emphasis: ButtonEmphasis.Low,
    run: () => emit('close'),
  },
  {
    label: t('library.cover.use'),
    icon: Check,
    emphasis: ButtonEmphasis.High,
    busy: busy.value,
    run: () => void use(),
  },
])
</script>

<template>
  <CoverCrop
    v-if="source"
    :game="game.id"
    :source="source"
    @back="source = null"
    @done="emit('close')"
  />
  <Dialog
    v-else
    v-model:open="open"
    :title="title"
    :size="DialogSize.Fit"
    :actions="actions"
    :note="error ?? undefined"
    :note-tone="NoteTone.Error"
  >
    <ImagePick v-model="choice" :label="title">
      <ImagePickOption
        v-for="c in choices"
        :key="c"
        :value="c"
        :caption="caption(c)"
        :detail="detail(c)"
      >
        <span v-if="shotOf(c)" class="relative block size-full bg-letterbox">
          <img
            class="absolute inset-0 size-full object-cover blur-dim"
            :src="shotOf(c)?.url"
            alt=""
            loading="lazy"
          />
          <span class="absolute inset-0 bg-scrim-game"></span>
          <img
            class="absolute inset-0 size-full object-contain"
            :src="shotOf(c)?.url"
            alt=""
            loading="lazy"
          />
        </span>
        <!-- The cover box decides the shape (2:3, Rust's): the GameCover fills it. The icon's
             picture is known only while the game shows it; else the generated one stands in. -->
        <GameCover v-else class="aspect-auto h-full" v-bind="previewOf(c)" />
      </ImagePickOption>
      <template #add>
        <ImagePickAdd @click="pick">{{ t('library.cover.pickImage') }}</ImagePickAdd>
      </template>
    </ImagePick>
  </Dialog>
</template>
