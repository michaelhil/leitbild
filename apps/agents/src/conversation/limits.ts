// What the whole of it is held to. None of these is by person or address: they protect the machine and the money.

export type Limits = {
  /** How many conversations are answered at once, and how many turns begin in one hour, by everybody together. */
  readonly atOnce: number; readonly turns: number
  /** How long one turn may take, in seconds, and how often it may ask the model. */
  readonly takes: number; readonly asks: number
  /** How much of what was said before the model is given, in signs: the newest. What is older stays kept. */
  readonly before: number
}
export const LIMITS: Limits = { atOnce: 8, turns: 120, takes: 600, asks: 24, before: 200_000 }
