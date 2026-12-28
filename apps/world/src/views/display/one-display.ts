// One display of a session by itself: what it looks at. It requests nothing but the role.
import { scenarioOf } from '@leitbild/scenario'
import type { Sort } from '../alone.ts'
import { shownBy } from './readings.ts'

export const ONE_DISPLAY: Sort = {
  learns: false,
  of: (held, definition, role) => {
    if (definition?.visuals?.display === undefined) return `${held.name} is no display`
    // The name of what a role does not see is not told to it (48).
    const blind = `The role ${role} sees the display ${held.name} and not what it shows`, shown = shownBy(held)
    if (held.parameters?.shown === undefined || held.parameters.shown === null || shown === held.name) return blind
    // What is around what it shows holds the alarms about its parts. A role that does not see that far sees the parts, and no alarm.
    return { places: [scenarioOf(shown) ?? '/', shown], blind }
  },
}
