import type { UnitType } from './config-schema.ts'

/**
 * What gives a dispatch unit each capability: the words of its type (the dispatch library's, library/dispatch-unit)
 * that state it. A unit has a capability when its type states all of that capability's words; a mobile unit's speed
 * is the word its mobility mode moves by. This table is the one place that says so: the plugin's whole()
 * (form-answers.ts) and the configuration's parser (config-validation.ts) refuse what `capabilityFaults` finds, and
 * every reader asks `capabilityOf` or `hasCapability`, never whether a word is set.
 */
export const CAPABILITIES = {
  mobility: ['mobility-mode', 'mobilize-time'],
  service: ['provides', 'on-scene-time'],
  carry: ['carry-capacity', 'carry-classes'],
  receiving: ['accepts', 'slots', 'handover-time', 'accepting'],
  sensor: ['detect-range', 'identify-range'],
  signature: ['signature-factor', 'halted-factor', 'conceal-after', 'fired-factor'],
  effector: ['weapon-range', 'fire-rate', 'targets'],
  durability: ['step-fire-time'],
} as const satisfies Readonly<Record<string, ReadonlyArray<keyof UnitType>>>

/** The word each mobility mode moves by: a road unit a share of the road's own speed, a direct one its own speed. */
export const SPEED = { road: 'speed-factor', direct: 'speed' } as const satisfies Readonly<Record<NonNullable<UnitType['mobility-mode']>, keyof UnitType>>

export type Capability = keyof typeof CAPABILITIES
export const capabilities = Object.keys(CAPABILITIES) as ReadonlyArray<Capability>

/**
 * The standing orders a unit type may carry, each with the capabilities it acts through; without them the order could
 * never fire. An effector fires only under the rules of engagement its type states, so it needs that order.
 */
export const ORDERS = {
  'deliver-rule': ['carry'],
  'return-after-idle': ['mobility'],
  'rules-of-engagement': ['effector'],
  'withdraw-when-damaged': ['mobility', 'durability'],
  'on-step-lost': ['durability'],
} as const satisfies Readonly<Record<string, ReadonlyArray<Capability>>>

type Words<C extends Capability> = { readonly [W in (typeof CAPABILITIES)[C][number]]-?: NonNullable<UnitType[W]> }
/** A mobile unit's words: its mode with the speed it moves by. */
export type Mobility =
  | (Words<'mobility'> & { readonly 'mobility-mode': 'road'; readonly 'speed-factor': number })
  | (Words<'mobility'> & { readonly 'mobility-mode': 'direct'; readonly speed: number })
export type CapabilityWords<C extends Capability> = C extends 'mobility' ? Mobility : Words<C>

/** A unit type's words as they are judged: the configuration's, or a thing's settings in force. */
type Stated = { readonly [W in keyof UnitType]?: unknown }

const wordsOf = (type: Stated, capability: Capability): ReadonlyArray<keyof UnitType> => {
  const mode = type['mobility-mode']
  return capability === 'mobility' && (mode === 'road' || mode === 'direct') ? [...CAPABILITIES.mobility, SPEED[mode]] : CAPABILITIES[capability]
}
const stated = (type: Stated, capability: Capability): boolean => wordsOf(type, capability).every(word => type[word] !== undefined)

/** The capability's words when the type has it, else undefined: the one way to ask for a unit's capability. */
export const capabilityOf = <C extends Capability>(type: UnitType, capability: C): CapabilityWords<C> | undefined =>
  stated(type, capability) ? type as unknown as CapabilityWords<C> : undefined

/** Whether the type has the capability. */
export const hasCapability = (type: UnitType, capability: Capability): boolean => stated(type, capability)

/** What is wrong with a type's capabilities: its code, the word it is about (none: the type as a whole) and a sentence about "it". */
export interface CapabilityFault {
  readonly code: 'incomplete_capability' | 'refused_combination' | 'identify_exceeds_detect' | 'stationary_type_not_site' | 'order_requires_capability' | 'capability_requires_order'
  readonly word?: keyof UnitType
  readonly text: string
}

/**
 * What is wrong with a unit type's capabilities; nothing when nothing is. A capability's words are stated all or
 * none, and only once each is whole are they judged together: a receiving site neither moves nor takes damage; a unit seen by every side neither moves, senses
 * nor fires; a sensor identifies no further than it detects; a type that does not move is a site (it receives load),
 * a combat object (it senses, fires, is seen or takes fire) or a public place with no capability; each standing order
 * has the capabilities it acts through, and an effector has its rules of engagement.
 */
export const capabilityFaults = (type: Stated): ReadonlyArray<CapabilityFault> => {
  const faults: CapabilityFault[] = []
  for (const capability of capabilities) {
    const words = wordsOf(type, capability), missing = words.filter(word => type[word] === undefined)
    if (missing.length > 0 && missing.length < words.length) {
      faults.push({ code: 'incomplete_capability', word: missing[0]!, text: `states ${words.filter(word => !missing.includes(word)).join(', ')} of its ${capability} but not ${missing.join(', ')}` })
    }
  }
  if (faults.length > 0) return faults
  const with_ = (capability: Capability) => stated(type, capability)
  if (with_('receiving') && with_('mobility')) faults.push({ code: 'refused_combination', word: 'mobility-mode', text: 'receives load, so it cannot move' })
  if (with_('receiving') && with_('durability')) faults.push({ code: 'refused_combination', word: 'step-fire-time', text: 'receives load, so it cannot take damage' })
  if (type.public === true) {
    for (const capability of ['mobility', 'sensor', 'effector'] as const) if (with_(capability)) faults.push({ code: 'refused_combination', word: 'public', text: `is seen by every side, so it cannot have ${capability}` })
  }
  const detect = type['detect-range'], identify = type['identify-range']
  if (with_('sensor') && typeof detect === 'number' && typeof identify === 'number' && identify > detect) {
    faults.push({ code: 'identify_exceeds_detect', word: 'identify-range', text: `identifies at ${identify} m but detects only at ${detect} m` })
  }
  const combat = (['sensor', 'effector', 'signature', 'durability'] as const).some(with_)
  if (!with_('mobility') && !with_('receiving') && !combat && !(type.public === true && !capabilities.some(with_))) {
    faults.push({ code: 'stationary_type_not_site', text: 'does not move, so it is a site: give it accepts, slots, handover-time and accepting to take deliveries, or a mobility-mode to make it a unit; a place where units only wait (a station) is public and states nothing more' })
  }
  for (const [order, needs] of Object.entries(ORDERS) as [keyof typeof ORDERS, ReadonlyArray<Capability>][]) {
    const missing = type[order] === undefined ? [] : needs.filter(capability => !with_(capability))
    if (missing.length > 0) faults.push({ code: 'order_requires_capability', word: order, text: `has ${order}, which needs ${missing.join(' and ')}` })
  }
  if (with_('effector') && type['rules-of-engagement'] === undefined) {
    faults.push({ code: 'capability_requires_order', word: 'rules-of-engagement', text: 'can fire, so it needs rules-of-engagement: hold, return-fire or free' })
  }
  return faults
}
