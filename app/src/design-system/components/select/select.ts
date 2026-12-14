/** One option of a Select: its value, its name, and whether it can be chosen now. */
export interface SelectOption {
  value: string
  label: string
  disabled?: boolean
}
