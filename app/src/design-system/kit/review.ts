// The Kit page as a review board: every
// section registers itself with the issues written under it (KitIssue.vue), so the index can list
// the sections by the Kit's groups, count what is still open and show only the sections with
// something to decide. Development only, like the whole kit/ folder.
import type { InjectionKey, Ref } from 'vue'
import { computed, inject, onBeforeUnmount, provide, reactive, ref } from 'vue'

// The Kit README's «Componenti» groups, in its order, then the feature samples (kit/features/).
export const KitGroup = {
  Foundations: 'foundations',
  Base: 'base',
  Overlay: 'overlay',
  Navigation: 'navigation',
  Settings: 'settings',
  Controls: 'controls',
  Library: 'library',
  QuickMenu: 'quick-menu',
  Patterns: 'patterns',
  Features: 'features',
} as const
export type KitGroup = (typeof KitGroup)[keyof typeof KitGroup]

export const KIT_GROUP_TITLES: Record<KitGroup, string> = {
  [KitGroup.Foundations]: 'Foundations',
  [KitGroup.Base]: 'Componenti di base',
  [KitGroup.Overlay]: 'Overlay',
  [KitGroup.Navigation]: 'Navigazione',
  [KitGroup.Settings]: 'Impostazioni',
  [KitGroup.Controls]: 'Controlli',
  [KitGroup.Library]: 'Libreria',
  [KitGroup.QuickMenu]: 'Menu rapido e salvataggi',
  [KitGroup.Patterns]: 'Pattern',
  [KitGroup.Features]: 'Schermate di prova',
}

// Each section's group, by its file name (`sections/<Name>Section.vue`). A section missing here
// fails kit/coverage.test.ts; SideNav is a Kit card the README's list does not name (Navigazione).
const GROUPED: [KitGroup, string[]][] = [
  [KitGroup.Foundations, ['Foundations']],
  [
    KitGroup.Base,
    ['Badge', 'Banner', 'Button', 'CaptureField', 'Card', 'Checkbox', 'Chip', 'DateTimeField'],
  ],
  [KitGroup.Base, ['EmptyState', 'Input', 'Kbd', 'Link', 'ListItem', 'Progress', 'RadioGroup']],
  [KitGroup.Base, ['Segmented', 'Select', 'Slider', 'StatTile', 'Switch', 'Tabs', 'Tooltip']],
  [KitGroup.Overlay, ['Dialog', 'Menu', 'Popover', 'Snackbar']],
  [KitGroup.Navigation, ['Navigation', 'ButtonBar', 'SideNav']],
  [KitGroup.Settings, ['SettingRow', 'ScopeBar']],
  [KitGroup.Controls, ['BindingRow', 'TesterCard', 'TouchControls']],
  [KitGroup.Library, ['GameCover', 'CoverTile', 'GameRow', 'ContinueCard', 'DetailsHero']],
  [KitGroup.QuickMenu, ['QuickMenu', 'SlotTile', 'ToolTiles', 'QuickSettings', 'SaveConflict']],
  [
    KitGroup.Patterns,
    ['AppShell', 'SectionPage', 'LabelledBlock', 'CommandPalette', 'PageStates', 'GameHud'],
  ],
  // Ridisegno 2 · 04: Domì and the scenes.
  [KitGroup.Patterns, ['Domi', 'Scan', 'GameOpen', 'Onboarding']],
  // Ridisegno 2 · 17: the mark.
  [KitGroup.Foundations, ['Brand']],
]
export const SECTION_GROUPS: Record<string, KitGroup> = Object.fromEntries(
  GROUPED.flatMap(([group, names]) => names.map(name => [name, group])),
)

// Where an issue is: noticed and described, a solution shown beside it, or decided (kept until the
// decision is carried out, then the issue is deleted).
export const IssueStatus = {
  Open: 'open',
  Proposed: 'proposed',
  Decided: 'decided',
} as const
export type IssueStatus = (typeof IssueStatus)[keyof typeof IssueStatus]

export const ISSUE_STATUS_LABELS: Record<IssueStatus, string> = {
  [IssueStatus.Open]: 'Da vedere',
  [IssueStatus.Proposed]: 'Proposta',
  [IssueStatus.Decided]: 'Deciso',
}

export interface KitSectionEntry {
  id: string
  title: string
  group: KitGroup
  /** Issues not decided yet. */
  open: number
}

interface KitBoard {
  sections: KitSectionEntry[]
  onlyOpen: Ref<boolean>
}

const BOARD: InjectionKey<KitBoard> = Symbol('kit-board')
const SECTION: InjectionKey<KitSectionEntry> = Symbol('kit-section')

/** KitPage: the board every section and issue registers into. */
export function provideKitBoard() {
  const board: KitBoard = { sections: reactive([]), onlyOpen: ref(false) }
  provide(BOARD, board)
  return board
}

/** KitSection: registers the section, and tells whether the filter hides it. */
export function useKitSection(id: string, title: string, group: KitGroup) {
  const board = inject(BOARD, null)
  const entry = reactive<KitSectionEntry>({ id, title, group, open: 0 })
  board?.sections.push(entry)
  provide(SECTION, entry)
  onBeforeUnmount(() => {
    if (!board) return
    const at = board.sections.indexOf(entry)
    if (at >= 0) board.sections.splice(at, 1)
  })
  return computed(() => !!board?.onlyOpen.value && entry.open === 0)
}

/** KitIssue: counts itself on its section while it is not decided. */
export function useKitIssue(status: () => IssueStatus) {
  const section = inject(SECTION, null)
  if (!section) return
  const counted = status() !== IssueStatus.Decided
  if (counted) section.open++
  onBeforeUnmount(() => {
    if (counted) section.open--
  })
}
