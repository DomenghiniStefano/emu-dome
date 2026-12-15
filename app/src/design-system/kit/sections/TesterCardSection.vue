<script setup lang="ts">
// Kit «TesterCard» (project/components/TesterCard/preview.html): at rest, three keys held with the
// last press named, while a CaptureField listens, on the phone and in TV. The keys are a generic
// controller's (the Kit's), each in its shape. Each sample only at its own density, the one chosen
// at the top of the page.
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp } from '@lucide/vue'
import { KbdShape } from '@/design-system/components/kbd'
import { TesterCard, type TesterKey } from '@/design-system/components/tester-card'
import { KitDensity, useKit } from '@/design-system/kit/kitState'

const kit = useKit()
const is = (density: KitDensity) => kit.density === density

const block = 'flex flex-col gap-4'
const head = 'm-0 text-subhead text-ink'
const row = 'flex flex-wrap items-start gap-x-8 gap-y-6'
const ex = 'flex flex-col items-start gap-2'
const cap = 'mt-1 max-w-lg font-mono text-caption text-ink-faint'
const { Face, Shoulder, Dpad } = KbdShape

const KEYS: TesterKey[] = [
  { id: 'l', label: 'L', shape: Shoulder },
  { id: 'l2', label: 'L2', shape: Shoulder },
  { id: 'r2', label: 'R2', shape: Shoulder },
  { id: 'r', label: 'R', shape: Shoulder },
  { id: 'left', label: 'Croce sinistra', shape: Dpad, icon: ChevronLeft },
  { id: 'up', label: 'Croce su', shape: Dpad, icon: ChevronUp },
  { id: 'down', label: 'Croce giù', shape: Dpad, icon: ChevronDown },
  { id: 'right', label: 'Croce destra', shape: Dpad, icon: ChevronRight },
  { id: 'a', label: 'A', shape: Face },
  { id: 'b', label: 'B', shape: Face },
  { id: 'x', label: 'X', shape: Face },
  { id: 'y', label: 'Y', shape: Face },
  { id: 'select', label: 'Select', shape: Shoulder },
  { id: 'start', label: 'Start', shape: Shoulder },
  { id: 'l3', label: 'L3', shape: Shoulder },
  { id: 'r3', label: 'R3', shape: Shoulder },
]
</script>

<template>
  <section v-if="is(KitDensity.Desktop)" :class="block">
    <h3 :class="head">Scrivania</h3>
    <div :class="row">
      <div :class="ex">
        <TesterCard :keys="KEYS" :held="[]" exit-key="Home" />
        <span :class="cap">A riposo</span>
      </div>
      <div :class="ex">
        <TesterCard
          :keys="KEYS"
          :held="['r', 'right', 'a']"
          :last="{ button: 'A', action: 'B' }"
          exit-key="Home"
        />
        <span :class="cap"
          >Tre pulsanti tenuti premuti si accendono (selected); sotto, l’ultimo e cosa fa nel
          gioco</span
        >
      </div>
      <div :class="ex">
        <TesterCard
          :keys="KEYS"
          :held="[]"
          prompt="Premi il pulsante del controller che vuoi usare per «B»."
          exit-key="Home"
        />
        <span :class="cap">Mentre un CaptureField ascolta</span>
      </div>
    </div>
  </section>
  <section v-if="is(KitDensity.Touch)" :class="block">
    <h3 :class="head">Telefono · data-density="touch"</h3>
    <div :class="row">
      <div :class="ex" :style="{ width: '328px' }">
        <TesterCard
          :keys="KEYS"
          :held="['a']"
          :last="{ button: 'A', action: 'B' }"
          exit-key="Home"
        />
        <span :class="cap"
          >A tutta larghezza; i tasti alti 36: indicano, non si toccano. Con un controller
          collegato, la riga per uscire</span
        >
      </div>
    </div>
  </section>
  <section v-if="is(KitDensity.Tv)" :class="block">
    <h3 :class="head">TV · data-layout="tv"</h3>
    <div :class="row">
      <div :class="ex">
        <TesterCard
          :keys="KEYS"
          :held="['l', 'up']"
          :last="{ button: 'Croce su', action: 'Croce su' }"
          exit-key="Home"
        />
        <span :class="cap">Larga 560; i tasti alti 48. Col controller si esce con Home</span>
      </div>
    </div>
  </section>
</template>
