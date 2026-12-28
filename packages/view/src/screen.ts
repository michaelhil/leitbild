// What a view says to a page of another site that shows it in a frame, as one of its screens, and what it hears from it. The words are
// that site's, written once, in this repository: apps/synergon/wiki/50-implementation/screen-protocol.md. Whoever reads one here takes
// each word it knows and passes over the rest.
//
// Such a screen draws its own notices: the view says how it is and one sentence, and shows none of its own.
import { type WindowLetIn, siteAround } from './letting-in.ts'

/** `starting`: nothing is drawn yet. `live`: it is drawn. `waiting`: the way to the server is lost, and it is tried again. */
export type ScreenIs = 'starting' | 'live' | 'waiting' | 'ended' | 'refused'
export type Screen = {
  /** How the view is now; with `refused` and `ended`, why, in one sentence. */
  says(is: ScreenIs, why?: string): void
  /** So many pictures a second are to be drawn at most. 0: nobody looks, and nothing is drawn. */
  readonly rate: number
}
type Given = {
  readonly send: (message: { readonly [name: string]: unknown }) => void
  readonly hears: (hear: (data: unknown) => void) => void
  /** The name of the session, which stands in what is reported of the screen. */
  readonly session: string | undefined
  /** Is told each time that the view is to rest, or to go on. */
  readonly rests: (is: boolean) => void
}
const PROTOCOL = 'live-surfaces/1', USUAL = 30, LONGEST = 140
/** One line of a sentence, without the signs that turn or break it. */
const oneLine = (text: string): string => text.replace(/[\p{Cc}\p{Cf}\s]+/gu, ' ').trim().slice(0, LONGEST)
const isRate = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x) && x >= 0

export const createScreen = ({ send, hears, session, rests }: Given): Screen => {
  let is: ScreenIs = 'starting', why = '', rate = USUAL
  const tells = (): void => send({ protocol: PROTOCOL, type: 'status', state: is, ...(session !== undefined && /^[A-Za-z0-9_-]{1,64}$/.test(session) ? { run: session } : {}), ...(why === '' ? {} : { text: why }) })
  const runsAt = (fps: unknown, otherwise?: number): void => {
    const next = isRate(fps) ? fps : otherwise
    if (next === undefined) return
    const was = rate
    rate = next
    if ((was === 0) !== (next === 0)) rests(next === 0)
  }
  hears(data => {
    const said = data as { readonly protocol?: unknown; readonly type?: unknown; readonly fps?: unknown } | null
    if (typeof said !== 'object' || said?.protocol !== PROTOCOL) return
    // Each hello is answered with how the view is, also where it was said before; and it carries the rate, as `rate` does.
    if (said.type === 'hello') tells(), runsAt(said.fps, USUAL)
    else if (said.type === 'rate') runsAt(said.fps)
  })
  // Nobody can work it on such a screen: its role only sees.
  send({ protocol: PROTOCOL, type: 'ready', operable: false })
  return {
    says: (next, sentence = '') => {
      const words = oneLine(sentence)
      if (next === is && (words === why || next === 'refused')) return
      is = next, why = words
      tells()
    },
    get rate() { return rate },
  }
}

/** The screen that a page stands on. Undefined: it is in no frame, or in one of its own site. Which sites may frame it, the server says to
 *  the browser with the page itself, so that a page around it is one of those. */
export const screenIn = (window: WindowLetIn, session: string | undefined, rests: (is: boolean) => void): Screen | undefined => {
  const site = siteAround(window, window), around = window.parent as { postMessage(message: unknown, site: string): void }
  if (site === undefined || site === window.location.origin || !/^https?:/.test(site)) return undefined
  return createScreen({
    session, rests, send: message => around.postMessage(message, site),
    hears: hear => window.addEventListener('message', ({ source, origin, data }) => { if (source === around && origin === site) hear(data) }),
  })
}
