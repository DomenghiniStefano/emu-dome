<script setup lang="ts">
// S01 Welcome (Screens r01-s01): what EmuDome is in three points, and the language
// (`general.lang`, «Tutti i giochi»). On a computer a Field with its Select; on the phone a row
// that opens the sheet of its options (Kit «Select» on the phone), closed by the choice.
import { computed, ref } from 'vue'
import { Folder, Gamepad2, Smartphone } from '@lucide/vue'
import { useI18n } from '@/i18n/typed'
import { Field } from '@/design-system/components/field'
import { List, ListItem, ListItemTrail } from '@/design-system/components/list'
import { Select, SelectSheet } from '@/design-system/components/select'

const props = defineProps<{
  phone: boolean
  lang: string
  langOptions: { id: string; text: string }[]
}>()
const emit = defineEmits<{ lang: [id: string] }>()
const { t } = useI18n()

const points = [
  { key: 'firstRun.welcome.points.consoles', icon: Gamepad2 },
  { key: 'firstRun.welcome.points.devices', icon: Smartphone },
  { key: 'firstRun.welcome.points.games', icon: Folder },
] as const
const options = computed(() => props.langOptions.map(o => ({ value: o.id, label: o.text })))
const chosen = computed(() => props.langOptions.find(o => o.id === props.lang)?.text)
const sheet = ref(false)
// The phone's sheet (SelectSheet) closes itself on the choice.
const choose = (id: string) => emit('lang', id)
</script>

<template>
  <ul class="m-0 flex list-none flex-col gap-(--d-scene-list-gap) p-0">
    <li v-for="point in points" :key="point.key" class="flex items-start gap-(--d-scene-list-gap)">
      <span data-slot="ed-item__lead" class="grid flex-none place-items-center text-ink-muted">
        <component :is="point.icon" class="icon size-(--d-icon-solo)" aria-hidden="true" />
      </span>
      <p
        data-slot="ed-page__lead"
        class="m-0 max-w-text text-(length:--d-body-fs) leading-(--d-body-lh) font-normal text-pretty text-ink-muted tv:font-book"
      >
        {{ t(point.key) }}
      </p>
    </li>
  </ul>
  <template v-if="phone">
    <List>
      <ListItem
        :title="t('firstRun.welcome.language')"
        :sub="chosen"
        :trail="ListItemTrail.Page"
        aria-haspopup="dialog"
        @click="sheet = true"
      />
    </List>
    <SelectSheet
      v-model:open="sheet"
      :model-value="lang"
      :title="t('firstRun.welcome.language')"
      :options="options"
      @update:model-value="choose"
    />
  </template>
  <Field
    v-else
    v-slot="{ labelId }"
    :label="t('firstRun.welcome.language')"
    class="w-(--d-scene-field-w)"
  >
    <Select
      :model-value="lang"
      :options="options"
      :labelledby="labelId"
      @update:model-value="choose"
    />
  </Field>
</template>
