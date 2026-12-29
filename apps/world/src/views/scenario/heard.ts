// What is heard of a component, for whoever is in it or near it: the horn of a train. A definition says it in its visual `sound`:
//
//   "sound": {"label": "Horn", "hertz": [370, 660], "lasts": 1.4, "far": 1000, "shows": {"times": "horn"}}
//
//   times   under `shows`: how often it has sounded. It is heard each time that grows, and not for what sounded before the page saw it, or was undone.
//   hertz   the notes, heard together; `lasts`, in seconds.
//   far     how many metres off it is still heard. Left out: only by whoever is in it.
//
// One that says no `hertz` goes on all the time, as a machine at work: under `shows` it names voices (`beat`, `effort`, `rolls`, `slips`, `gravel`, `knock`, `horn`, `back`) and the
// variable each follows. It is for a view that makes such sounds, as the design site's page; this one leaves it alone.
//
// In it is whoever has a role in the component. Near it is whoever has a role that the scenario puts on the earth: the role itself, by its `at`, or what it is in. A role
// that is nowhere, as a desk that directs, hears nothing. The switch is that of the alarms (AlarmSound.svelte). Pure.
import { isIn, scenarioOf } from '@leitbild/scenario'
import type { Held, Watch } from '@leitbild/view'
import { type LonLat, dataOf, followed, visualOf } from '../visuals.ts'
import { type Definitions, definitionOf, metres, onEarth } from './shown.ts'

export type Sound = { readonly label: string; readonly hertz: readonly number[]; readonly lasts: number; readonly far?: number }
/** One that this agent would hear now, and how often it has sounded. */
export type Audible = { readonly name: string; readonly times: number; readonly sound: Sound }

/** Where the scenario puts a role: at its own place, or in what it is in. Where the ground of the whole scenario lies says nothing of it. */
const placeOfRole = (role: string, all: ReadonlyMap<string, Held>): LonLat | undefined => {
  for (let name: string | undefined = role; name !== undefined && name !== '/'; name = scenarioOf(name)) {
    const held = all.get(name)
    if (held !== undefined && dataOf(held, 'at') !== undefined) return onEarth(held)
  }
  return undefined
}
/** Everything with a sound of its own that one of these roles is in or near. */
export const audible = (roles: readonly Pick<Watch, 'from'>[], all: ReadonlyMap<string, Held>, definitions: Definitions): readonly Audible[] => [...all.values()].flatMap(held => {
  const visual = visualOf(definitionOf(held, definitions), 'sound')
  if (visual === undefined || !Array.isArray(visual.hertz)) return []
  const { times } = followed(visual, held), sound = visual as unknown as Sound, at = onEarth(held)
  const isNear = (role: string): boolean => { const its = at === undefined || sound.far === undefined ? undefined : placeOfRole(role, all); return its !== undefined && metres(its, at!) <= sound.far! }
  return typeof times === 'number' && roles.some(({ from }) => isIn(from, held.name) || isNear(from)) ? [{ name: held.name, times, sound }] : []
})
/** What sounded since: what was audible before and has sounded more often now. */
export const soundedSince = (before: ReadonlyMap<string, number>, now: readonly Audible[]): readonly Sound[] => now.flatMap(({ name, times, sound }) => { const had = before.get(name); return had !== undefined && times > had ? [sound] : [] })
/** What the switch is for, of what this agent can hear. */
export const switchSays = (hasAlarms: boolean, heard: readonly Audible[]): string | undefined => {
  const others = [...new Set(heard.map(({ sound }) => sound.label.toLowerCase()))].join(' and ')
  return hasAlarms ? `Alarm sound${others === '' ? '' : ` and ${others}`}` : others === '' ? undefined : `Sound of the ${others}`
}
