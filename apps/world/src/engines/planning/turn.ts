// One plan is worked out at a time over the whole server, and nobody is left without a word meanwhile: what whoever has to wait is told, and
// how the panel waits for them.
import type { Answer, Refusal } from '@leitbild/scenario'

const BUSY = 'Another plan is being worked out; '
/** How many real seconds the panel lets pass before it requests again. A place is kept for longer than that (`session-server/limits.ts`). */
export const AGAIN = 3

export const waitsFor = (place: number): Refusal => ({
  done: false, why: `${BUSY}${place === 1 ? 'yours is next' : place === 2 ? 'one other comes before yours' : `${place - 1} others come before yours`}`,
  instead: 'Request it again in a few seconds: its place is kept.',
})
export const isWaiting = (answer: Answer): boolean => !answer.done && answer.why.includes(BUSY)

/** Requests until it is its turn, and gives the last answer. `goesOn`: told whether it waits, it says whether it still wants to. */
export const untilItsTurn = async (request: () => Promise<Answer>, goesOn: (waits: boolean) => boolean, pause = (): Promise<unknown> => new Promise(done => setTimeout(done, AGAIN * 1000))): Promise<Answer> => {
  for (;;) {
    const answer = await request(), waits = isWaiting(answer)
    if (!goesOn(waits) || !waits) return answer
    await pause()
    if (!goesOn(true)) return answer
  }
}
