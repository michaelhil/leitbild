// How somebody likes to turn and move a picture with the mouse: four choices, the same for every view of a site. A view says what its buttons do as we have it;
// what differs is kept in this browser, beside one's own keys. Nothing here knows a view: each one multiplies by what `turnsBy` and `wheelBy` say.

export type Mouse = {
  /** What a drag with the left button does, and the right one then does the other; nothing: as each view has it. */
  readonly left?: 'turns' | 'moves'
  /** Dragged up it looks down, and the other way round. */
  readonly flips: boolean
  /** The wheel goes the other way: towards oneself is nearer. */
  readonly wheel: boolean
  /** How fast a drag turns and the wheel goes, beside ours. */
  readonly speed: number
}
export const OUR_MOUSE: Mouse = { flips: false, wheel: false, speed: 1 }
/** The slowest and the fastest: a quarter and four times ours. */
export const SPEEDS = [0.25, 4] as const
const KEPT = 'mouse'
/** What is kept, as far as it is a choice there is; the rest is ours. */
const mouseOf = (is: unknown): Mouse => {
  const { left, flips, wheel, speed } = (typeof is === 'object' && is !== null ? is : {}) as Partial<Record<keyof Mouse, unknown>>
  return { ...(left === 'turns' || left === 'moves' ? { left } : {}), flips: flips === true, wheel: wheel === true, speed: typeof speed === 'number' && speed >= SPEEDS[0] && speed <= SPEEDS[1] ? speed : 1 }
}
export type OwnMouse = { read(): Mouse; change(to: Mouse): void; /** Told after every change, in this window or in another one. */ heard(told: () => void): () => void }
const hears = new Set<() => void>()
export const ownMouse = (page: Pick<Window, 'localStorage' | 'addEventListener' | 'removeEventListener'>): OwnMouse => {
  let here = OUR_MOUSE
  return {
    read: () => { try { here = mouseOf(JSON.parse(page.localStorage.getItem(KEPT) ?? 'null')) } catch { /* It holds as it was last. */ } return here },
    change: to => {
      here = mouseOf(to)
      const { left, flips, wheel, speed } = here, differs = { ...(left === undefined ? {} : { left }), ...(flips ? { flips } : {}), ...(wheel ? { wheel } : {}), ...(speed === 1 ? {} : { speed }) }
      try { if (Object.keys(differs).length === 0) page.localStorage.removeItem(KEPT); else page.localStorage.setItem(KEPT, JSON.stringify(differs)) } catch { /* It holds in this page alone. */ }
      for (const told of [...hears]) told()
    },
    heard: told => {
      const other = (event: StorageEvent): void => { if (event.key === KEPT || event.key === null) told() }
      hears.add(told), page.addEventListener('storage', other)
      return () => { hears.delete(told), page.removeEventListener('storage', other) }
    },
  }
}
/** What a drag is multiplied by before it turns the view: across, and up or down. */
export const turnsBy = ({ speed, flips }: Mouse): readonly [number, number] => [speed, flips ? -speed : speed]
/** What a turn of the wheel is multiplied by. */
export const wheelBy = ({ speed, wheel }: Mouse): number => (wheel ? -speed : speed)
