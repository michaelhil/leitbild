// So many messages are passed on at once, and the next wait for their turn in a line, in the order they came. A page asks for dozens at once
// and each takes some milliseconds, so the line is long and moves fast. It has an end only so that the memory of the Host does.

export type LineLimits = {
  /** How many are passed on at once. */
  readonly messages: number
  /** How many wait, and how many bytes they are together. */
  readonly inLine: number; readonly bytesInLine: number
}
/** Called when it is done, once or more often. */
export type Turn = () => void

export const createLine = ({ messages, inLine, bytesInLine }: LineLimits) => {
  type Waits = { readonly long: number; readonly goes: (turn: Turn) => void }
  const line = new Set<Waits>()
  let through = 0, bytes = 0
  const leaves = (one: Waits): void => { if (line.delete(one)) bytes -= one.long }
  const goes = (): Turn => {
    let isOver = false
    through += 1
    return () => {
      if (isOver) return
      isOver = true, through -= 1
      const [next] = line
      if (next !== undefined) leaves(next), next.goes(goes())
    }
  }
  /** A turn, at once or later; undefined where the line is full. Whoever gives up before its turn, by `until`, has none: the promise fails. */
  return (long: number, until: AbortSignal): Promise<Turn> | undefined => {
    if (through < messages) return Promise.resolve(goes())
    // One message that is longer than the whole line may be waits where nobody else does.
    if (line.size >= inLine || (line.size > 0 && bytes + long > bytesInLine)) return undefined
    return new Promise((turn, gone) => {
      const givesUp = (): void => { leaves(one), gone(until.reason) }
      const one: Waits = { long, goes: has => { until.removeEventListener('abort', givesUp); turn(has) } }
      if (until.aborted) return gone(until.reason)
      line.add(one), bytes += long
      until.addEventListener('abort', givesUp, { once: true })
    })
  }
}
