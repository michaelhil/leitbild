// Who signed in again a moment ago. Before somebody adds a way of signing in, takes one off or deletes the account, they show once more who they are, with a
// way that the account has. That holds for some minutes and for this browser alone: it gets a cookie made by chance for it. The cookie by which it is signed
// in would not do, for a stolen copy of that one says the same sign-in.
//
// It is held in the memory of the Host: once the Host has started again, one signs in again once more. Of each sign-in the last time counts, so there are
// never more than people who did it in these minutes.

import { randomBytes } from 'node:crypto'
import type { Proven } from '@leitbild/scenario'
import type { People, WayIn } from './people.ts'
import { cookieFor, cookieOf, isSafe } from './visitor.ts'

/** How long it holds, in milliseconds. */
export const HOLDS_AGAIN = 10 * 60 * 1000
export type SignedInAgain = ReturnType<typeof createSignedInAgain>
export const createSignedInAgain = ({ people, now = Date.now }: { readonly people: Pick<People, 'stands'>; readonly now?: () => number }) => {
  const all = new Map<string, { readonly chance: string; readonly by: WayIn; readonly until: number }>()
  const cookieName = (request: Request): string => `${isSafe(request) ? '__Host-' : ''}signed-in-again`
  return {
    /** The way with which the person in this browser did it, and until when it holds. Undefined: they did not, or it is over, or that way or sign-in is there no longer. */
    holds: (request: Request, { name, signed }: Pick<Proven, 'name' | 'signed'>): { readonly by: WayIn; readonly until: number } | undefined => {
      const its = signed === undefined ? undefined : all.get(signed)
      return its === undefined || its.until <= now() || its.chance !== cookieOf(request, cookieName(request)) || !people.stands(name, signed!, its.by) ? undefined : { by: its.by, until: its.until }
    },
    /** They did it now: the cookie for this browser. */
    begins: (request: Request, signed: string, by: WayIn): string => {
      for (const [which, { until }] of all) if (until <= now()) all.delete(which)
      const chance = randomBytes(32).toString('base64url')
      all.set(signed, { chance, by, until: now() + HOLDS_AGAIN })
      return cookieFor(request, cookieName(request), chance, HOLDS_AGAIN / 1000)
    },
    /** The same browser has a new sign-in in the place of the one that did it. */
    goesOn: (from: string, to: string): void => {
      const its = all.get(from)
      all.delete(from)
      if (its !== undefined) all.set(to, its)
    },
  }
}
