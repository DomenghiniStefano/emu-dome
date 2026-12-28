<script setup lang="ts">
// The welcome's language (S01, a01-104 … a01-107; `general.lang`, «Tutti i giochi»): a Low button
// in the corner with the language in use; it opens «Come il sistema · Italiano · English», as a
// sheet on the phone and a menu on a computer (the Menu's own place by density). The choice is
// saved at once.
import { Languages } from '@lucide/vue'
import { useI18n } from '@/i18n/typed'
import { Button, ButtonEmphasis, ButtonSize } from '@/design-system/components/button'
import { Menu, MenuItem } from '@/design-system/components/menu'

defineProps<{
  lang: string
  options: { id: string; text: string }[]
  /** The language in use («Italiano»), the button's words. */
  shown: string
  /** The choice as its option says it, in the button's name. */
  chosen: string
}>()
const emit = defineEmits<{ choose: [id: string] }>()
/** Open: the welcome's scene ends its act (the package's `is-done`). */
const open = defineModel<boolean>('open', { default: false })
const { t } = useI18n()
</script>

<template>
  <Menu
    v-model:open="open"
    :label="t('firstRun.welcome.language')"
    :title="t('firstRun.welcome.language')"
  >
    <template #trigger>
      <!-- no-action: the Menu's trigger, which opens it -->
      <Button
        :emphasis="ButtonEmphasis.Low"
        :size="ButtonSize.Small"
        :icon="Languages"
        :aria-label="t('firstRun.welcome.languageLabel', { choice: chosen })"
        >{{ shown }}</Button
      >
    </template>
    <MenuItem
      v-for="o in options"
      :key="o.id"
      :checked="o.id === lang"
      @select="emit('choose', o.id)"
      >{{ o.text }}</MenuItem
    >
  </Menu>
</template>
