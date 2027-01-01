// How a page is let in (83), in the one place that every page uses. A page at the server's own address holds nothing: its browser has the
// proof in a cookie, and sends it by itself. In a frame of another site, and at an address of another site, a browser sends no cookie.
// There the page holds a proof and sends it itself, and has it renewed before it ends:
//   by itself: it asks for the proof in the answer, keeps it in its own storage, and comes again with it under the same name;
//   in a frame of a page of the server: it asks that page, which gives it a proof of the same person. That one is held in the page alone.
import type { Answer, Refused } from '@leitbild/scenario'
import type { Transport } from './client.ts'

/** A proof as it is given, and until when it holds: milliseconds since 1970. */
export type GivenProof = { readonly proof: string; readonly name: string; readonly until: number }
/** What letting in needs of the page. */
export type PageLetIn = {
  /** Whether the page stands in a frame of another site, however far out. */
  readonly isFramedElsewhere: boolean
  /** Its own address, and the site of the page right around it, where it is in a frame and the browser says it. */
  readonly address: string
  readonly around: string | undefined
  /** Asks the page around it for a proof, if that page is of this site. Undefined: it gives none. */
  readonly askAround: (site: string) => Promise<GivenProof | undefined>
  /** The proof this page was given when it was here before. */
  readonly kept: () => string | undefined
  readonly keep: (proof: string) => void
  /** One page after the other, of those that share this storage: many frames that open together get one name, and not one each. */
  readonly inTurn: <T>(does: () => Promise<T>) => Promise<T>
  /** Does it after so many real seconds. */
  readonly later: (seconds: number, does: () => void) => void
  /** Loads the page again: it has another name now, and what it shows was another agent's. */
  readonly beginAnew: () => void
}
type Frame = { readonly parent: unknown; readonly location: { readonly origin: string } }
type Storage = { getItem(key: string): string | null; setItem(key: string, text: string): void }
type Heard = { readonly source: unknown; readonly origin: string; readonly data: unknown }
/** What of a browser's window is read. */
export type WindowLetIn = {
  readonly parent: unknown
  readonly location: { readonly origin: string; readonly href: string; readonly ancestorOrigins?: ArrayLike<string>; reload(): void }
  readonly document: { readonly referrer: string }
  readonly localStorage: Storage
  readonly navigator: { readonly locks?: { request<T>(name: string, does: () => Promise<T>): Promise<T> } }
  addEventListener(name: 'message', hears: (event: Heard) => void): void
  removeEventListener(name: 'message', hears: (event: Heard) => void): void
  setTimeout(does: () => void, ms: number): unknown
}
type Around = { postMessage(message: unknown, site: string): void }
const KEY = 'letting-in.proof'
/** So many seconds the page around has to give a proof; and so long after one that was not renewed it is tried again. */
const GIVES = 5, AGAIN = 300
/** The first and the last moment to renew a proof, in seconds from now: a clock that is wrong must not make it never, or all the time. */
const SOONEST = 60, LATEST = 18 * 3600

const isFramedElsewhere = (window: Frame): boolean => {
  // The origin of a page of another site cannot be read: to ask for it fails.
  try {
    for (let at = window; at.parent !== at; at = at.parent as Frame) if ((at.parent as Frame).location.origin !== window.location.origin) return true
    return false
  } catch { return true }
}
/** The site of the page right around this one. Undefined: there is none, or the browser does not say. */
export const siteAround = ({ parent, location, document }: Pick<WindowLetIn, 'parent' | 'location' | 'document'>, self: unknown): string | undefined => {
  if (parent === self) return undefined
  const said = location.ancestorOrigins?.[0]
  if (said !== undefined) return said
  try { return new URL(document.referrer).origin } catch { return undefined }
}
const givenIn = (x: unknown): GivenProof | undefined => {
  const said = x as Partial<GivenProof> | null | undefined
  return typeof said === 'object' && typeof said?.proof === 'string' && typeof said.name === 'string' && typeof said.until === 'number' ? { proof: said.proof, name: said.name, until: said.until } : undefined
}
/** What a page asks the page around it for, and nothing else of it is read. */
export const ASKS = { asks: 'proof' } as const

export const pageIn = (window: WindowLetIn): PageLetIn => ({
  isFramedElsewhere: isFramedElsewhere(window), address: window.location.href, around: siteAround(window, window),
  askAround: site => new Promise(given => {
    const ends = (its?: GivenProof): void => { window.removeEventListener('message', hears); given(its) }
    const hears = ({ source, origin, data }: Heard): void => { const its = source === window.parent && origin === site ? givenIn(data) : undefined; if (its !== undefined) ends(its) }
    window.addEventListener('message', hears)
    window.setTimeout(() => ends(), GIVES * 1000);
    (window.parent as Around).postMessage(ASKS, site)
  }),
  // A browser may keep nothing for a page in a frame: to ask for the storage fails then, and the name holds for as long as the page is open.
  kept: () => { try { return window.localStorage.getItem(KEY) ?? undefined } catch { return undefined } },
  keep: proof => { try { window.localStorage.setItem(KEY, proof) } catch { /* It is held in the page alone. */ } },
  // Not there on an address that is not safe.
  inTurn: does => window.navigator.locks?.request(KEY, does) ?? does(),
  later: (seconds, does) => { window.setTimeout(does, seconds * 1000) },
  beginAnew: () => window.location.reload(),
})

