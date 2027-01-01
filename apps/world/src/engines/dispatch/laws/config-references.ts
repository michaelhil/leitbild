import { isMapSymbol } from '../../../core/map-symbols/catalog.ts'
import { configIssue, listItem, repeatedValues, undeclaredValues, type ConfigCheck, type ConfigIssue, type ConfigPath } from './config-issues.ts'
import type { FieldworkConfig, TaskTemplate, UnitType } from './config-schema.ts'

/** Ids are unique in their list, and so are the members of every id list. */
export const uniqueIds: ConfigCheck = config => [
  ...repeatedValues(config.loadClasses.map(loadClass => loadClass.id), index => ['loadClasses', index, 'id'], 'Load class'),
  ...repeatedValues(config.loadClasses.map(loadClass => loadClass.code), index => ['loadClasses', index, 'code'], 'Load class code', 'duplicate_code'),
  ...repeatedValues(config.unitTypes.map(type => type.id), index => ['unitTypes', index, 'id'], 'Unit type'),
  ...config.unitTypes.flatMap((type, index) => uniqueWithinType(type, ['unitTypes', index])),
  ...repeatedValues(config.taskTemplates.map(template => template.id), index => ['taskTemplates', index, 'id'], 'Task template'),
  ...config.taskTemplates.flatMap((template, index) =>
    repeatedValues(template.requires.map(requirement => requirement.provides), entry => ['taskTemplates', index, 'requires', entry, 'provides'], 'Requirement')),
  ...config.taskTemplates.flatMap((template, index) =>
    repeatedValues((template.advice?.units ?? []).map(entry => entry.type), entry => ['taskTemplates', index, 'advice', 'units', entry, 'type'], 'Advised unit type')),
  ...config.taskTemplates.flatMap((template, index) =>
    repeatedValues((template.questions ?? []).map(question => question.id), entry => ['taskTemplates', index, 'questions', entry, 'id'], 'Question')),
  ...repeatedValues((config.incidentTypes ?? []).map(type => type.id), index => ['incidentTypes', index, 'id'], 'Incident type'),
  ...(config.incidentTypes ?? []).flatMap((type, index) =>
    repeatedValues(type.package.map(entry => entry.type), entry => ['incidentTypes', index, 'package', entry, 'type'], 'Proposed unit type')),
  ...repeatedValues(config.priorities.map(priority => priority.id), index => ['priorities', index, 'id'], 'Priority'),
  ...repeatedValues(config.priorities.map(priority => priority.code), index => ['priorities', index, 'code'], 'Priority code', 'duplicate_code'),
  ...Object.entries(config.hostility).flatMap(([side, hostile]) => repeatedValues(hostile, listItem(['hostility', side]), 'Hostile side')),
  ...repeatedValues(config.groups.map(group => group.id), index => ['groups', index, 'id'], 'Group'),
]

const uniqueWithinType = (type: UnitType, at: ConfigPath): ConfigIssue[] => {
  return [
    ...repeatedValues(type.tags, listItem([...at, 'tags']), 'Tag'),
    ...repeatedValues(type.properties.map(property => property.id), index => [...at, 'properties', index, 'id'], 'Property'),
    ...type.properties.flatMap((property, index) => property.kind !== 'enum' ? []
      : repeatedValues(property.values.map(value => value.id), entry => [...at, 'properties', index, 'values', entry, 'id'], 'Value')),
    ...repeatedValues(type.provides ?? [], listItem([...at, 'provides']), 'Service'),
    ...repeatedValues(type['carry-classes'] ?? [], listItem([...at, 'carry-classes']), 'Load class'),
    ...repeatedValues(type.accepts ?? [], listItem([...at, 'accepts']), 'Load class'),
    ...repeatedValues(type.targets ?? [], listItem([...at, 'targets']), 'Target tag'),
  ]
}

const notDeclared = (what: string) => (value: string) => `${what} "${value}" is not declared`
const notTagged = (value: string) => `No unit type is tagged "${value}"`

