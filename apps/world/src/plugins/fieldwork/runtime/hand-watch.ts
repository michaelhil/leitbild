/**
 * Whoever drives a unit by hand says where it is again and again. A closed
 * browser, a sleeping computer or a lost network says nothing, not even that
 * the hand is off: after this long without a word the unit goes on by itself.
 */
export const handSilenceMs = 10_000

export interface HandWatch {
  /** Somebody who drives this unit was heard. */
  readonly heard: (unitId: string) => void
  /** `ms` have passed for the units driven by hand now: those that have been silent too long, each counted anew from here. */
  readonly passed: (ms: number, driven: ReadonlyArray<string>) => ReadonlyArray<string>
}

export const createHandWatch = (silenceMs: number): HandWatch => {
  let silent = new Map<string, number>()
  return {
    heard: unitId => { silent.delete(unitId) },
    passed: (ms, driven) => {
      silent = new Map(driven.map(id => [id, (silent.get(id) ?? 0) + ms]))
      const lost = driven.filter(id => silent.get(id)! >= silenceMs)
      for (const id of lost) silent.delete(id)
      return lost
    },
  }
}
