// The units at a fire, as Fire hears of them: another plugin owns and moves them, and Fire reads only the objects it commits. This file
// is the one place that names that plugin and the fields of its objects Fire relies on; what a unit brings to a fire is Fire's own table.
import { z } from 'zod'
import type { OperationalObject } from '../../../core/model/index.ts'

/** The plugin whose units and calls these are. */
export const DISPATCH_PLUGIN = 'fieldwork'
/** The status of a unit that stands at the call it works on. */
const AT_ITS_CALL = 'on-task'

/** What a kind of unit brings to a fire. */
export interface UnitKind {
  readonly hoses: number
  /** l/min through one hose. */
  readonly lPerMinPerHose: number
  /** l in its tank, which joins the water at the fire once it is set up. */
  readonly tankL: number
  readonly crew: number
  /** s from its arrival until its water is at the fire. */
  readonly setUpS: number
}

/**
 * Fire's table of unit kinds. A unit is of a kind by the name of its unit type in the scene: the name is the kind's (water-tanker), or
 * ends in a hyphen and the kind's (north-fire-engine), or is the kind's with the number a thing of its own kind gets (fire-engine:2).
 * A scene cannot name a unit type exactly as a component of the library is named, so "fire-engine" alone never occurs.
 */
export const UNIT_KINDS: Readonly<Record<string, UnitKind>> = {
  'fire-engine': { hoses: 2, lPerMinPerHose: 230, tankL: 3_000, crew: 4, setUpS: 90 },
  'water-tanker': { hoses: 0, lPerMinPerHose: 0, tankL: 10_000, crew: 2, setUpS: 120 },
}

/** The kind of a unit type of this name; none: it brings no water. */
export const unitKindOf = (unitType: string): UnitKind | undefined => {
  const name = unitType.replace(/:\d+$/, '')
  const kind = Object.keys(UNIT_KINDS).find(key => name === key || name.endsWith(`-${key}`))
  return kind === undefined ? undefined : UNIT_KINDS[kind]
}

/** What Fire reads of a unit's own data. */
const unitDataSchema = z.object({ type: z.literal('unit'), unitType: z.string().min(1), phaseSinceMs: z.number().finite() })

/** A unit as Fire knows it. */
export interface HeardUnit {
  readonly id: string
  readonly label: string
  readonly unitType: string
  /** The call it stands at; none: it stands at no call (on its way, back at its base, gone). */
  readonly call?: string
  /** ms of scene time since which it stands as it does now. */
  readonly sinceMs: number
}

/**
 * The unit in an object another plugin committed; undefined: the object is no unit. Thrown in words when it is a unit that does not say
 * what Fire relies on.
 */
export const unitOf = (object: OperationalObject): HeardUnit | undefined => {
  if (object.pluginId !== DISPATCH_PLUGIN || (object.pluginData as { readonly type?: unknown } | undefined)?.type !== 'unit') return undefined
  const data = unitDataSchema.safeParse(object.pluginData)
  if (!data.success) throw new Error(`the unit ${object.id} does not say its type and since when it stands as it does`)
  const call = object.operational.status === AT_ITS_CALL ? object.tasking?.currentTaskId : undefined
  return { id: object.id, label: object.label, unitType: data.data.unitType, sinceMs: data.data.phaseSinceMs, ...(call === undefined ? {} : { call }) }
}

/** Whether an object is a call a fire can belong to. */
export const isCall = (object: OperationalObject | undefined): boolean => object !== undefined && object.pluginId === DISPATCH_PLUGIN && object.kind === 'incident'
