// What `search` of the monitor tells: which of its reports have the words, the feed and the place that were sent.

import type { CarriedOut, Data, Read, ReadComponent, Refusal, Requested } from '@leitbild/scenario'

const RAD = Math.PI / 180, EARTH = 6_371_000
type Point = { readonly lon: number; readonly lat: number }
const isPoint = (x: unknown): x is Point => typeof x === 'object' && x !== null && 'lon' in x && 'lat' in x
/** Metres between two points, over the ground. */
const metres = (a: Point, b: Point): number => {
  const h = Math.sin((b.lat - a.lat) * RAD / 2) ** 2 + Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin((b.lon - a.lon) * RAD / 2) ** 2
  return 2 * EARTH * Math.asin(Math.min(1, Math.sqrt(h)))
}
const TIMES = ['valid at', 'measured at', 'published at', 'valid from'] as const
const timeOf = ({ variables }: ReadComponent): string => String(TIMES.map(name => variables[name]).find(time => typeof time === 'string') ?? '')

export const searched = ({ with: sent, where }: Requested, read: Read, reports: readonly string[]): CarriedOut | Refusal => {
  const { words = '', feed, within = 50_000, most = 20 } = sent, near = where?.near
  if (sent.near !== undefined && !isPoint(near)) return { done: false, why: 'what was sent as "near" says no place on the earth', instead: 'Send lon and lat, in degrees.' }
  const each = String(words).toLowerCase().split(/\s+/).filter(word => word !== '')
  const found = reports.map(name => [name, read.component(name)!] as const).filter(([, here]) => {
    const { label, says, details, about, at } = here.variables, text = JSON.stringify([label, says, details, about]).toLowerCase()
    return (feed === undefined || here.parameters.feed === feed) && each.every(word => text.includes(word)) && (!isPoint(near) || (isPoint(at) && metres(near, at) <= (within as number)))
  }).sort(([, a], [, b]) => (timeOf(a) < timeOf(b) ? 1 : timeOf(a) > timeOf(b) ? -1 : 0))
  const told = found.slice(0, most as number).map(([name, here]): Data => {
    const { feed: from = null } = here.parameters, { label = null, says = null } = here.variables
    return { name, feed: from, label, says, time: timeOf(here) }
  })
  return {
    done: true, tells: { found: found.length, reports: told },
    told: `${found.length} of ${reports.length} reports are found, and ${told.length} are told. That something is not found does not show that it did not happen.`,
  }
}
