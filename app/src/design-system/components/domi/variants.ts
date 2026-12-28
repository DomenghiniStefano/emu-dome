// Domì, the mascot (DS.md §4 «Domi», illustrazioni/Domi.md): its actions and expressions, under the
// package's words (`ed-domi--<action>`, `is-<expression>`).

/** The 12 actions, with their length in ms. `rise` and `peek` only first; `sleep`, `think`,
 * `look` and `dance` best last (they end in a pose of their own). */
export const DomiAction = {
  Idle: 'idle', // 12000: looks around, settles
  Wave: 'wave', // 3600
  Hop: 'hop', // 2400
  Peek: 'peek', // 5600, once first: ends hidden behind the scene's edge
  Rise: 'rise', // 1500, once first: rises from the scene's edge
  Look: 'look', // 5200: from point A to B (`--ed-domi-look-x/-y`, `…-x2/-y2`)
  Point: 'point', // 3800: `--ed-domi-dir`, `--ed-domi-ang`
  Sleep: 'sleep', // 8000
  Cheer: 'cheer', // 2800
  Think: 'think', // 5200
  Catch: 'catch', // 3000: contact at 1000, the scene swaps its object for `held`
  Dance: 'dance', // 4000
} as const
export type DomiAction = (typeof DomiAction)[keyof typeof DomiAction]

/** The 8 expressions: they win over the action's eyes. */
export const DomiExpression = {
  Open: 'open',
  Joy: 'joy',
  Wink: 'wink',
  Wide: 'wide',
  Puzzled: 'puzzled',
  Focus: 'focus',
  Sleepy: 'sleepy',
  Nap: 'nap',
} as const
export type DomiExpression = (typeof DomiExpression)[keyof typeof DomiExpression]
