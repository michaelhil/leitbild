// What to reach in a scenario, as its author wrote it: the parameter `objectives` of the whole. A page says it before a session starts.

export const GOALS = 'What to reach'
/** The goals in what that parameter is. None where it is not there, or is no list of texts. */
export const goalsIn = (objectives: unknown): readonly string[] => (Array.isArray(objectives) ? objectives.filter((one): one is string => typeof one === 'string' && one !== '') : [])
