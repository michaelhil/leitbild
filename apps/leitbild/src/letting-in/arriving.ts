// What happens in a browser once somebody has shown who they are, by whatever way: it is theirs from then on, and nothing that was made in it is lost.

import type { Proven } from '@leitbild/scenario'
import { WAITS, cookieWith } from './letting-in.ts'
import type { People, SignedIn } from './people.ts'
import { type WhoComes, cookieOf } from './visitor.ts'

/** `holds`: for how many milliseconds a sign-in stands after each visit. */
export type ArrivingGiven = { readonly people: People; readonly who: WhoComes; readonly signing: CryptoKey; readonly now?: () => number; readonly holds: number }
export type Arriving = ReturnType<typeof createArriving>
export const createArriving = ({ people, who, signing, now = Date.now, holds }: ArrivingGiven) => {
  const personIn = async (request: Request): Promise<Proven | undefined> => {
    const came = await who.again(cookieOf(request))
    return 'done' in came || came.held !== undefined || came.agent.sort !== 'person' ? undefined : came.agent
  }
  /** The visitor this browser is, if it is one: nobody has signed in under that name. */
  const visitorIn = async (request: Request): Promise<Proven | undefined> => { const its = await personIn(request); return its?.signed === undefined ? its : undefined }
  const signedCookie = async (request: Request, { name, signed }: Pick<SignedIn, 'name' | 'signed'>): Promise<string> => (await cookieWith({ name, sort: 'person', signed }, request, now(), signing)).cookie
  return {
    visitorIn, signedCookie, until: (): number => now() + holds,
    /** The person who is signed in in this browser. */
    signedInHere: async (request: Request): Promise<Proven & { readonly signed: string } | undefined> => { const its = await personIn(request); return its?.signed === undefined ? undefined : its as Proven & { readonly signed: string } },
    /** `writes` writes the sign-in down; it is told the visitor whom this browser is now, for another page of it may have signed in or out meanwhile. Whatever it
     *  says that is no sign-in is handed on, and nothing has changed. */
    arrives: async <Not extends string>(request: Request, writes: (visitor: Proven | undefined, until: number) => SignedIn | Not): Promise<Not | { readonly its: SignedIn; readonly cookies: readonly string[] }> => {
      const person = await personIn(request), was = person?.signed, visitor = was === undefined ? person : undefined, its = writes(visitor, now() + holds)
      if (typeof its === 'string') return its
      // The way by which this browser came until now is not used any more.
      if (was !== undefined) people.ends(was)
      return { its, cookies: [await signedCookie(request, its), ...(visitor !== undefined && visitor.name !== its.name ? [(await cookieWith(visitor, request, now(), signing, WAITS)).cookie] : [])] }
    },
  }
}