/** Every load class, priority, task template, unit type and tag a declaration names exists. */
export const knownReferences: ConfigCheck = config => {
  const unitTypes = new Set(config.unitTypes.map(type => type.id))
  const loadClasses = new Set(config.loadClasses.map(loadClass => loadClass.id))
  const priorities = new Set(config.priorities.map(priority => priority.id))
  const templates = new Map(config.taskTemplates.map(template => [template.id, template]))
  const tags = new Set(config.unitTypes.flatMap(type => type.tags))
  return [
    ...config.unitTypes.flatMap((type, index) => {
      const at = ['unitTypes', index]
      return [
        ...undeclaredValues(type['carry-classes'] ?? [], loadClasses, [...at, 'carry-classes'], 'unknown_load_class', notDeclared('Load class')),
        ...undeclaredValues(type.accepts ?? [], loadClasses, [...at, 'accepts'], 'unknown_load_class', notDeclared('Load class')),
        ...undeclaredValues(type.targets ?? [], tags, [...at, 'targets'], 'unknown_tag', notTagged),
        ...stepLossReferences(type, [...at, 'on-step-lost'], loadClasses, templates),
      ]
    }),
    ...config.taskTemplates.flatMap((template, index) => template.priority === undefined || priorities.has(template.priority) ? []
      : [configIssue(['taskTemplates', index, 'priority'], 'unknown_priority', notDeclared('Priority')(template.priority))]),
    ...config.taskTemplates.flatMap((template, index) => (template.advice?.units ?? []).flatMap((entry, at) => unitTypes.has(entry.type) ? []
      : [configIssue(['taskTemplates', index, 'advice', 'units', at, 'type'], 'unknown_unit_type', notDeclared('Unit type')(entry.type))])),
    ...(config.incidentTypes ?? []).flatMap((type, index) => type.package.flatMap((entry, at) => unitTypes.has(entry.type) ? []
      : [configIssue(['incidentTypes', index, 'package', at, 'type'], 'unknown_unit_type', notDeclared('Unit type')(entry.type))])),
    ...(config.taskTemplates.length > 0 && config.priorities.length === 0
      ? [configIssue(['priorities'], 'priorities_required', 'Task templates are declared, so declare priorities, highest first: every task ranks by one')]
      : []),
  ]
}

/**
 * Where the desk hides what calls need and offers incident types, every kind of call takes extra units: a type's units
 * refused for what the call needs would tell the person of the need.
 */
export const packagesKeepNeedsHidden: ConfigCheck = config => config.needsHidden !== true || config.incidentTypes === undefined ? []
  : config.taskTemplates.flatMap((template, index) => template['extra-units'] === true ? []
    : [configIssue(['taskTemplates', index, 'extra-units'], 'extra_units_required', `${template.label} must take extra units (extra-units): the scene hides what calls need, and a refused package would tell of it`)])

/** A step loss creates a task from a declared template, with load of declared classes. */
const stepLossReferences = (type: UnitType, at: ConfigPath, loadClasses: ReadonlySet<string>, templates: ReadonlyMap<string, TaskTemplate>): ConfigIssue[] => {
  const order = type['on-step-lost']
  if (order === undefined) return []
  const template = templates.get(order.createTask)
  const loads = Object.keys(order.perStep)
  return [
    ...(template === undefined ? [configIssue([...at, 'createTask'], 'unknown_task_template', notDeclared('Task template')(order.createTask))] : []),
    ...loads.filter(id => !loadClasses.has(id)).map(id => configIssue([...at, 'perStep', id], 'unknown_load_class', notDeclared('Load class')(id))),
  ]
}

const unknownIcon = (path: ConfigPath, icon: string): ConfigIssue[] =>
  isMapSymbol(icon) ? [] : [configIssue(path, 'unknown_icon', `Unknown icon "${icon}"; discover names with world.map.symbols`)]

/** Every icon is a map symbol catalogue id. */
export const catalogueIcons: ConfigCheck = (config: FieldworkConfig) => [
  ...config.unitTypes.flatMap((type, index) => unknownIcon(['unitTypes', index, 'icon'], type.icon)),
  ...config.taskTemplates.flatMap((template, index) => unknownIcon(['taskTemplates', index, 'icon'], template.icon)),
]

/** Hostility is between sides; whether the sides exist is checked against the scene. */
export const hostilityPairs: ConfigCheck = config => Object.entries(config.hostility).flatMap(([side, hostile]) =>
  hostile.flatMap((other, index) => other === side ? [configIssue(['hostility', side, index], 'self_hostility', `Side "${side}" cannot be hostile to itself`)] : []))
