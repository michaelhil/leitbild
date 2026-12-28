// A conversation of a person with the assistant, outside of any session. It belongs to one person, who finds it again by its name.
//
//   GET    /conversations                 the person's conversations, the last one spoken in first
//   GET    /conversations?name=…&since=2  one of them: what was said in it after number 2; with no "since", all of it
//   POST   /conversations                 {"words": "…"} begins one; with "name" it goes on. With "session" the person lets the
//                                         assistant look and request in that session, for this one turn
//   DELETE /conversations                 {"name": "…"} ends it: a turn under way stops, and nothing of it is kept
//
// POST answers at once: what the assistant says is read with GET, as long as `is` says "answering". Every answer has `done`; a refusal
// has `why`, `instead` and `because` beside it, as everywhere in the model.

export const CONVERSATIONS = '/conversations'

/** What the assistant requested in a session, and whether it was done. */
export type Requested = { readonly session: string; readonly component: string; readonly action: string; readonly done: boolean; readonly why?: string }
export type Said = {
  /** Counted from 1 in each conversation. */
  readonly n: number
  readonly by: 'person' | 'assistant'
  /** What was said. Of a turn that came to nothing: nothing, and `failed` says why. */
  readonly words: string
  /** When, as a date with its time. */
  readonly at: string
  /** The session in which the person let the assistant act with these words. */
  readonly session?: string
  /** Of the assistant: which documents it read for it, and what it requested. */
  readonly read?: readonly string[]
  readonly requested?: readonly Requested[]
  readonly failed?: string
}
/** As it is kept. */
export type Conversation = { readonly name: string; readonly person: string; readonly title: string; readonly said: readonly Said[] }
/** `unanswered`: the program ended before the assistant had answered. Whatever is said next goes on from there. */
export type Is = 'waiting' | 'answering' | 'unanswered'
/** As it is told in the list, and by itself. */
export type Listed = { readonly name: string; readonly title: string; readonly is: Is; readonly at: string; readonly n: number }
export type Told = Listed & { readonly said: readonly Said[] }
