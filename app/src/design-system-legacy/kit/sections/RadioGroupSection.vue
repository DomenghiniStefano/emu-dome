<script setup lang="ts">
import { ref } from 'vue'
import { Layers, Gamepad2, Disc3 } from '@lucide/vue'
import { Button, ButtonSize, ButtonVariant } from '@/design-system-legacy/components/button'
import { Card, CardVariant } from '@/design-system-legacy/components/card'
import { RadioGroup, RadioGroupItem } from '@/design-system-legacy/components/radio-group'
import KitIssue from '@/design-system-legacy/kit/KitIssue.vue'
import KitSection from '@/design-system-legacy/kit/KitSection.vue'
import KitState from '@/design-system-legacy/kit/KitState.vue'

const level = ref('global')
const order = ref('recent')
const LEVELS = [
  { id: 'global', name: 'All games', icon: Layers },
  { id: 'console', name: 'Nintendo DS games', icon: Gamepad2 },
  { id: 'game', name: 'Only this game', icon: Disc3 },
]
</script>

<template>
  <KitSection title="RadioGroup">
    <KitState label="Cards in a row (the settings scope bar): arrows along the row choose">
      <RadioGroup v-model="level" class="flex gap-legacy-6" aria-label="Level">
        <RadioGroupItem v-for="l in LEVELS" :key="l.id" :value="l.id">
          <Card
            as="button"
            :variant="CardVariant.RaisedAccent"
            :selected="level === l.id"
            class="flex-row items-center gap-legacy-6"
          >
            <component :is="l.icon" :size="16" :stroke-width="1.75" aria-hidden="true" />
            <span class="font-legacy-semibold">{{ l.name }}</span>
          </Card>
        </RadioGroupItem>
      </RadioGroup>
    </KitState>
    <KitState label="Menu rows in a column (the library's order)">
      <RadioGroup
        v-model="order"
        orientation="vertical"
        class="flex w-legacy-field flex-col gap-px"
        aria-label="Order"
      >
        <RadioGroupItem v-for="o in ['recent', 'title', 'console']" :key="o" :value="o">
          <Button
            :variant="ButtonVariant.Menu"
            :size="ButtonSize.MenuRow"
            class="group"
            :data-selected="order === o ? '' : undefined"
          >
            <span
              class="size-legacy-14 shrink-0 rounded-full border border-legacy-line-strong group-data-selected:border-legacy-check group-data-selected:border-legacy-accent-text"
              aria-hidden="true"
            ></span>
            {{ o }}
          </Button>
        </RadioGroupItem>
      </RadioGroup>
    </KitState>
    <template #review>
      <KitIssue title="Il pallino del radio lo disegna chi lo usa">
        Il cerchio delle righe in colonna (bordo line-strong, più spesso e in accento quando è
        scelto) non è nel primitivo: LibraryFilters.vue lo scrive a mano con le sue classi, e il Kit
        le copia. Una seconda lista di radio dovrebbe copiarle ancora, e il pallino non ha il punto
        pieno che di solito dice «scelto». Lo stesso per il quadrato di Checkbox nello stesso
        pannello (pieno, senza segno di spunta: è della sezione Checkbox).
        <template #solution>
          Una parte RadioGroupIndicator in design-system/components/radio-group (cerchio con un
          punto pieno in accento quando è scelto), usata da LibraryFilters.vue e dal Kit; nessuna
          classe del pallino fuori da ui/.
        </template>
      </KitIssue>
    </template>
  </KitSection>
</template>
