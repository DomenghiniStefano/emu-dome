<script setup lang="ts">
// Every deletion of «Spazio» asks first (the owner's card), whatever `general.confirmdel` says:
// what goes and what stays («I salvataggi restano»). Kit «Dialog» Danger (r12-t01 frames): the
// safe «Annulla» takes the first focus, the deletion is High·Danger with its icon; on the phone the
// sheet puts it above «Annulla». Esc, B, the × and the scrim are «Annulla».
//
// `busy`: the deletion runs while the dialog stays open; its button turns and no way out works
// meanwhile (`locked`), so a second press cannot start a second deletion.
import type { Component } from 'vue'
import { computed } from 'vue'
import { useI18n } from '@/i18n/typed'
import { ButtonEmphasis, ButtonTone } from '@/design-system/components/button'
import { Dialog, DialogTone, type DialogAction } from '@/design-system/components/dialog'

const props = defineProps<{
  title: string
  text: string
  confirm: string
  icon: Component
  busy?: boolean
}>()
/** `closed`: gone and the focus given back (the page then moves it if its target went). */
const emit = defineEmits<{ confirm: []; cancel: []; closed: [] }>()
const open = defineModel<boolean>('open', { required: true })
const { t } = useI18n()

const actions = computed<DialogAction[]>(() => [
  {
    label: t('storage.page.cancel'),
    emphasis: ButtonEmphasis.Medium,
    run: () => emit('cancel'),
  },
  {
    label: props.confirm,
    icon: props.icon,
    emphasis: ButtonEmphasis.High,
    tone: ButtonTone.Danger,
    loses: true,
    busy: props.busy,
    run: () => emit('confirm'),
  },
])
</script>

<template>
  <Dialog
    v-model:open="open"
    :title
    :text
    :tone="DialogTone.Danger"
    :icon="false"
    :locked="busy"
    :actions
    @exit="emit('cancel')"
    @closed="emit('closed')"
  />
</template>
