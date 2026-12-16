<script setup lang="ts">
// S01 Welcome (Screens r01-s01): what EmuDome is in three points, and the language
// (`general.lang`, «Tutti i giochi»). On a computer a Field with its Select; on the phone a row
// that opens the sheet of its options (Kit «Select» on the phone), closed by the choice.
import { computed, ref } from 'vue'
import { Folder, Gamepad2, Smartphone } from '@lucide/vue'
import { useI18n } from '@/i18n/typed'
import { Dialog } from '@/design-system/components/dialog'
import { Field } from '@/design-system/components/field'
import { List, ListItem, ListItemTrail } from '@/design-system/components/list'
import { RadioGroup, RadioGroupItem } from '@/design-system/components/radio-group'
import { Select } from '@/design-system/components/select'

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
// The choice closes the phone's sheet (Kit Select README: «la scelta chiude il foglio»).
const choose = (id: string) => {
  emit('lang', id)
  sheet.value = false
}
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
    <Dialog v-model:open="sheet" :title="t('firstRun.welcome.language')">
      <RadioGroup
        :model-value="lang"
        :label="t('firstRun.welcome.language')"
        @update:model-value="choose"
      >
        <RadioGroupItem v-for="o in langOptions" :key="o.id" :value="o.id">{{
          o.text
        }}</RadioGroupItem>
      </RadioGroup>
    </Dialog>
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
