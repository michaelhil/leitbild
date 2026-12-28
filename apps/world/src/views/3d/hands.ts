// Hands on a vehicle: which keys are down, as `wheel` and `go`, and the one request that stays open while a hand is on them (105). What
// they do to the vehicle the engine works out: nothing here moves anything.
import type { Answer, Named, Spec, Visual } from '@leitbild/scenario'
import type { HeldRequest } from '@leitbild/view'

export type Order = { readonly wheel: number; readonly go: number }
export const REST: Order = { wheel: 0, go: 0 }
/** By the place of a key on the keyboard, so that they lie under the same fingers whatever is written on them. */
export const KEYS: { readonly [key: string]: Partial<Order> } = {
  KeyW: { go: 1 }, ArrowUp: { go: 1 }, KeyS: { go: -1 }, ArrowDown: { go: -1 }, KeyA: { wheel: 1 }, ArrowLeft: { wheel: 1 }, KeyD: { wheel: -1 }, ArrowRight: { wheel: -1 },
}
const share = (x: number): number => Math.max(-1, Math.min(1, x))
export const orderOf = (down: Iterable<string>): Order => {
  const all = [...down].flatMap(key => KEYS[key] ?? [])
  return { wheel: share(all.reduce((sum, { wheel = 0 }) => sum + wheel, 0)), go: share(all.reduce((sum, { go = 0 }) => sum + go, 0)) }
}

const isHand = (name: string): name is keyof Order => name in REST
/** What the hands send with the action of a visual, as its `hands` says: under the names of that action, and over their limits. `specs`: what
 *  the action takes, as the definition says it. A visual that says no `hands` is sent both under their names here. */
export const sentBy = ({ wheel, go }: Order, visual: Visual | undefined, specs: Named<Spec> = {}): Named<number> => {
  const hands = visual?.hands as Named<unknown> | undefined, order: Order = { wheel, go }
  if (typeof hands !== 'object' || hands === null) return order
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
    if (order.wheel === last.wheel && order.go === last.go) return
    const rests = order.wheel === 0 && order.go === 0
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
