// What `dig` and `empty` do with a machine of the quarry: the hands of somebody with no skill, who works the levers and switches the
// laws give a driver, step by step, as the machine's own readings say. They add no law: whatever the stone does it does by the laws,
// so a bucket comes out as full as such hands fill it, and stone that falls beside the truck lies on the ground.
import type { Settings } from '@leitbild/workplace'

export type Kind = 'loader' | 'truck'
/** What a machine is doing by itself: since which step of the place, in which part of it since when, and what it marked on the way. */
export type Doing = { readonly what: 'digs' | 'empties'; readonly began: number; readonly part: string; readonly since: number; readonly truck: boolean; readonly had: number; readonly touched: number }
/** The readings of the machine, and its switches, at a step; `t`: seconds in this part. */
type Now = { readonly q: Readonly<Record<string, number>>; readonly set: Settings; readonly t: number; readonly d: Doing }
/** What the hands do at a step: levers (all others at rest), a switch thrown, and the part that comes next; `done` ends it. */
type Does = { readonly levers?: Readonly<Record<string, number>>; readonly set?: Settings; readonly next?: string }
const DONE = 'done'
/** A switch of the laws does one thing and puts itself back: thrown when the part begins, it is through when it is off again. */
const thrown = (id: string, { set, t }: Now, most: number, next: string, also = true): Does =>
  (t === 0 ? { set: { [id]: 'on' } } : (t > 0.3 && set[id] === 'off' && also) || t > most ? { next } : {})

/** Tonnes below which a bucket or a body counts as empty, and above which a bucket is not put flat on the ground. */
export const EMPTY = 0.05, LOADED = 0.3
/** Metres the cutting edge may be short of the truck's body for `empty` to go for the truck; how far in over it the edge tips; and
 *  the tonnes in the bucket at which it has bitten. */
const REACHES = 12, OVER = 0.9, BITES = 0.2

const PARTS: Readonly<Record<Kind, Readonly<Record<Doing['what'], Readonly<Record<string, (now: Now) => Does>>>>>> = {
  loader: {
    digs: {
      // the bucket flat on the ground and into the heap, harder once it bites, until the heap holds it; then the switch that carries:
      // the laws' own driver pushes on while the bucket rolls back in the stone, and lifts it to where it is carried
      begins: now => (now.q.edge! < 0.08 && Math.abs(now.q.angle!) < 2 ? { next: 'in' } : thrown('return-to-dig', now, 20, 'in')),
      in: ({ q, t }) => ((t > 3 && q.load! > BITES && q.speed! < 0.3) || t > 14 ? { next: 'carry' } : { levers: { go: q.load! > BITES ? 1 : 0.4 } }),
      carry: now => thrown('carry', now, 20, DONE, now.q.speed! < 0.3),
    },
    empties: {
      // arms up; where a truck stands before it, in over its side; tip; roll back; back out; and the bucket to where it is carried
      begins: now => thrown('raise-to-height', now, 15, now.d.truck ? 'over' : 'tip'),
      over: ({ q, t, d }) => (q['over-lorry']! >= OVER || q.touches! > d.touched || (t > 2 && q.speed! < 0.1) || t > 25 ? { next: 'tip' } : { levers: { go: 0.5 } }),
      tip: now => thrown('tip', now, 12, 'back', now.q.load! < EMPTY),
      back: ({ q, t, d }) => (q.angle! > 10 || t > 5 ? { next: d.truck ? 'out' : 'low' } : { levers: { tilt: 1 } }),
      out: ({ q, t }) => (q['over-lorry']! < -1.5 || t > 8 ? { next: 'low' } : { levers: { go: -0.4 } }),
      low: now => thrown('carry', now, 15, DONE, now.q.speed! < 0.3),
    },
  },
  truck: {
    digs: {},
    empties: {
      // the body up until the stone is out, and down again
      begins: ({ q, t }) => ((q.load! < EMPTY && t > 1) || t > 45 ? { next: 'down' } : { levers: { body: 1 } }),
      down: ({ q, t }) => (q.tips! < 0.2 || t > 30 ? { next: DONE } : { levers: { body: -1 } }),
    },
  },
}

/** Whether a truck stands near enough before the loader's bucket for `empty` to go for it. */
export const atTruck = (q: Readonly<Record<string, number>>): boolean => q['over-lorry']! > -REACHES && q['over-lorry']! < OVER
export const begins = (what: Doing['what'], step: number, q: Readonly<Record<string, number>>): Doing =>
  ({ what, began: step, part: 'begins', since: step, truck: what === 'empties' && q['over-lorry'] !== undefined && atTruck(q), had: q.load!, touched: q.touches ?? 0 })
/** What the hands do at this step of the place, `per` steps a second; nothing more to do: the action has ended. */
export const hands = (kind: Kind, d: Doing, step: number, per: number, q: Readonly<Record<string, number>>, set: Settings): { readonly doing: Doing | undefined; readonly levers: Readonly<Record<string, number>>; readonly set?: Settings } => {
  let doing = d
  for (;;) {
    const does = PARTS[kind][doing.what][doing.part]!({ q, set, t: (step - doing.since) / per, d: doing })
    if (does.next === DONE) return { doing: undefined, levers: {} }
    if (does.next === undefined) return { doing, levers: does.levers ?? {}, ...(does.set && { set: does.set }) }
    doing = { ...doing, part: does.next, since: step }
  }
}
/** What it came to, in a sentence. */
export const cameTo = (kind: Kind, d: Doing, q: Readonly<Record<string, number>>): string => {
  const t = (tonnes: number): string => `${tonnes.toFixed(1)} t`
  if (d.what === 'digs') return `It dug ${t(q.load! - d.had)}: its bucket holds ${t(q.load!)}.`
  const left = q.load! >= EMPTY ? ` ${t(q.load!)} are still in it${kind === 'truck' ? ': the heap behind it holds them back. Drive forward a little and empty again' : ''}.` : ''
  return `It emptied ${t(d.had - q.load!)}${kind === 'loader' ? (d.truck ? ' over the truck' : ' where it stood') : ' onto the ground behind it'}.${left}`
}
