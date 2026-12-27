// What an AI's role is told, as it is written down: looks held open at every place the role sees, as a page holds them (92).
//
// Whoever runs the AI holds them, and no model is asked for it. Of what a look tells, only the lines are used, and which actions the
// role may request of which component. What an engine writes of itself, as a net writes what was said, only a look at that engine tells
// (65): so an engine found inside a place, with nothing in it, gets a look of its own. No component is known here by its name.

import { type Answer, type Line, type Named, type Refused, type Use, isIn } from '@leitbild/scenario'
import type { Way } from './way.ts'

/** The server lets one agent hold 50 sockets, and the AI may be in more than one session. */
const LOOKS = 20
/** How many numbers of lines are held, so that no line is given twice. */
const NUMBERS = 2000

export type Listening = {
  /** Looks which places the role sees now, and holds a look open at each. A refusal says that the role sees nothing any more, and why. */
  sync(): Promise<Refused | undefined>
  /** Closes every look. What was told stays known: after `sync` it goes on from there, and no line is missed. */
  close(): void
  /** Whether the role may request an action of the component's own. */
  mayRequest(component: string): boolean
}
export type ListeningGiven = {
  readonly way: Way
  readonly session: string
  readonly from: string
  /** The number of the last line before it began to listen. */
  readonly since: number
  readonly heard: (line: Line) => void
  /** A look ended that was not closed here: with the server's refusal, or because the way was lost. */
  readonly lost: (why: Refused | string) => void
}

export const listen = ({ way, session, from, since, heard, lost }: ListeningGiven): Listening => {
  /** The looks that are open, by the component; how far each was told; and the engines that write of others only, as a log does. */
  const looks = new Map<string, () => void>(), toldTo = new Map<string, number>(), logs = new Set<string>()
  const numbers = new Set<number>(), may = new Map<string, boolean>()
  let places: readonly string[] = []

  const ends = (component: string): void => { looks.get(component)?.(); looks.delete(component) }
  const hear = (line: Line, at: string): void => {
    if (line.action === undefined && line.component !== at) { logs.add(at); return ends(at) }
    if (numbers.has(line.n)) return
    numbers.add(line.n)
    if (numbers.size > NUMBERS) numbers.delete(numbers.values().next().value!)
    heard(line)
  }
  /** What an open look says of a component and of what is in it: whole when it comes, and then only what differs (forms 11). */
  const reads = (component: string, use: Use | null, at: string): void => {
    if (use === null) {
      for (const one of [...may.keys(), ...looks.keys()]) if (isIn(one, component)) may.delete(one), ends(one)
      return
    }
    const requested = (use as { readonly 'may be requested'?: readonly string[] | null })['may be requested']
    if (requested !== undefined) may.set(component, (requested ?? []).length > 0)
    if (use.of !== undefined && use.engine !== undefined && component !== at && Object.keys(use.contains ?? {}).length === 0) open(component)
    for (const [name, inner] of Object.entries((use.contains ?? {}) as Named<Use | null>)) reads(`${component === '/' ? '' : component}/${name}`, inner, at)
  }
  const open = (component: string): void => {
    if (looks.has(component) || logs.has(component) || looks.size >= LOOKS) return
    const last = toldTo.get(component) ?? since
    let isFirst = true, isOpen = true
    looks.set(component, () => { isOpen = false })
    const closes = way.open({ do: 'look', session, from, component, open: true, since: last }, (answer: Answer) => {
      if (!isOpen) return
      if (!answer.done) { ends(component); return lost(answer) }
      // A server that ended with no rest goes on from what was last written, and numbers come again (forms 7).
      if (isFirst && (answer.n ?? last) < last) numbers.clear()
      isFirst = false
      toldTo.set(component, answer.n ?? last)
      if (typeof answer.seen === 'object') reads(component, answer.seen as Use, component)
      for (const line of answer.written ?? []) if (isOpen) hear(line, component)
    }, why => { if (isOpen) looks.delete(component), lost(why) })
    if (looks.has(component)) looks.set(component, () => { isOpen = false; closes() }); else closes()
  }

  return {
    sync: async () => {
      const answer = await way.send({ do: 'look', session, from })
      if (!answer.done) return answer
      const seen = (Array.isArray(answer.seen) ? answer.seen as readonly { readonly name: string }[] : []).map(({ name }) => name), before = places
      places = seen.filter((place, i) => seen.indexOf(place) === i && !seen.some(other => other !== place && isIn(place, other)))
      for (const place of before) if (!places.some(other => isIn(place, other))) for (const one of [...looks.keys()]) if (isIn(one, place)) ends(one)
      // A place that is an engine by itself, inside another, is named so that its own lines are told: it gets its look too.
      for (const place of seen) open(place)
      return undefined
    },
    close: () => { for (const component of [...looks.keys()]) ends(component) },
    mayRequest: component => may.get(component) === true,
  }
}
