// In what order the panels stand beside the map: what leads this agent and what it has to do with now first, and many panels of one
// sort folded into one place. Pure.
import type { Held } from '@leitbild/view'
import { isAsking } from './asks.ts'
import { type Definitions, type Panel, calledIn, definitionOf, isPanelOf, namesFrom, partOfIn, takenInAt } from './shown.ts'

/** More panels of one sort than these are folded. */
const FEW = 3
/** So many of those that came last stand at the top. */
const LATEST = 2
/** Panels drawn by the same `code`: `title` says what they are, `each` what the one is called. */
export type Lot = { readonly code: string; readonly title: string; readonly each: readonly { readonly panel: Panel; readonly label: string }[] }
export type Order = {
  /** What asks for an answer, above all else: nothing that changes by itself may stand over it and move it under a hand. */
  readonly asks: readonly Panel[]
  /** What leads this agent: a panel that points at things on the map, as a guide does. */
  readonly leads: readonly Panel[]
  /** Those of the roles this agent has. */
  readonly roles: readonly Panel[]
  /** Those that came last while the page was open, the newest first: a procedure that was opened. The seat of somebody else, as the crew of a unit
   *  that has just arrived, is none: it would stand over what this agent has chosen. */
  readonly latest: readonly Panel[]
  readonly rest: readonly Panel[]
  readonly folded: readonly Lot[]
}

/** A guide says whom it leads: the one of another role is not this agent's. */
const leadsMe = ({ held, visual }: Panel, has: ReadonlySet<string>, all: ReadonlyMap<string, Held>): boolean => {
  if ((visual.shows as { readonly points?: unknown } | undefined)?.points === undefined) return false
  const guide = takenInAt(held, all), leads = guide === undefined ? [] : namesFrom(guide, guide.parameters?.leads)
  return leads.length === 0 || leads.some(role => has.has(role))
}
/** What the panels of one sort are: the last part of the name of their code, or of their definition. */
const titleOf = (code: string): string => { const last = code.replace(/#\d+$/, '').split('/').at(-1)!; return last[0]!.toUpperCase() + last.slice(1) }
const lotOf = (code: string, panels: readonly Panel[], all: ReadonlyMap<string, Held>, definitions: Definitions): Lot => {
  const called = panels.map(({ held }) => calledIn(held, definitionOf(held, definitions)))
  // Every crew is called crew: it is told by what it is in.
  return { code, title: titleOf(code), each: panels.map((panel, i) => ({ panel, label: called.filter(one => one === called[i]).length === 1 ? called[i]! : partOfIn(panel.held, all, definitions) || panel.held.name })) }
}
/** `has`: the roles of this agent; `came`: the components that came while the page was open, the newest first. */
export const orderOf = (stand: readonly Panel[], has: ReadonlySet<string>, came: readonly string[], all: ReadonlyMap<string, Held>, definitions: Definitions): Order => {
  const asks = stand.filter(({ visual }) => isAsking(visual)), own = stand.filter(panel => !asks.includes(panel))
  const leads = own.filter(panel => leadsMe(panel, has, all)), roles = own.filter(panel => !leads.includes(panel) && [...has].some(role => isPanelOf(panel, role)))
  const latest = came.flatMap(name => own.find(panel => panel.held.name === name && panel.held.role === undefined && !leads.includes(panel) && !roles.includes(panel)) ?? []).slice(0, LATEST)
  const lots = new Map<string, Panel[]>(), others = own.filter(panel => ![...leads, ...roles, ...latest].includes(panel))
  for (const panel of others) { const code = String(panel.visual.code ?? panel.definition.name); lots.set(code, [...lots.get(code) ?? [], panel]) }
  return {
    asks, leads, roles, latest, rest: [...lots.values()].filter(lot => lot.length <= FEW).flat(),
    folded: [...lots].filter(([, lot]) => lot.length > FEW).map(([code, lot]) => lotOf(code, lot, all, definitions)),
  }
}
