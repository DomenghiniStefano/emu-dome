<script setup lang="ts">
// Kit «QuickMenu» (package DS.md «QuickMenu», frames a06-000, a06-006, a06-012, a06-240): the side
// panel over the paused game on the computer and in TV, an inner level (← and its title), the
// outcome with «Annulla» over the base, the phone's sheet at 66 % with its handle and the cue over
// its base, the sheet grown, the phone on its side. Top (the game's name, «Chiudi il gioco») ·
// body that scrolls (pages, tools, speed) · base (the strip of slots, Carica · Salva, «Riprendi il
// gioco»). Drawn only; fake data; each sample only at its own density.
import { ref } from 'vue'
import {
  Camera,
  Gamepad2,
  LayoutGrid,
  Maximize,
  Monitor,
  Play,
  Power,
  RefreshCw,
  Save,
  Sparkles,
  Upload,
  VolumeX,
} from '@lucide/vue'
import { Button, ButtonEmphasis, ButtonSize, ButtonTone } from '@/design-system/components/button'
import { ChoiceGroup } from '@/design-system/components/card'
import { Kbd, KbdTone } from '@/design-system/components/kbd'
import { CheatItem, List, ListItem, ListItemTrail } from '@/design-system/components/list'
import {
  QM_RESUME_WIDE,
  QuickMenu,
  QuickMenuAction,
  QuickMenuActions,
  QuickMenuBase,
  QuickMenuBody,
  QuickMenuForm,
  QuickMenuPages,
  QuickMenuTop,
} from '@/design-system/components/quick-menu'
import { SpeedSlider, type SpeedStop } from '@/design-system/components/slider'
import { Snackbar, SnackbarHostForm } from '@/design-system/components/snackbar'
import { SlotCell, SlotStrip, SlotTag, SlotTagKind } from '@/design-system/components/slot-tile'
import { ToolTile, ToolTiles, ToolTilesColumns } from '@/design-system/components/tool-tiles'
import { KitDensity, useKit } from '@/design-system/kit/kitState'

const kit = useKit()
const is = (density: KitDensity) => kit.density === density

const block = 'flex flex-col gap-4'
const head = 'm-0 text-subhead text-ink'
const stage = 'relative overflow-hidden rounded-lg'
const sheetStage = 'relative flex flex-col justify-end overflow-hidden rounded-3xl'
const shot = 'block size-full'
const wh = (width: number, height: number) => ({ width: `${width}px`, height: `${height}px` })
const game = {
  background: 'linear-gradient(135deg, var(--cover-1), var(--cover-3) 55%, var(--cover-2))',
}
const pic = {
  background: 'linear-gradient(45deg, var(--cover-1), var(--cover-2) 60%, var(--cover-3))',
}

const slot = ref('1')
const speed = ref('1')
const slow: SpeedStop[] = [
  { value: '0.25', label: '0,25×' },
  { value: '0.5', label: '0,5×' },
  { value: '0.75', label: '0,75×' },
]
const normal: SpeedStop = { value: '1', label: '1×' }
const fast: SpeedStop[] = [
  { value: '2', label: '2×' },
  { value: '3', label: '3×' },
  { value: '4', label: '4×' },
  { value: 'max', label: 'Massima', short: 'Max' },
]
const expanded = ref(false)
const grown = ref(true)
const cheats = ref([true, false])

// The outcome over the base (a06-004), where the menu's host puts it (SnackbarHostForm.QuickMenu).
const undo = { label: 'Annulla', run: () => {} }
const outcomeAt = 'absolute inset-x-(--qm-pad) bottom-full mb-(--qm-over-base)'
</script>

