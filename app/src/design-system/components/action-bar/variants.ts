// Kit `ed-actionbar` (PATTERNS «Barra d'azione fissa in fondo»): the phone's actions fixed at the
// bottom while the content scrolls over it (Carica · Salva in «Tutti gli slot», «Elimina N» with its
// note in the Saves).

// Sticky at the bottom, its buttons in equal columns 8 apart, padding 12 16, the edge on top, the
// sheet's ground; on the phone 12 over the system's bar (1269, 1270, 1631). Inside the quick menu it
// reaches the panel's edges and takes its ground (1272).
export const ACTION_BAR =
  'sticky bottom-0 z-sticky grid grid-flow-col auto-cols-fr gap-2 border-t border-outline-variant bg-surface-sheet px-layout-margin-touch pt-3 pb-(--d-actionbar-pb) font-sans *:data-[slot=ed-btn]:w-full in-data-[slot=ed-qm]:-bottom-(--d-qm-pad-b) in-data-[slot=ed-qm]:mt-auto in-data-[slot=ed-qm]:-mx-(--d-qm-pad-x) in-data-[slot=ed-qm]:-mb-(--d-qm-pad-b) in-data-[slot=ed-qm]:px-(--d-qm-pad-x) in-data-[slot=ed-qm]:bg-inherit'
// The note over the buttons, across the whole bar (1271).
export const ACTION_BAR_NOTE =
  'col-span-full row-start-1 m-0 text-(length:--d-caption-fs) leading-(--d-caption-lh) font-normal tabular-nums text-ink-muted'
