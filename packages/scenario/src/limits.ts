// The limits of a session (68): whoever runs the server says them, a scenario says less and never more, and what would pass one is
// refused and says the limit.

import { isNamed } from './data.ts'
import { LIMITS, type Limits, type Refused, type SessionForm } from './form.ts'
import type { Inside } from './inside.ts'

export const no = (because: Refused['because'], why: string, instead: string): Refused => ({ done: false, why, instead, because })
export const TELL = 'Request it from a role that may, or tell whoever gave you the task.'
export const AROUND = 'Look at the scenario around it, and take the name from that look.'
export const mayNot = (role: string, does: string, name: string): Refused => no('role', `The role ${role} may not ${does} ${name}.`, TELL)
const above = (why: string, instead = 'Send less, or tell whoever gave you the task.'): Refused => no('limit', why, instead)

/** The limits that hold: the lesser of both. Or why the scenario may not say what it says. `isHeld`: it says so of a session that was let start, and goes on or is set
 *  back. Whoever runs the server may have lowered a limit since: then that one holds, and the session is not refused for it. */
export const limitsOf = (server: Limits, says: SessionForm, isHeld = false): Limits | string => {
  const own = says.limits ?? {}, out: { [name: string]: number } = {}
  if (own['requests in'] !== undefined) return 'its limits say "requests in", which whoever runs the server says alone'
  for (const name of LIMITS) {
    const most = server[name], said = own[name]
    if (!isHeld && most !== undefined && said !== undefined && said > most)
      return `its limits say "${name}" ${said}, and the server holds ${most} at most: a scenario says less and never more`
    const holds = most !== undefined && said !== undefined ? Math.min(most, said) : said ?? most
    if (holds !== undefined) out[name] = holds
  }
  if (!isHeld && (says.speed ?? 1) > (out.speed ?? Infinity))
    return `its speed is ${says.speed ?? 1}, and the time runs at most ${out.speed} times as fast as it is`
  return out
}

const longest = (x: unknown): number => (typeof x === 'string' ? x.length : Array.isArray(x) ? x.reduce<number>((most, item) => Math.max(most, longest(item)), 0)
  : isNamed(x) ? longest(Object.values(x)) : 0)
/** A message above a limit is refused before anything of it is carried out. */
export const tooLarge = (limits: Limits, message: unknown): Refused | undefined => {
  if (limits.request === undefined && limits.text === undefined) return undefined
  const size = sizeOf(message)
  if (size > (limits.request ?? Infinity)) return above(`This request has ${size} signs, and one has at most ${limits.request}.`)
  const text = longest(message)
  return text > (limits.text ?? Infinity) ? above(`A text in it has ${text} signs, and one has at most ${limits.text}.`) : undefined
}
/** Counts a request of an agent, or refuses it where it sent too many in the stated real seconds. */
export const tooMany = (on: Inside, agent: string): Refused | undefined => {
  const most = on.limits.requests, within = on.limits['requests in'] ?? 1, now = on.given['real time']?.now() ?? on.real
  if (most === undefined) return undefined
  const sent = (on.sent.get(agent) ?? []).filter(at => now - at < within)
  if (sent.length >= most) return above(`An agent sends at most ${most} requests in ${within} seconds.`, 'Wait a little, and send it again.')
  on.sent.set(agent, [...sent, now])
  return undefined
}
/** How many times the limits of lines hold for these: what is held back for whoever keeps what is there, leaves, or takes a role again. */
export const HELD_BACK = { keep: 1.5, leave: 1.5, take: 1.25 } as const
/** Only the session's own lines are held against a request: those of its logs are cut (68). Whoever keeps what is there, or leaves, still does so there, until
 *  the lines are half as much again, and takes a role again until half of that: one large change can go far above it. Else all that is left would be to end the session, and what was done in it would be lost. */
export const tooManyLines = (on: Inside, action?: string): Refused | undefined => {
  const most = on.given['lines have'] ?? Infinity, up = action === 'keep' || action === 'leave' || action === 'take' ? HELD_BACK[action] : 1, isMany = on.lines.length >= up * (on.limits.lines ?? Infinity)
  return !isMany && on.linesHave < up * most ? undefined
    : above(isMany ? `The session holds at most ${on.limits.lines} lines, and has them.` : `The lines of a session have at most ${most} bytes together, and these have them.`,
      'Keep "/" with fewer of its lines and start a session from that, or end this session.')
}
/** The bytes that data has where it is written. */
export const bytesOf = (x: unknown): number => new TextEncoder().encode(JSON.stringify(x) ?? '').length
export const tooFast = (limits: Limits, speed: number): Refused | undefined =>
  (speed <= (limits.speed ?? Infinity) ? undefined : above(`The time runs at most ${limits.speed} times as fast as it is.`,
    `Send a speed from 0 to ${limits.speed}.`))
export const sizeOf = (x: unknown): number => JSON.stringify(x)?.length ?? 0
