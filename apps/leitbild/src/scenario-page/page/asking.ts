// What the panel "Ask" works out: which conversation belongs to the session, when its answer is read again, and how what was said is
// drawn. It knows no page: the clock, the waiting and whether anybody looks are given to it, and it tells what is so now.
import type { Refused } from '@leitbild/scenario'
import type { Conversation, Listed, Said, conversationsAt } from './conversations.ts'
import { refusedBy } from './messages.ts'
import { type RoleHere, isAssistants } from './scenarios.ts'

/** How many signs may be asked at once. */
export const MOST = 4_000
/** To begin with, where nothing was said yet. They fit any session of a plant or a grid. */
export const QUESTIONS = ['What is going on here?', 'Which alarms matter most now, and why?', 'What should I look at first?'] as const

type Conversations = ReturnType<typeof conversationsAt>
/** Whether "Ask" is there: the session has a place for the assistant, and it answers on this site. Without a place nobody is asked. */
export const offersAsking = async (roles: readonly RoleHere[], conversations: Pick<Conversations, 'all'>): Promise<boolean> =>
  roles.some(isAssistants) && await conversations.all() !== undefined
/** The conversation of a session: of those that belong to it, the one spoken in last. */
export const newestOf = (all: readonly Listed[], session: string): Listed | undefined =>
  all.filter(one => one.session === session).reduce<Listed | undefined>((newest, one) => (newest === undefined || one.at > newest.at ? one : newest), undefined)
/** How long to wait before an answer is read again, in milliseconds, when it was waited for so long. */
export const pauseAfter = (waited: number): number => (waited < 30_000 ? 1_000 : 3_000)
/** What was said, and what came of it since: each number once, and none left out between two. */
export const joined = (before: readonly Said[], came: readonly Said[]): readonly Said[] =>
  came.reduce<readonly Said[]>((all, one) => (one.n === (all.at(-1)?.n ?? 0) + 1 ? [...all, one] : all), before)

export type Its = {
  /** `looks`: for the conversation there is. `sends`: the words are on their way. `waits`: for the answer. `ends`: the conversation. */
  readonly does: 'nothing' | 'looks' | 'sends' | 'waits' | 'ends'
  readonly name?: string | undefined
  readonly said: readonly Said[]
  /** Since when an answer is waited for, in milliseconds since 1970. */
  readonly since?: number | undefined
  /** The program ended before it had answered the last words. */
  readonly unanswered?: boolean
  /** Why the last thing that was asked for was not done, in words. */
  readonly wrong?: string | undefined
  /** Nobody has answered for some time. It is tried again by itself. */
  readonly lost?: boolean
}
export const NOTHING: Its = { does: 'nothing', said: [] }
/** A connection is said to be lost when it was away for so many milliseconds. */
const LOST_IS_SAID = 10_000
const GONE = 'This conversation has ended. Your next words begin a new one.'
const inWords = (back: Refused, hadName: boolean): string =>
  (back.because === 'server' ? 'The assistant does not answer just now. Try again in a moment.' : back.because === 'name' && hadName ? GONE : refusedBy(back))