type Ask = (address: string, how?: RequestInit) => Promise<Response>
/** A proof that the page holds. */
export type HeldProof = {
  /** The one that holds now: for `overTheNet`. */
  readonly proof: () => string
  /** Has it renewed, now. False: nobody gave another. */
  readonly renew: () => Promise<boolean>
}
/** `held`: left out where the cookie does it. */
/** `signed out`: until now somebody was signed in in this browser, and is no more. */
export type LetIn = { readonly done: true; readonly name: string; readonly held?: HeldProof; readonly 'signed out'?: true }
const NOBODY: Refused = { done: false, because: 'server', why: 'Nobody here lets you in now.', instead: 'Load the page again later.' }

/** Holds what was given, and has `give` renew it in time. */
const holding = (first: GivenProof, give: (old: string) => Promise<GivenProof | undefined>, { later, beginAnew }: PageLetIn): HeldProof => {
  let has = first, asked: Promise<boolean> | undefined
  const renew = (): Promise<boolean> => asked ??= give(has.proof).catch(() => undefined).then(next => {
    asked = undefined
    if (next === undefined) return false
    const isOther = next.name !== has.name
    has = next
    if (isOther) beginAnew()
    return true
  })
  const plans = (): void => later(Math.min(LATEST, Math.max(SOONEST, 0.75 * (has.until - Date.now()) / 1000)), tries)
  const tries = (): void => void renew().then(done => (done ? plans() : later(AGAIN, tries)))
  plans()
  return { proof: () => has.proof, renew }
}

export const letIn = async (address: string, page: PageLetIn, ask: Ask = fetch): Promise<LetIn | Refused> => {
  const site = new URL(address, page.address).origin, isElsewhere = page.isFramedElsewhere || new URL(page.address).origin !== site
  const come = async (how: RequestInit): Promise<{ readonly status: number; readonly said: LetIn | Refused; readonly given?: GivenProof | undefined }> => {
    const back = await ask(address, { method: 'POST', ...how }).catch(() => undefined), said = await back?.json().catch(() => undefined) as { readonly done?: unknown; readonly name?: unknown; readonly why?: unknown } | undefined
    if (said?.done === true && typeof said.name === 'string') return { status: back!.status, said: { done: true, name: said.name, ...((said as { readonly 'signed out'?: unknown })['signed out'] === true ? { 'signed out': true } : {}) }, given: givenIn(said) }
    return { status: back?.status ?? 0, said: said?.done === false && typeof said.why === 'string' ? said as Refused : NOBODY }
  }
  if (!isElsewhere) {
    const { status, said } = await come({})
    // Refused for where the page stands, and not because nobody is there.
    if (said.done || status !== 403) return said
  }
  if (page.around === site && isElsewhere) {
    const give = (): Promise<GivenProof | undefined> => page.askAround(site), first = await give()
    if (first !== undefined) return { done: true, name: first.name, held: holding(first, give, page) }
  }
  let why: Refused = NOBODY
  /** `old`: held where the browser keeps nothing. What another page renewed meanwhile is newer than that. */
  const give = (old?: string): Promise<GivenProof | undefined> => page.inTurn(async () => {
    const kept = page.kept() ?? old, { said, given } = await come({
      headers: { 'content-type': 'application/json', ...(kept === undefined ? {} : { authorization: `Bearer ${kept}` }) }, body: JSON.stringify({ proof: 'in the answer' }),
    })
    if (given !== undefined) page.keep(given.proof)
    else if (!said.done) why = said
    return given
  })
  const first = await give()
  return first === undefined ? why : { done: true, name: first.name, held: holding(first, give, page) }
}

const isNotProven = (answer: Answer): boolean => !answer.done && answer.because === 'agent'
/** The way to the server for a page that holds its proof: where that is refused, it is renewed and the message sent once more. */
export const renewing = (transport: Transport, held: HeldProof | undefined): Transport => held === undefined ? transport : {
  send: async message => {
    const answer = await transport.send(message)
    return isNotProven(answer) && await held.renew() ? transport.send(message) : answer
  },
  open: (message, told, broken) => {
    let last = message, isTold = false, isOver = false
    const begins = (again: boolean): ReturnType<Transport['open']> => transport.open(last, answer => {
      if (isOver) return
      if (again || isTold || !isNotProven(answer)) { isTold = true; return told(answer) }
      isTold = true
      one.close()
      void held.renew().then(done => { if (isOver) return; if (done) one = begins(true); else told(answer) })
    }, broken)
    let one = begins(false)
    return { send: other => { last = other; one.send(other) }, close: () => { isOver = true; one.close() } }
  },
}
/** Asks at an address of the server beside the messages, as this agent: with the proof the page holds, or as it is where the cookie does it. */
export const askingWith = (held: HeldProof | undefined, ask: Ask = fetch): Ask => async (address, how = {}) => {
  if (held === undefined) return ask(address, how)
  const asks = (): Promise<Response> => { const headers = new Headers(how.headers); headers.set('authorization', `Bearer ${held.proof()}`); return ask(address, { ...how, headers }) }
  const back = await asks()
  return back.status === 401 && await held.renew() ? asks() : back
}
