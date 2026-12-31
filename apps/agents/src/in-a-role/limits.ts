// What an AI in a role is held to, by whoever runs it. Seconds are real ones.

export type Limits = {
  /** How long it waits after a line, so that what comes together is one turn. */
  readonly settles: number
  /** How often in a row it is woken by other AIs alone (`model.md`, "An AI that is spoken to"). */
  readonly inARow: number
  /** How many turns it may take in how long. More waits; nothing is lost. */
  readonly turns: number; readonly 'turns in': number
  /** How long one turn may take, and how many messages it may send in one. */
  readonly thinks: number; readonly sends: number
  /** How much of what it was told and said before its model is given again, in signs: the newest. */
  readonly remembers: number
  /** How many lines that woke nobody are held, to be given with the next that does. */
  readonly held: number
  /** After how long with no word from anybody it closes its looks, so that a session left by all others can rest. */
  readonly quiet: number
  /** The same for a role that lets go whoever is away: there it leaves, and what it steered goes on by itself. */
  readonly away: number
  /** How often it looks which places its role sees, and, with its looks closed, whether somebody is there again. */
  readonly looksAgain: number
  /** How many AIs run here at once: for one person, in one session, and in all. */
  readonly ofOne: number; readonly inOneSession: number; readonly all: number
}
export const LIMITS: Limits = {
  settles: 1, inARow: 3, turns: 20, 'turns in': 600, thinks: 120, sends: 40, remembers: 200_000, held: 100, quiet: 600, away: 3600, looksAgain: 30, ofOne: 4, inOneSession: 6, all: 40,
}
