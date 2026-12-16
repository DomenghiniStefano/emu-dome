/** One option of a Select: its value, its name, and whether it can be chosen now. */
export interface SelectOption {
  value: string
  label: string
  /** Ridisegno 07: a shorter name the field shows on the phone (a ScopeBar's console, «DS»). */
  short?: string
  disabled?: boolean
}