export const createAsking = ({ conversations, session, now, later, isAway, tell }: {
  readonly conversations: Conversations; readonly session: string
  readonly now: () => number
  /** Does it after so many milliseconds, unless what it gives back is called before. */
  readonly later: (milliseconds: number, does: () => void) => () => void
  /** Whether nobody looks: the page is hidden or the panel closed. Then nothing is read, and the answer goes on being made all the same. */
  readonly isAway: () => boolean
  readonly tell: (its: Its) => void
}) => {
  let its = NOTHING, turn = 0, stops = (): void => undefined, asleep: (() => void) | undefined, awaySince: number | undefined
  const is = (more: Partial<Its>): void => { its = { ...its, ...more }; tell(its) }
  const empties = (wrong?: string): void => is({ does: 'nothing', name: undefined, said: [], since: undefined, unanswered: false, lost: false, wrong })
  /** Something new begins: what waits is dropped, and an answer to something earlier is not heard any more. */
  const begins = (): number => { stops(); asleep = undefined; awaySince = undefined; turn += 1; return turn }
  const next = (at: number, milliseconds: number, does: () => void): void => {
    stops = later(milliseconds, () => { if (at !== turn) return; if (isAway()) asleep = does; else does() })
  }
  /** A lost connection is no word of the assistant: it is asked again quietly, and said only when it lasts. */
  const lost = (at: number, does: () => void): void => {
    awaySince ??= now()
    const away = now() - awaySince
    if (away >= LOST_IS_SAID) is({ lost: true })
    next(at, pauseAfter(away), does)
  }

  const takes = (at: number, { name, is: isNow, said }: Conversation): void => {
    awaySince = undefined
    const all = joined(name === its.name ? its.said : [], said), waits = isNow === 'answering', last = all.at(-1)
    // Found by a page that did not send the words: the time of the words is the server's, whose clock may be ahead.
    const since = its.since ?? Math.min(now(), Date.parse(last?.at ?? '') || now())
    is({ does: waits ? 'waits' : 'nothing', name, said: all, since: waits ? since : undefined, unanswered: isNow === 'unanswered', lost: false, ...(!waits && said.length > 0 ? { wrong: undefined } : {}) })
    if (waits) next(at, pauseAfter(now() - since), () => void reads(at, name))
  }
  const lastRead = (name: string): number => (name === its.name ? its.said.at(-1)?.n ?? 0 : 0)
  const reads = async (at: number, name: string): Promise<void> => {
    const back = await conversations.read(name, lastRead(name))
    if (at !== turn) return
    if (back.done) return takes(at, back.conversation)
    if (back.because === 'server') return lost(at, () => void reads(at, name))
    if (back.because === 'name') return empties(GONE)
    is({ does: 'nothing', since: undefined, lost: false, wrong: inWords(back, true) })
  }
  const finds = async (at: number): Promise<void> => {
    const all = await conversations.all()
    if (at !== turn) return
    if (all === undefined) return lost(at, () => void finds(at))
    const found = newestOf(all, session)
    if (found === undefined) return empties(its.name === undefined ? undefined : GONE)
    return reads(at, found.name)
  }
  /** No answer came to the words, but they may have come there: then they are the last a person said there, after all that is known here. */
  const wasSaid = async (words: string): Promise<Conversation | undefined> => {
    const found = newestOf(await conversations.all() ?? [], session), back = found === undefined ? undefined : await conversations.read(found.name, lastRead(found.name))
    return back?.done === true && back.conversation.said.findLast(({ by }) => by === 'person')?.words === words ? back.conversation : undefined
  }

  return {
    /** The panel opens: the conversation there is, is looked for. One that shows already stays meanwhile. */
    opens: (): void => {
      if (its.does === 'sends' || its.does === 'ends') return
      const at = begins()
      if (its.name === undefined) is({ does: 'looks' })
      void finds(at)
    },
    /** Somebody looks again: what waited for it is done at once. */
    shown: (): void => { const does = asleep; asleep = undefined; does?.() },
    /** Says the words in this session, and whether they were taken. One thing at a time: while anything else is under way it does nothing. */
    says: async (words: string): Promise<boolean> => {
      if (its.does !== 'nothing' || words.trim() === '') return false
      const { name } = its, at = begins()
      is({ does: 'sends', since: now(), unanswered: false, lost: false, wrong: undefined })
      const back = await conversations.say(words, { ...(name === undefined ? {} : { name }), session })
      const taken = back.done ? back.conversation : back.because === 'server' ? await wasSaid(words) : undefined
      if (at !== turn) return false
      if (taken !== undefined) { takes(at, taken); return true }
      if (back.done) return false
      is({ does: 'nothing', since: undefined, wrong: inWords(back, name !== undefined) })
      // Refused for what is so in the conversation, as when another tab asked in it: what is there now is shown.
      if (name !== undefined && back.because !== 'server') void finds(at)
      return false
    },
    /** Ends the conversation for good. */
    ends: async (): Promise<void> => {
      const { name } = its
      if (name === undefined || (its.does !== 'nothing' && its.does !== 'waits')) return
      const at = begins()
      is({ does: 'ends', wrong: undefined, lost: false })
      const back = await conversations.end(name)
      if (at !== turn) return
      if (back.done || back.because === 'name') return empties()
      is({ does: 'nothing', wrong: inWords(back, true) })
      void finds(at)
    },
    /** The page leaves the session: nothing more is read, and nothing told. */
    goes: (): void => { begins() },
  }
}

export type Block = { readonly text: string } | { readonly items: readonly string[] }
/** An answer as it is drawn: its paragraphs, and its lines that begin with "- " as lists. All of it stays text. */
export const blocksOf = (words: string): readonly Block[] => {
  const blocks: ({ text: string } | { items: string[] })[] = []
  let isApart = true
  for (const line of words.replaceAll('\r\n', '\n').split('\n')) {
    if (line.trim() === '') { isApart = true; continue }
    const item = /^\s*- +(\S.*)$/.exec(line)?.[1], last = blocks.at(-1)
    if (item !== undefined) { if (last !== undefined && 'items' in last) last.items.push(item); else blocks.push({ items: [item] }) }
    // A line that is set in goes on with the item above it.
    else if (!isApart && last !== undefined && 'items' in last && /^\s/.test(line)) last.items.push(`${last.items.pop()}\n${line.trim()}`)
    else if (!isApart && last !== undefined && 'text' in last) last.text += `\n${line}`
    else blocks.push({ text: line })
    isApart = false
  }
  return blocks
}
/** The cards an answer put into the session, in words: each is one step, and nothing of it happens before a person's yes. They stand in plain sight. */
export const cardsOf = ({ requested = [] }: Pick<Said, 'requested'>): readonly string[] =>
  requested.flatMap(({ card, done }) => (card === undefined || !done ? [] : [`It put a card to you: ${card}${/[.!?…]$/.test(card) ? '' : '.'} Nothing of it happens without your yes.`]))
/** What stands small under an answer: what the assistant requested in the session and what came of it, but for the cards it put, and what it read. `sum` names it where it is folded. */
export const underOf = ({ requested: all = [], read = [] }: Pick<Said, 'requested' | 'read'>): { readonly lines: readonly string[]; readonly sum: string | undefined } => {
  const requested = all.filter(({ card }) => card === undefined), lines = [...requested.map(({ component, action, done, why }) => `Requested “${action}” of ${component}: ${done ? 'done.' : `refused. ${why ?? ''}`.trim()}`), ...read.map(path => `Read ${path}`)]
  const counted = (n: number, one: string, many: string): readonly string[] => (n === 0 ? [] : [`${n} ${n === 1 ? one : many}`])
  return { lines, sum: lines.length <= 2 ? undefined : `What it did for this: ${[...counted(requested.length, 'request', 'requests'), ...counted(read.length, 'document', 'documents')].join(', ')}` }
}
export const failedInWords = (failed: string): string => `No answer came: ${failed}${/[.!?…]$/.test(failed) ? '' : '.'}`
/** The words to say again, where the last ones came to nothing. */
export const toAskAgain = ({ does, said, unanswered }: Its): string | undefined =>
  (does === 'nothing' && (unanswered === true || said.at(-1)?.failed !== undefined) ? said.findLast(({ by }) => by === 'person')?.words : undefined)
