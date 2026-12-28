// What a page does first is asked again while the server is away, as a look that broke is opened again: a server that is renewed is away
// for some seconds, and a page that is opened in those must not stay on its first refusal.
import type { Refused } from '@leitbild/scenario'

/** What is said meanwhile: to whoever opens a session, and on a page that shows none. */
export const AWAY = 'The server is not there just now. Your session is written down and goes on by itself in a moment.'
export const AWAY_WITH_NONE = 'The server is not there just now. This page goes on by itself in a moment.'
/** Real seconds before it is asked again, and then each time the last of them. */
const WAITS = [2, 4, 8, 15] as const

export type Again = {
  /** Waits so many real seconds. */
  readonly wait: (seconds: number) => Promise<void>
  /** Told true each time nobody answered, and false once somebody does. */
  readonly away: (is: boolean) => void
  /** The page has been left: it is not asked again. */
  readonly isOver?: () => boolean
}
/** Asks until the server answers. Any other refusal is an answer. Not for what must be carried out once. */
export const untilAnswered = async <A extends { readonly done: true } | Refused>(ask: () => Promise<A>, { wait, away, isOver = () => false }: Again): Promise<A> => {
  for (let i = 0; ; i += 1) {
    const answer = await ask()
    if (isOver()) return answer
    if (answer.done || answer.because !== 'server') { if (i > 0) away(false); return answer }
    away(true)
    await wait(WAITS[Math.min(i, WAITS.length - 1)]!)
    if (isOver()) return answer
  }
}
