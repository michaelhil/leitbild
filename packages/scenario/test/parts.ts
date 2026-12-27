// The checks of parts of a definition that only tests call by themselves.
import { byName, checked } from '../src/data.ts'
import { at, lines, roleIn, sessionIn, visual } from '../src/form.ts'
import { isPart } from '../src/names.ts'

export const checkAt = checked(at)
export const checkRole = checked(roleIn(false, true))
export const checkSession = checked(sessionIn(false))
export const checkVisuals = checked(byName(visual, isPart))
export const checkWritten = checked(lines)
