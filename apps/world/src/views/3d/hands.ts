// Hands on a vehicle: which keys are down, as `wheel`, `go` and `brake`, and the one request that stays open while a hand is on them (105). What
// they do to the vehicle the engine works out: nothing here moves anything.
import type { Answer, Definition, Named, Spec, Visual } from '@leitbild/scenario'
import type { Held, HeldRequest } from '@leitbild/view'
import { calledBy, calledNow, visualOf } from '../visuals.ts'

/** `brake`: 1 while the stop key is held; not set: it is let go. */
export type Order = { readonly wheel: number; readonly go: number; readonly brake?: number }
export const REST: Order = { wheel: 0, go: 0 }
/** By the place of a key on the keyboard, so that they lie under the same fingers whatever is written on them. */
export const KEYS: { readonly [key: string]: Partial<Order> } = {
  KeyW: { go: 1 }, ArrowUp: { go: 1 }, KeyS: { go: -1 }, ArrowDown: { go: -1 }, KeyA: { wheel: 1 }, ArrowLeft: { wheel: 1 }, KeyD: { wheel: -1 }, ArrowRight: { wheel: -1 }, Space: { brake: 1 },
}
const share = (x: number): number => Math.max(-1, Math.min(1, x))
export const orderOf = (down: Iterable<string>): Order => {
  const all = [...down].flatMap(key => KEYS[key] ?? [])
  return { wheel: share(all.reduce((sum, { wheel = 0 }) => sum + wheel, 0)), go: share(all.reduce((sum, { go = 0 }) => sum + go, 0)), ...(all.some(({ brake }) => brake !== undefined) ? { brake: 1 } : {}) }
}

const HANDS = ['wheel', 'go', 'brake'] as const
const isHand = (name: string): name is keyof Order => HANDS.some(hand => hand === name)
/** The names a visual gives its hands; undefined where it says no `hands`. */
const handsIn = (visual: Visual | undefined): Named<unknown> | undefined => (typeof visual?.hands === 'object' && visual.hands !== null ? visual.hands as Named<unknown> : undefined)
/** Which of them a visual with an `action` lets the hands do: none where its `hands` name none, and a brake only where they name one. */
export const pedalsOf = (visual: Visual | undefined): readonly (keyof Order)[] => {
  const hands = handsIn(visual)
  return typeof visual?.action !== 'string' ? [] : HANDS.filter(hand => (hands === undefined ? hand !== 'brake' : typeof hands[hand] === 'string'))
}
/** What the hands send with the action of a visual, as its `hands` says: under the names of that action, and over their limits. `specs`: what
 *  the action takes, as the definition says it. A visual that says no `hands` is sent `wheel` and `go` under their names here.
 *  While a brake that is named is held, `go` is 0; where none is named, the stop key changes nothing. */
export const sentBy = ({ wheel, go, brake = 0 }: Order, visual: Visual | undefined, specs: Named<Spec> = {}): Named<number> => {
  const hands = handsIn(visual)
  if (hands === undefined) return { wheel, go }
  const order = { wheel, go: brake > 0 && typeof hands.brake === 'string' ? 0 : go, brake }
  return Object.fromEntries(Object.entries(hands).flatMap(([hand, name]) => {
    if (!isHand(hand) || typeof name !== 'string') return []
    const [least, most] = specs[name]?.limits ?? [-1, 1], x = order[hand]
    return [[name, x === 0 ? 0 : x > 0 ? x * most : -x * least]]
  }))
}

/** `says` makes of the hands what is sent, under the names of the action: at the opening and at every change alike. `opens` holds the request
 *  open with that. It is sent at once with each change, and only then; with every hand off it is sent at rest, and ends.
 *  Where it was refused or the way to the server was lost, `refused` is told, and the next change of the hands opens another. */
export const createHands = (says: (order: Order) => Named<number>, opens: (sent: Named<number>, told: (answer: Answer) => void) => HeldRequest, refused: (answer: Answer) => void) => {
  let held: HeldRequest | undefined, last = REST
  const take = (order: Order): void => {
    if (order.wheel === last.wheel && order.go === last.go && order.brake === last.brake) return
    const rests = order.wheel === 0 && order.go === 0 && order.brake === undefined
    last = order
    if (held !== undefined) held.change(says(order))
    else if (!rests) {
      let over = false
      const one = opens(says(order), answer => { if (answer.done || over) return; over = true; if (held === one) held = undefined; one?.close(); refused(answer) })
      held = over ? undefined : one
    }
    if (rests) held?.close(), held = undefined
  }
  return { take, off: () => take(REST) }
}
export type Hands = ReturnType<typeof createHands>

/** A hand that stays where it is put: the name that is sent for it, the steps it goes through from least to most, and what they mean. */
export type Handle = { readonly name: string; readonly steps: readonly number[]; readonly means: string }
export const handleOf = (visual: Visual | undefined, specs: Named<Spec> = {}): Handle | undefined => {
  const name = handsIn(visual)?.handle, spec = typeof name === 'string' ? specs[name] : undefined
  const steps = (spec?.['one of'] ?? []).filter(step => typeof step === 'number').sort((a, b) => a - b)
  return spec === undefined || steps.length < 2 ? undefined : { name: name as string, steps, means: spec.means }
}
/** Puts it one step on, each a request of its own and one after the other. Where it stands its component tells: only while a request is under
 *  way is the next step counted from the last that was asked for. After a refusal what was asked for behind it is not sent any more. */
export const createHandle = ({ name, steps }: Handle, asks: (sent: Named<number>) => Promise<Answer>, refused: (answer: Answer) => void) => {
  let waits: { readonly step: number }[] = [], last = Promise.resolve()
  /** `by`: 1 or -1. `isHeld`: the key is held on; then it stops at 0 and one step before either end. False: it goes no farther. */
  return (by: number, told: number | undefined, isHeld = false): boolean => {
    if (isHeld && waits.length > 0) return true
    const from = waits.at(-1)?.step ?? told, step = from === undefined ? undefined : by > 0 ? steps.find(one => one > from) : steps.findLast(one => one < from)
    if (step === undefined || (isHeld && (from === 0 || step === steps[0] || step === steps.at(-1)))) return false
    const one = { step }
    waits = [...waits, one]
    last = last.then(async () => {
      if (!waits.includes(one)) return
      const answer = await asks({ [name]: step })
      waits = answer.done ? waits.filter(each => each !== one) : []
      if (!answer.done) refused(answer)
    })
    return true
  }
}

/** `called`: what its button says. */
export type Offer = { readonly component: string; readonly action: string; readonly called: string; readonly means: string }
/** Each action that takes nothing, of the component the hands are on and of those in it, that may be requested from the role the hands have. */
export const offersOf = (near: string, components: ReadonlyMap<string, Held>, definitions: ReadonlyMap<string, Definition>): readonly Offer[] =>
  [near, ...components.get(near)?.contains ?? []].flatMap(component => {
    const held = components.get(component), definition = definitions.get(held?.of ?? ''), actions = definition?.actions ?? {}
    return held === undefined ? [] : (held['may be requested'] ?? []).flatMap(action => {
      const spec = actions[action]
      return spec === undefined || Object.keys(spec.with ?? {}).length > 0 ? [] : [{ component, action, called: calledNow(visualOf(definition, 'text'), held, action, calledBy(action, spec)) ?? calledBy(action, spec), means: spec.means }]
    })
  })
