import { z } from 'zod'

/**
 * Fieldwork refusal convention: every refusal reads `<code>: <message>`. The
 * code is stable and machine-readable, so tests and callers assert it; the
 * message is written in the configuration's own words. Command results reuse
 * this convention for `CommandResult.reason`.
 */

/** Refusals of a configuration that parses but cannot be run as written. */
export const configurationRefusalCodes = [
  'duplicate_id',
  'duplicate_code',
  'unknown_task_template',
  'unknown_unit_type',
  'unknown_load_class',
  'unknown_tag',
  'unknown_service',
  'unknown_property',
  'unknown_enum_value',
  'unknown_icon',
  'unknown_priority',
  'priorities_required',
  'stationary_type_not_site',
  'property_conflict',
  'property_kind_mismatch',
  'condition_out_of_range',
  'invalid_range',
  'default_out_of_range',
  'too_many_shown_properties',
  'extra_units_required',
  'incomplete_capability',
  'refused_combination',
  'identify_exceeds_detect',
  'order_requires_capability',
  'capability_requires_order',
  'self_hostility',
] as const

export type ConfigurationRefusalCode = typeof configurationRefusalCodes[number]

/**
 * Refusals of a configuration against the scene it runs in: hostility
 * names declared sides, and the roles' labels fit `lastAction.by` and never
 * read as a standing order there. In a scene with sides, groups become
 * roles, so they need declared roles and name a declared side; without
 * sides a group names none. Only a declared group's own role has an id of
 * the form `group:<id>`.
 */
export const sceneConfigRefusalCodes = [
  'unknown_side',
  'role_labels_too_long',
  'role_label_reserved',
  'group_side_required',
  'group_side_not_declared',
] as const
export type SceneConfigRefusalCode = typeof sceneConfigRefusalCodes[number]

/**
 * Refusals of an intent against the current engine state. Intents reuse the
 * configuration codes where the meaning is the same (an undeclared template,
 * unit type, load class, priority or property, a repeated id).
 */
export const engineRefusalCodes = [
  'not_in_picture',
  'not_a_site',
  'cross_side_reference',
  'side_required',
  'side_not_declared',
  'public_takes_no_side',
  'unit_committed',
  'unit_loaded',
  'unit_unavailable',
  'divert_from_higher_priority',
  'divert_after_arrival',
  'requirement_unmet',
  'requirement_covered',
  'already_in_plan',
  'task_closed',
  'site_not_accepting',
  'property_out_of_range',
  'routing_unavailable',
  'no_road_near_point',
  'no_effector',
  'track_not_engageable',
  'track_not_deletable',
  'reserved_id',
  'chain_full',
  'when_required',
  'drops_mismatch',
  'newer_order_exists',
  'nothing_to_undo',
  'step_not_found',
  'plan_changed',
  'unit_not_stopped',
  'place_too_far',
  'group_required',
  'unknown_group',
  'group_not_declared',
  'group_side_mismatch',
  'public_takes_no_group',
  'no_advice',
  'unknown_question',
  'already_asked',
  'unknown_incident_type',
  'no_incident_type',
] as const

export type EngineRefusalCode = typeof engineRefusalCodes[number]

/**
 * Refusals of a caller by who it plays: a controller-only Capability, a unit
 * its roles do not command, a recommendation for a task outside its roles'
 * queue. Core gates use `role_controller_only` too; Fieldwork reuses the code.
 */
export const authorityRefusalCodes = ['role_controller_only', 'unit_not_authorized', 'task_not_in_role_queue'] as const
export type AuthorityRefusalCode = typeof authorityRefusalCodes[number]

/**
 * Refusals of a command the runtime does not run: it is unavailable, does
 * not accept the command kind, the input does not parse, or the scene kept
 * deleting Fieldwork records while the command was routing. A scene whose saved
 * Fieldwork state does not read as this runtime's state does not restore
 * (`fieldwork_saved_state_invalid`): there is no migration.
 */
export const runtimeRefusalCodes = ['runtime_unavailable', 'command_not_accepted', 'invalid_input', 'records_changed', 'fieldwork_saved_state_invalid'] as const
export type RuntimeRefusalCode = typeof runtimeRefusalCodes[number]

export type FieldworkRefusalCode = ConfigurationRefusalCode | SceneConfigRefusalCode | EngineRefusalCode | AuthorityRefusalCode | RuntimeRefusalCode

export const fieldworkRefusalCodes = [...configurationRefusalCodes, ...sceneConfigRefusalCodes, ...engineRefusalCodes, ...authorityRefusalCodes, ...runtimeRefusalCodes] as const
/** Every Fieldwork refusal code, for wire answers that name one. */
export const fieldworkRefusalCodeSchema = z.enum(fieldworkRefusalCodes)

const knownCodes: ReadonlySet<string> = new Set<string>(fieldworkRefusalCodes)

export const refusal = (code: FieldworkRefusalCode, message: string): string => `${code}: ${message}`

/** Reads the code back from a refusal; anything outside the convention is an error, never a guess. */
export const refusalCode = (reason: string): FieldworkRefusalCode => {
  const code = /^([a-z][a-z0-9_]*): \S/.exec(reason)?.[1]
  if (code === undefined || !knownCodes.has(code)) throw new Error(`Not a Fieldwork refusal: ${reason}`)
  return code as FieldworkRefusalCode
}
