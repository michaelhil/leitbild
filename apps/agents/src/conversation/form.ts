// A conversation of a person with the assistant, outside of any session or beside one. It belongs to one person, who finds it again by its
// name; and one that begins with a session belongs to that session too, and goes on with no other.
//
//   GET    /conversations                 the person's conversations, the last one spoken in first
//   GET    /conversations?name=…&since=2  one of them: what was said in it after number 2; with no "since", all of it
//   POST   /conversations                 {"words": "…"} begins one; with "name" it goes on. With "session" the person lets the
//                                         assistant into that session, for this one turn: into the place the session has
//                                         for it (`people/assistant`), and where it has none, that is refused
//   DELETE /conversations                 {"name": "…"} ends it: a turn under way stops, and nothing of it is kept
//
// POST answers at once: what the assistant says is read with GET, as long as `is` says "answering". Every answer has `done`; a refusal
// has `why`, `instead` and `because` beside it, as everywhere in the model.

export const CONVERSATIONS = '/conversations'

/** What the assistant requested in a session, and whether it was done. `card`: with it the assistant put a card, one step that waits for a
 *  person's yes, and this is its title, as the assistant wrote it. Then only the card is there: what came of the step, the session says. */
export type Requested = { readonly session: string; readonly component: string; readonly action: string; readonly done: boolean; readonly why?: string; readonly card?: string }
export type Said = {
  /** Counted from 1 in each conversation. */
  readonly n: number
  readonly by: 'person' | 'assistant'
  /** What was said. Of a turn that came to nothing: nothing, and `failed` says why, in words for the person. */
  readonly words: string
  /** When, as a date with its time. */
  readonly at: string
  /** The session into which the person let the assistant with these words. */
  readonly session?: string
  /** Of the assistant: which documents it read for it, and what it requested. */
  readonly read?: readonly string[]
  readonly requested?: readonly Requested[]
  readonly failed?: string
}
/** As it is kept. */
/** `session`: the one it belongs to, where it began with one. */
export type Conversation = { readonly name: string; readonly person: string; readonly title: string; readonly session?: string; readonly said: readonly Said[] }
/** `unanswered`: the program ended before the assistant had answered. Whatever is said next goes on from there. */
export type Is = 'waiting' | 'answering' | 'unanswered'
/** As it is told in the list, and by itself. */
export type Listed = { readonly name: string; readonly title: string; readonly is: Is; readonly at: string; readonly n: number; readonly session?: string }
export type Told = Listed & { readonly said: readonly Said[] }
