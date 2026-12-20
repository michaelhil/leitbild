import { configIssue, type ConfigCheck } from './config-issues.ts'
import { capabilityFaults } from './unit-capabilities.ts'

/**
 * Each unit type's capabilities, as the one table judges them (`capabilityFaults`, unit-capabilities.ts): the same
 * refusals its plugin's whole() gives a thing of the type, here for every type, so that a type no thing uses yet, of
 * which a unit may be made during the run, is judged too.
 */
export const unitCapabilities: ConfigCheck = config => config.unitTypes.flatMap((type, index) =>
  capabilityFaults(type).map(fault => configIssue(['unitTypes', index, ...(fault.word === undefined ? [] : [fault.word])], fault.code, `"${type.label}" ${fault.text}`)))
