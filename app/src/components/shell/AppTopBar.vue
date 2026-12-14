<script setup lang="ts">
// The shell's top bar (design L01): thin glass with the small mark and the wordmark (#101), the
// search everywhere (X01, #32) and the notifications' bell (X03) on the right. The search is a
// field with its Ctrl K in the middle on the desktop, a magnifier beside the bell on the phone
// (the owner, #29: not in the middle there); on its side the field stays, without its Ctrl K
// (#105). Either opens the search (`search`). Before them, while the saves go up to Google Drive,
// the sync's small sign (CloudSyncSign; on the phone a tap says what moves, #212). The bell opens
// its panel, or on the phone the notifications page (`notices`, #212). The one open is lit
// (`notices`, `searching`) while the tabs light none (owner, 2026-12-04). On the phone the
// bar reaches under the status bar: its glass behind it, its content below (`pt-legacy-safe-top`).
import { useI18n } from '@/i18n/typed'
import { Search } from '@lucide/vue'
import markSmall from '@/design-system-legacy/brand/emudome-mark-small.svg'
import { Button, ButtonSize, ButtonVariant } from '@/design-system-legacy/components/button'
import { Kbd } from '@/design-system-legacy/components/kbd'
import CloudSyncSign from '@/components/cloud/CloudSyncSign.vue'
import NotificationBell from '@/components/notifications/NotificationBell.vue'
import { useDeviceLayout } from '@/composables/useDeviceLayout'

defineProps<{
  /** The phone's notifications page is open: the bell is lit. */
  notices: boolean
  /** The search is open: the phone's magnifier is lit. */
  searching: boolean
}>()
const emit = defineEmits<{ search: []; notices: [] }>()
const { t } = useI18n()
const layout = useDeviceLayout()
</script>

<template>
  <header
    class="box-content flex shrink-0 basis-legacy-titlebar items-center gap-legacy-8 border-b border-legacy-line bg-legacy-glass-thin px-legacy-12 pt-legacy-safe-top legacy-backdrop-glass"
  >
    <!-- Decoration: the wordmark beside it says the name. -->
    <img :src="markSmall" alt="" aria-hidden="true" class="block h-legacy-mark-small w-auto" />
    <!-- The wordmark's 14px and -0.025em are off the type scale (design, spec Decision 5). -->
    <div class="text-legacy-wordmark">EmuDome</div>
    <div class="flex-1"></div>
    <CloudSyncSign v-if="layout.phone.value" />
    <Button
      v-if="layout.phone.value"
      :variant="ButtonVariant.BarIcon"
      :size="ButtonSize.Icon"
      :aria-label="t('search.field')"
      aria-haspopup="dialog"
      :aria-expanded="searching"
      @click="emit('search')"
    >
      <Search :size="20" :stroke-width="1.75" aria-hidden="true" />
    </Button>
    <template v-else>
      <Button
        :variant="ButtonVariant.Field"
        :size="ButtonSize.Compact"
        class="w-legacy-topbar-search max-w-full min-w-legacy-0"
        @click="emit('search')"
      >
        <Search class="flex-none" :size="16" :stroke-width="1.75" aria-hidden="true" />
        <span class="min-w-legacy-0 flex-1 truncate text-left">{{ t('search.field') }}</span>
        <!-- The phone on its side has the field but no keyboard: no Ctrl K there (#105). -->
        <template v-if="!layout.touchDensity.value">
          <Kbd>{{ t('search.key.ctrl') }}</Kbd>
          <Kbd>{{ t('search.key.k') }}</Kbd>
        </template>
      </Button>
      <div class="flex-1"></div>
      <CloudSyncSign />
    </template>
    <NotificationBell :page-open="notices" @page="emit('notices')" />
  </header>
</template>
