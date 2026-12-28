// A start of a session takes some seconds. While one is under way the page says so, and nothing in it starts a second one.
import type { Answer } from '@leitbild/scenario'

export const STARTING = 'Starting. This can take some seconds.'

export type Starts = {
  /** Sends a start; undefined, and nothing is sent, while one is under way. */
  start(send: () => Promise<Answer>): Promise<Answer | undefined>
  /** The page is shown again as it was left, by a way back: the start of that time is over. */
  shownAgain(event: { readonly persisted: boolean }): void
}

/** `tells`: whether a start is under way. It still is when a session has come, for the page is on its way there; after a refusal it is not. */
export const oneStartAtOnce = (tells: (underWay: boolean) => void): Starts => {
  let underWay = false
  const is = (now: boolean): void => { underWay = now, tells(now) }
  return {
    async start(send) {
      if (underWay) return undefined
      is(true)
      const answer = await send()
      if (!answer.done || answer.session === undefined) is(false)
      return answer
    },
    shownAgain: ({ persisted }) => { if (persisted) is(false) },
  }
}
