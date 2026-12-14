<script setup lang="ts">
// Kit (Trello #104): Button's own icon, `icon` before the words and `icon` + `label` alone, at the
// sizes the app uses, on the desktop and on the phone (touch density). The review board of the
// text-only buttons was decided by the owner (2026-11-22) and carried by every screen, so it is
// gone; the rule is in docs/frontend-conventions.md («Icons on buttons»).
import {
  Check,
  CloudUpload,
  FolderPlus,
  Pin,
  Play,
  RefreshCw,
  Save,
  Share,
  Trash2,
  Undo2,
  X,
} from '@lucide/vue'
import { Button, ButtonSize, ButtonVariant } from '@/design-system-legacy/components/button'
import KitSection from '@/design-system-legacy/kit/KitSection.vue'
import KitState from '@/design-system-legacy/kit/KitState.vue'
</script>

<template>
  <KitSection title="Button · icona">
    <KitState label="icon + text · Primary Large (iconFilled: the app's play triangle)">
      <Button :variant="ButtonVariant.Primary" :size="ButtonSize.Large" :icon="Play" icon-filled>
        Riprendi
      </Button>
    </KitState>
    <KitState label="icon + text · Medium (a dialog's pair)">
      <div class="flex flex-wrap items-center gap-legacy-8">
        <Button :size="ButtonSize.Medium" :icon="X">Annulla</Button>
        <Button :variant="ButtonVariant.Primary" :size="ButtonSize.Medium" :icon="Check">
          Usa questa copertina
        </Button>
      </div>
    </KitState>
    <KitState label="icon + text · Default, Tall, Small">
      <div class="flex flex-wrap items-center gap-legacy-8">
        <Button :icon="FolderPlus">Aggiungi una cartella…</Button>
        <Button :size="ButtonSize.Tall" :icon="Share">Esporta…</Button>
        <Button :variant="ButtonVariant.GhostRegular" :size="ButtonSize.Small" :icon="Undo2">
          Ripristina
        </Button>
      </div>
    </KitState>
    <KitState label="icon + text · Danger, and disabled (the whole button fades)">
      <div class="flex flex-wrap items-center gap-legacy-8">
        <Button :variant="ButtonVariant.Danger" :size="ButtonSize.Medium" :icon="Trash2">
          Elimina lo slot 2
        </Button>
        <Button :size="ButtonSize.Medium" :icon="Save" disabled>Salva</Button>
      </div>
    </KitState>
    <KitState label="icon only (label = aria-label + tooltip) · IconRow, IconSmall, Icon, ToolIcon">
      <div class="flex flex-wrap items-center gap-legacy-8">
        <Button :size="ButtonSize.IconRow" :icon="Play" icon-filled label="Gioca questa" />
        <Button
          :variant="ButtonVariant.GhostRegular"
          :size="ButtonSize.IconSmall"
          :icon="Pin"
          label="Mostra questa in libreria"
        />
        <Button :size="ButtonSize.Icon" :icon="Share" label="Esporta…" />
        <Button
          :variant="ButtonVariant.Primary"
          :size="ButtonSize.ToolIcon"
          :icon="Play"
          icon-filled
          label="Riprendi"
        />
      </div>
    </KitState>
    <KitState label="icon only · disabled">
      <Button :size="ButtonSize.IconRow" :icon="Trash2" label="Togli" disabled />
    </KitState>
    <KitState
      label="On the phone (touch density): icons one step larger; IconRow 44, icon + text Default and Large"
    >
      <div data-density="touch" class="flex flex-wrap items-center gap-legacy-8">
        <Button :size="ButtonSize.IconRow" :icon="Play" icon-filled label="Gioca questa" />
        <Button :icon="FolderPlus">Aggiungi una cartella…</Button>
        <Button :variant="ButtonVariant.Primary" :size="ButtonSize.Large" :icon="Play" icon-filled>
          Riprendi
        </Button>
      </div>
    </KitState>
    <KitState
      label="RowAction: the phone list's «Riprendi» / «Gioca», 32 drawn, 44 to the touch (the dashed box)"
    >
      <div
        data-density="touch"
        class="flex w-legacy-page max-w-full items-center gap-legacy-12 rounded-legacy-card border border-legacy-line bg-legacy-surface-raised py-legacy-8 pr-legacy-8 pl-legacy-control-pad"
      >
        <div class="flex min-w-legacy-0 flex-1 flex-col gap-legacy-2">
          <span class="truncate font-legacy-semibold">Pokémon Smeraldo</span>
          <span class="truncate text-legacy-caption text-legacy-ink-muted">GBA · ieri</span>
        </div>
        <Button
          :variant="ButtonVariant.Primary"
          :size="ButtonSize.RowAction"
          :icon="Play"
          icon-filled
          label="Riprendi"
          class="before:outline-legacy-ring before:outline-legacy-ink-faint before:outline-dashed"
        />
        <Button :size="ButtonSize.RowAction" :icon="Play" icon-filled label="Gioca" />
      </div>
    </KitState>
    <KitState
      label="Glyph: the library's play button on the phone (2026-12-02), the triangle alone in accent, the same on every game; 44 to the touch (the dashed box), a shadow keeps it readable over a cover"
    >
      <div class="flex flex-wrap items-center gap-legacy-12">
        <div
          data-density="touch"
          class="flex w-legacy-page max-w-full items-center gap-legacy-12 rounded-legacy-card border border-legacy-line bg-legacy-surface-raised py-legacy-8 pr-legacy-8 pl-legacy-control-pad"
        >
          <div class="flex min-w-legacy-0 flex-1 flex-col gap-legacy-2">
            <span class="truncate font-legacy-semibold">Pokémon Smeraldo</span>
            <span class="truncate text-legacy-caption text-legacy-ink-muted">GBA · ieri</span>
          </div>
          <Button
            :variant="ButtonVariant.Glyph"
            :size="ButtonSize.Glyph"
            :icon="Play"
            icon-filled
            label="Riprendi"
            class="before:outline-legacy-ring before:outline-legacy-ink-faint before:outline-dashed"
          />
        </div>
        <div
          data-density="touch"
          class="relative size-legacy-capsule-touch rounded-legacy-card bg-legacy-ink"
        >
          <Button
            :variant="ButtonVariant.Glyph"
            :size="ButtonSize.Glyph"
            :icon="Play"
            icon-filled
            label="Gioca"
            class="absolute right-legacy-6 bottom-legacy-6"
          />
        </div>
      </div>
    </KitState>
    <KitState
      label="RowTool: a row's action with its words (Cloud «Carica», «Rimuovi dal cloud», «Aggiorna»): 24 on the desktop; on the phone 28 drawn, 44 to the touch (the dashed box)"
    >
      <div class="flex w-legacy-page max-w-full flex-col gap-legacy-8">
        <div
          v-for="density in ['desktop', 'touch']"
          :key="density"
          :data-density="density === 'touch' ? 'touch' : undefined"
          class="flex flex-col rounded-legacy-card border border-legacy-line bg-legacy-surface-raised"
        >
          <div class="flex items-center justify-between gap-legacy-8 px-legacy-12 py-legacy-6">
            <span class="text-legacy-caption text-legacy-ink-muted">Giochi</span>
            <Button :size="ButtonSize.RowTool" :icon="RefreshCw">Aggiorna</Button>
          </div>
          <div
            class="flex items-center gap-legacy-8 border-t border-legacy-line px-legacy-12 py-legacy-6"
          >
            <div class="flex min-w-legacy-0 flex-1 flex-col gap-legacy-2">
              <span class="font-legacy-medium">Pokémon Smeraldo</span>
              <span class="text-legacy-caption text-legacy-ink-muted">GBA · 16 MB · solo qui</span>
            </div>
            <Button
              :size="ButtonSize.RowTool"
              :icon="CloudUpload"
              class="touch:before:outline-legacy-ring touch:before:outline-legacy-ink-faint touch:before:outline-dashed"
              >Carica</Button
            >
          </div>
          <div
            class="flex items-center gap-legacy-8 border-t border-legacy-line px-legacy-12 py-legacy-6"
          >
            <div class="flex min-w-legacy-0 flex-1 flex-col gap-legacy-2">
              <span class="font-legacy-medium">Golden Sun</span>
              <span class="text-legacy-caption text-legacy-ink-muted"
                >GBA · 8 MB · anche sul cloud</span
              >
            </div>
            <Button :size="ButtonSize.RowTool" :icon="Trash2">Rimuovi dal cloud</Button>
          </div>
        </div>
      </div>
    </KitState>
  </KitSection>
</template>