<template>
  <section v-if="!is(KitDensity.Touch)" :class="block">
    <h3 :class="head">Pannello laterale sopra il gioco in pausa (a06-240)</h3>
    <div :class="stage" :style="[game, is(KitDensity.Tv) ? wh(1400, 900) : wh(960, 760)]">
      <QuickMenu :form="QuickMenuForm.Drawer">
        <QuickMenuTop title="Pocket Quest Advance">
          <template #actions>
            <Button :size="ButtonSize.Small" :tone="ButtonTone.DangerInk" :icon="Power"
              >Chiudi il gioco</Button
            >
          </template>
        </QuickMenuTop>
        <QuickMenuBody>
          <QuickMenuPages label="Pagine" layout="list">
            <ListItem :icon="LayoutGrid" title="Tutti gli slot" :trail="ListItemTrail.Page" />
            <ListItem :icon="Monitor" title="Schermi e immagine" :trail="ListItemTrail.Page" />
            <ListItem
              :icon="Sparkles"
              title="Trucchi"
              value="1 attivo"
              :trail="ListItemTrail.Page"
            />
          </QuickMenuPages>
          <ToolTiles :columns="ToolTilesColumns.Row" aria-label="Strumenti">
            <ToolTile :icon="RefreshCw" label="Riavvia" />
            <ToolTile :icon="Camera" label="Cattura" />
            <ToolTile :icon="Maximize" label="Schermo intero" />
            <ToolTile :icon="VolumeX" label="Muto" :pressed="false" />
          </ToolTiles>
          <SpeedSlider v-model="speed" :slow-stops="slow" :normal="normal" :fast-stops="fast" />
        </QuickMenuBody>
        <QuickMenuBase>
          <ChoiceGroup v-model="slot" aria-label="Slot" as-child>
            <SlotStrip>
              <SlotCell value="auto" name="Automatico" when="Oggi, 11:04"
                ><template #shot><span :class="shot" :style="pic" /></template
              ></SlotCell>
              <SlotCell value="1" name="Slot 1" when="Ieri, 13:15"
                ><template #shot><span :class="shot" :style="pic" /></template
                ><template #tag
                  ><SlotTag :kind="SlotTagKind.Quick">Rapido</SlotTag></template
                ></SlotCell
              >
              <SlotCell value="5" name="Slot 5" empty />
              <SlotCell more>Tutti gli slot</SlotCell>
            </SlotStrip>
          </ChoiceGroup>
          <QuickMenuActions>
            <QuickMenuAction :icon="Upload" label="Carica" note="Slot 1 · ieri, 13:15"
              ><Kbd>F4</Kbd></QuickMenuAction
            >
            <QuickMenuAction :icon="Save" label="Salva" note="Sullo slot 1"
              ><Kbd>F1</Kbd></QuickMenuAction
            >
          </QuickMenuActions>
          <Button :emphasis="ButtonEmphasis.High" :icon="Play" :class="QM_RESUME_WIDE"
            >Riprendi il gioco<Kbd :tone="KbdTone.OnAccent">Esc</Kbd></Button
          >
        </QuickMenuBase>
      </QuickMenu>
    </div>

    <h3 :class="head">Un livello interno: ← e il titolo, la base resta (a06-101)</h3>
    <div :class="stage" :style="[game, is(KitDensity.Tv) ? wh(1400, 900) : wh(960, 560)]">
      <QuickMenu :form="QuickMenuForm.Drawer">
        <QuickMenuTop title="Trucchi" back />
        <QuickMenuBody>
          <List>
            <CheatItem v-model="cheats[0]" title="Soldi infiniti" no-more />
            <CheatItem v-model="cheats[1]" title="Vite infinite" no-more />
          </List>
        </QuickMenuBody>
        <QuickMenuBase>
          <Button :emphasis="ButtonEmphasis.High" :icon="Play" :class="QM_RESUME_WIDE"
            >Riprendi il gioco</Button
          >
        </QuickMenuBase>
      </QuickMenu>
    </div>

    <h3 :class="head">
      Dopo un salvataggio: l’esito con «Annulla» sopra la base, al posto dell’indizio (a06-004)
    </h3>
    <div :class="stage" :style="[game, is(KitDensity.Tv) ? wh(1400, 900) : wh(960, 560)]">
      <QuickMenu :form="QuickMenuForm.Drawer">
        <QuickMenuTop title="Pocket Quest Advance" />
        <QuickMenuBody>
          <ToolTiles :columns="ToolTilesColumns.Row" aria-label="Strumenti">
            <ToolTile :icon="RefreshCw" label="Riavvia" />
            <ToolTile :icon="Camera" label="Cattura" />
            <ToolTile :icon="VolumeX" label="Muto" :pressed="true" />
          </ToolTiles>
        </QuickMenuBody>
        <QuickMenuBase>
          <div :class="outcomeAt">
            <Snackbar
              text="Salvato nello slot 1"
              :action="undo"
              :form="SnackbarHostForm.QuickMenu"
            />
          </div>
          <QuickMenuActions>
            <QuickMenuAction :icon="Upload" label="Carica" note="Slot 1 · oggi, 11:47" />
            <QuickMenuAction :icon="Save" label="Salva" note="Sullo slot 1" />
          </QuickMenuActions>
          <Button :emphasis="ButtonEmphasis.High" :icon="Play" :class="QM_RESUME_WIDE"
            >Riprendi il gioco</Button
          >
        </QuickMenuBase>
      </QuickMenu>
    </div>
  </section>

  <section v-if="is(KitDensity.Touch)" :class="block">
    <h3 :class="head">Telefono · il foglio al 66 % con la maniglia (a06-000, a06-012)</h3>
    <div :class="sheetStage" :style="[game, wh(360, 780)]">
      <QuickMenu v-model:expanded="expanded" :form="QuickMenuForm.Sheet">
        <QuickMenuTop title="Pocket Quest Advance">
          <template #actions>
            <Button
              :size="ButtonSize.Small"
              :tone="ButtonTone.DangerInk"
              :icon="Power"
              aria-label="Chiudi il gioco"
              >Chiudi</Button
            >
          </template>
        </QuickMenuTop>
        <QuickMenuBody>
          <QuickMenuPages label="Pagine" layout="row">
            <ListItem :icon="LayoutGrid" title="Tutti gli slot" :trail="ListItemTrail.Page" />
            <ListItem :icon="Monitor" title="Schermi e immagine" :trail="ListItemTrail.Page" />
            <ListItem
              :icon="Sparkles"
              title="Trucchi"
              value="1 attivo"
              :trail="ListItemTrail.Page"
            />
            <ListItem :icon="Gamepad2" title="Controlli touch" :trail="ListItemTrail.Page" />
          </QuickMenuPages>
          <ToolTiles :columns="ToolTilesColumns.Row" aria-label="Strumenti">
            <ToolTile :icon="RefreshCw" label="Riavvia" />
            <ToolTile :icon="Camera" label="Cattura" />
            <ToolTile :icon="VolumeX" label="Muto" :pressed="false" />
          </ToolTiles>
          <SpeedSlider v-model="speed" :slow-stops="slow" :normal="normal" :fast-stops="fast" />
        </QuickMenuBody>
        <QuickMenuBase>
          <QuickMenuActions>
            <QuickMenuAction :icon="Upload" label="Carica" note="Slot 1 · ieri, 13:15" />
            <QuickMenuAction :icon="Save" label="Salva" note="Sullo slot 1" />
          </QuickMenuActions>
          <Button :emphasis="ButtonEmphasis.High" :icon="Play" :class="QM_RESUME_WIDE"
            >Riprendi il gioco</Button
          >
        </QuickMenuBase>
      </QuickMenu>
    </div>

    <h3 :class="head">
      Il foglio allargato: tutto meno i 48 in alto, il gioco resta al suo posto (a06-012). Al 66 %
      qui sopra, quando il corpo non sta tutto, l’indizio sopra la base porta giù
    </h3>
    <div :class="sheetStage" :style="[game, wh(360, 780)]">
      <QuickMenu v-model:expanded="grown" :form="QuickMenuForm.Sheet">
        <QuickMenuTop title="Trucchi" back />
        <QuickMenuBody>
          <List>
            <CheatItem v-model="cheats[0]" title="Soldi infiniti" no-more />
            <CheatItem v-model="cheats[1]" title="Vite infinite" no-more />
          </List>
        </QuickMenuBody>
        <QuickMenuBase>
          <Button :emphasis="ButtonEmphasis.High" :icon="Play" :class="QM_RESUME_WIDE"
            >Riprendi il gioco</Button
          >
        </QuickMenuBase>
      </QuickMenu>
    </div>

    <h3 :class="head">Telefono in orizzontale · Carica · Salva · Riprendi su una fila (a06-006)</h3>
    <div :class="stage" :style="[game, wh(780, 360)]">
      <QuickMenu :form="QuickMenuForm.Drawer">
        <QuickMenuTop title="Pocket Quest Advance">
          <template #actions>
            <Button :size="ButtonSize.Small" :tone="ButtonTone.DangerInk" :icon="Power"
              >Chiudi il gioco</Button
            >
          </template>
        </QuickMenuTop>
        <QuickMenuBody>
          <QuickMenuPages label="Pagine" layout="row">
            <ListItem :icon="LayoutGrid" title="Tutti gli slot" :trail="ListItemTrail.Page" />
            <ListItem :icon="Monitor" title="Schermi e immagine" :trail="ListItemTrail.Page" />
            <ListItem :icon="Gamepad2" title="Controlli touch" :trail="ListItemTrail.Page" />
          </QuickMenuPages>
        </QuickMenuBody>
        <QuickMenuBase row>
          <SpeedSlider v-model="speed" :slow-stops="slow" :normal="normal" :fast-stops="fast" />
          <QuickMenuActions>
            <QuickMenuAction :icon="Upload" label="Carica" note="Ieri, 13:15" />
            <QuickMenuAction :icon="Save" label="Salva" note="Sullo slot 1" />
          </QuickMenuActions>
          <Button
            data-qm-resume
            :emphasis="ButtonEmphasis.High"
            :icon="Play"
            aria-label="Riprendi il gioco"
            :class="QM_RESUME_WIDE"
            >Riprendi</Button
          >
        </QuickMenuBase>
      </QuickMenu>
    </div>
  </section>
</template>
