// How a safety function of a plant can stand, each with the word of it and a sign, so that no status is told by its colour alone. Pure.
export const STATUSES = {
  green: { word: 'GREEN', sign: '●' }, yellow: { word: 'YELLOW', sign: '▲' }, orange: { word: 'ORANGE', sign: '◆' }, red: { word: 'RED', sign: '■' },
  unknown: { word: 'UNKNOWN', sign: '?' }, 'not-monitored': { word: 'NOT JUDGED', sign: '—' },
} as const
export type Status = keyof typeof STATUSES
/** A status that is not known here is unknown, and never good. */
export const statusIn = (status: unknown): Status => (typeof status === 'string' && Object.hasOwn(STATUSES, status) ? status as Status : 'unknown')
