<script setup lang="ts">
// X03 on the phone (#212, owner 2026-12-03): the bell opens this page in the shell's content,
// between the top bar and the tab bar, instead of a panel under the bell, which read and scrolled
// badly there. The way back first («Indietro»), then «Notifiche» with «Segna tutte come lette»
// (icon and words: a phone shows no tooltip), then every notification, newest first
// (NoticeContent), the same rows as the desktop's panel. The one update notice there is (the
// latest version's, Rust replaces the older ones) carries «Aggiorna l’app» while that version is
// still offered or on its way (`offersUpdate`), «Più tardi» on the popup included (owner,
// 2026-12-04: the popup UpdateReadyDialog, and the button here). Choosing a notice marks it
// read; the «Novità» one opens that page.
// Controller: the shell's nav scope (`useNavSection`); the first notice takes the focus (the way
// back when there is none), the d-pad steps through the list, which scrolls with the focus; B and
// Android's back close the page.
import { onMounted, ref } from 'vue'
import { useI18n } from '@/i18n/typed'
import { BellOff, CheckCheck, ChevronLeft, RefreshCw } from '@lucide/vue'
import { Button, ButtonSize, ButtonVariant } from '@/design-system/components/button'
import { EmptyState } from '@/design-system/components/empty-state'
import { Heading } from '@/design-system/components/heading'
import { useUpdateOffer } from '@/composables/useUpdateOffer'
import { focusInitial, useNavSection } from '@/nav'
import type { NoticeGroup } from './notifications'
import NoticeContent from './NoticeContent.vue'
import { offersUpdate } from './notifications'
import { useNoticeRows } from './useNoticeRows'

const emit = defineEmits<{ close: [] }>()
const { t } = useI18n()
const { rows, unread, markAllRead, refresh, choose } = useNoticeRows()
const offer = useUpdateOffer()

const root = ref<HTMLElement | null>(null)
useNavSection(root, {
  back: () => {
    emit('close')
    return true
  },
})
onMounted(() => {
  refresh()
  if (root.value) focusInitial(root.value)
})

async function pick(g: NoticeGroup) {
  if (await choose(g)) emit('close')
}
</script>

<template>
  <div ref="root" class="flex flex-col gap-8">
    <Button
      :variant="ButtonVariant.Text"
      :size="ButtonSize.Bare"
      class="self-start"
      :data-nav-initial="rows.length === 0 ? '' : undefined"
      @click="emit('close')"
    >
      <ChevronLeft :size="16" :stroke-width="1.75" aria-hidden="true" />
      {{ t('notifications.back') }}
    </Button>

    <div class="flex items-center gap-8">
      <Heading class="flex-1">{{ t('notifications.title') }}</Heading>
      <Button
        :variant="ButtonVariant.Ghost"
        :size="ButtonSize.Small"
        :icon="CheckCheck"
        :disabled="unread === 0"
        @click="markAllRead"
      >
        {{ t('notifications.markAll') }}
      </Button>
    </div>

    <div v-if="rows.length" class="flex flex-col divide-y divide-line">
      <div v-for="(r, i) in rows" :key="r.n.id" class="flex flex-col gap-4 py-4">
        <Button
          :variant="ButtonVariant.Result"
          :size="ButtonSize.Notice"
          :data-nav-initial="i === 0 ? '' : undefined"
          @click="pick(r.g)"
        >
          <NoticeContent :view="r.view" :read="r.g.read" :count="r.g.ids.length" :when="r.when" />
        </Button>
        <Button
          v-if="offersUpdate(r.n, offer.version.value)"
          :variant="ButtonVariant.Primary"
          :size="ButtonSize.Small"
          class="self-end"
          :icon="RefreshCw"
          :loading="offer.pressed.value"
          @click="offer.restart"
        >
          {{ offer.busy.value ? t('updates.installing') : t('updates.restart') }}
        </Button>
      </div>
    </div>
    <EmptyState v-else :icon="BellOff" :title="t('notifications.empty')" />
  </div>
</template>
