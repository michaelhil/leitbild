// The checks of parts of a definition that only tests call by themselves.
import { byName, checked } from '../src/data.ts'
import { at, lines, roleIn, sessionIn, visual } from '../src/form.ts'
import { agent, componentName, definitionName, isPart, nameOrVariable } from '../src/names.ts'
import { spec } from '../src/spec.ts'

export const checkAt = checked(at)
export const checkRole = checked(roleIn(false, true))
export const checkSession = checked(sessionIn(false))
export const checkVisuals = checked(byName(visual, isPart))
export const checkWritten = checked(lines)
export const checkDefinitionName = checked(definitionName)
export const checkComponentName = checked(componentName)
export const checkNameOrVariable = checked(nameOrVariable)
export const checkAgent = checked(agent)
export const checkSpec = checked(spec)
