<script setup lang="ts">
import { ref } from 'vue'
import { Search } from '@lucide/vue'
import { Input, InputVariant } from '@/design-system-legacy/components/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/design-system-legacy/components/select'
import KitIssue from '@/design-system-legacy/kit/KitIssue.vue'
import KitSection from '@/design-system-legacy/kit/KitSection.vue'
import KitState from '@/design-system-legacy/kit/KitState.vue'
import { IssueStatus } from '@/design-system-legacy/kit/review'

const server = ref('')
const query = ref('')
const empty = ref('')
const filled = ref('Pocket Quest')
const lines = ref('82000130 0000\n82000132 0001')
</script>

<template>
  <KitSection title="Input">
    <KitState label="Field, with a placeholder">
      <Input
        v-model="server"
        :variant="InputVariant.Field"
        aria-label="Server"
        placeholder="None"
      />
    </KitState>
    <KitState label="Field · disabled">
      <Input :variant="InputVariant.Field" model-value="wfc.example" aria-label="Server" disabled />
    </KitState>
    <KitState label="Block · empty, with a placeholder">
      <Input
        v-model="empty"
        :variant="InputVariant.Block"
        class="w-legacy-field"
        placeholder="Pocket Quest Advance"
      />
    </KitState>
    <KitState label="Block · filled">
      <Input v-model="filled" :variant="InputVariant.Block" class="w-legacy-field" />
    </KitState>
    <KitState label="Block · disabled">
      <Input v-model="filled" :variant="InputVariant.Block" class="w-legacy-field" disabled />
    </KitState>
    <KitState label="Area · several lines, grows with its text">
      <Input
        v-model="lines"
        multiline
        :variant="InputVariant.Area"
        class="w-legacy-field font-legacy-mono"
        aria-label="Code"
      />
    </KitState>
    <KitState label="Area · empty, with a placeholder">
      <Input
        v-model="empty"
        multiline
        :variant="InputVariant.Area"
        class="w-legacy-field"
        placeholder="Code"
      />
    </KitState>
    <KitState label="Bare, inside a box its container draws (a search)">
      <label
        class="flex h-legacy-control w-legacy-sidebar max-w-full items-center gap-legacy-6 rounded-legacy-control border border-legacy-line-strong bg-legacy-surface-raised px-legacy-field-pad text-legacy-ink-muted"
      >
        <Search :size="16" :stroke-width="1.75" aria-hidden="true" />
        <Input v-model="query" :variant="InputVariant.Bare" type="search" placeholder="Search" />
      </label>
    </KitState>
    <KitState label="Palette: the search everywhere's field, in its row">
      <div
        class="flex h-legacy-52 w-legacy-panel max-w-full items-center gap-legacy-10 border-b border-legacy-line px-legacy-16"
      >
        <Search class="text-legacy-ink-muted" :size="20" :stroke-width="1.75" aria-hidden="true" />
        <Input
          v-model="query"
          :variant="InputVariant.Palette"
          type="search"
          placeholder="Search games, actions and settings"
        />
      </div>
    </KitState>
    <template #review>
      <KitIssue title="Il segnaposto di Field e Bare è del browser" :status="IssueStatus.Proposed">
        Block e Palette colorano il segnaposto in ink-muted; Field e Bare no, e prendono il grigio
        di Chromium, che non segue i temi (in Chiaro e in Scuro non è né ink-muted né ink-faint). Il
        campo «Server» delle impostazioni (Field) e la ricerca delle impostazioni (Bare) hanno
        quindi un segnaposto di un altro colore rispetto al nome mostrato di un gioco (Block).
        <template #current>
          <div class="flex flex-col gap-legacy-8">
            <Input aria-label="Placeholder, now" placeholder="None" />
            <Input
              :variant="InputVariant.Block"
              class="w-legacy-field"
              placeholder="None (Block)"
            />
          </div>
        </template>
        <template #proposed>
          <div class="flex flex-col gap-legacy-8">
            <Input
              aria-label="Placeholder, proposed"
              placeholder="None"
              class="placeholder:text-legacy-ink-muted"
            />
            <Input
              :variant="InputVariant.Block"
              class="w-legacy-field"
              placeholder="None (Block)"
            />
          </div>
        </template>
        <template #solution>
          placeholder:text-ink-muted nella base di inputVariants (input/variants.ts) e nell'input di
          SearchField, invece che in due varianti sole.
        </template>
      </KitIssue>
      <KitIssue
        title="Valore regular nel campo, medium nella tendina"
        :status="IssueStatus.Proposed"
      >
        Input scrive il valore in body (peso 400), Select e DateTimeField in label (500). In una
        pagina di impostazioni i valori scelti hanno due pesi a seconda del controllo.
        <template #current>
          <div class="flex flex-col items-start gap-legacy-8">
            <Input model-value="wfc.example" aria-label="Weight, a text field" />
            <Select model-value="en">
              <SelectTrigger aria-label="Weight, now"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="en">English</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </template>
        <template #proposed>
          <div class="flex flex-col items-start gap-legacy-8">
            <Input model-value="wfc.example" aria-label="Weight, a text field too" />
            <Select model-value="en">
              <SelectTrigger aria-label="Weight, proposed" class="font-legacy-regular">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="en">English</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </template>
        <template #solution>
          Un valore è contenuto, non un'etichetta: Select e DateTimeField scrivono il valore in body
          (select/variants.ts, date-time-field/variants.ts). Oppure tutti in label: lo sceglie il
          proprietario, purché sia uno.
        </template>
      </KitIssue>
    </template>
  </KitSection>
</template>
