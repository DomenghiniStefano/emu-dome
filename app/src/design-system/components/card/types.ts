/** One fact of a data card: its label, its value, and whether the value is a code, a fingerprint
 * or an id (drawn in the monospace font). */
export interface CardFact {
  label: string
  value: string
  code?: boolean
}
