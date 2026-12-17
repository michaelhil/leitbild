// Made ids: the name of a thing an engine makes while a scene plays (a car of a street, a calf of a herd, a crossing read
// from the map archive), as against a thing somebody arranged. A made id is "<engine>:<source>:<step>.<n>":
//   engine  the engine that made it: small letters, digits and hyphens, beginning with a letter ("street")
//   source  where it was made: a tile ("17345-9876"), an archive id ("osm-n481516"), or its maker, an arranged thing by its
//           address ("herd-1", "quarry/loader-a") or a made thing by its made id
//   step    the scene's step count when it was made, and n its number among what that engine made there in that step,
//           both whole numbers written plainly (no sign, no leading zero)
// One birth gives one id, and no two births the same: the step count only goes forward, and an engine numbers what it
// makes in one step, so an id once made is never made again.
const ENGINE = /^[a-z][a-z0-9-]*$/, WHOLE = /^(0|[1-9][0-9]*)$/
/** An arranged thing's address: names of letters, digits, dots, hyphens and underscores, joined by "/". */
const ADDRESS = /^[A-Za-z0-9][A-Za-z0-9_.-]*(\/[A-Za-z0-9][A-Za-z0-9_.-]*)*$/
const TAIL = /:(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$/

/** A made id taken apart. */
export interface Made { readonly engine: string; readonly source: string; readonly step: number; readonly n: number }

/** The parts of a made id, or undefined when it is none: an arranged name, or a name that only looks like one. */
export function madeOf(id: string): Made | undefined {
  const i = id.indexOf(':'), tail = TAIL.exec(id)
  if (i < 0 || !tail || tail.index <= i) return undefined
  const engine = id.slice(0, i), source = id.slice(i + 1, tail.index), step = Number(tail[1]), n = Number(tail[2])
  return ENGINE.test(engine) && source !== '' && (ADDRESS.test(source) || madeOf(source) !== undefined) && Number.isSafeInteger(step) && Number.isSafeInteger(n) ? { engine, source, step, n } : undefined
}

/** Whether a name is a made id. */
export const isMade = (id: string): boolean => madeOf(id) !== undefined

/** The id of a thing an engine makes. Throws when a part could not be read back from it (madeOf), so that every id an
 *  engine makes is one. */
export function made({ engine, source, step, n }: Made): string {
  const id = `${engine}:${source}:${step}.${n}`, back = madeOf(id)
  if (!back || back.engine !== engine || back.source !== source || !WHOLE.test(String(step)) || !WHOLE.test(String(n))) throw new Error(`"${id}" is no made id: ` + (
    !ENGINE.test(engine) ? 'an engine is named in small letters, digits and hyphens, beginning with a letter'
      : !(ADDRESS.test(source) || isMade(source)) ? 'a source is a tile, an archive id, an address or a made id'
        : 'step and n are whole numbers, 0 or more'))
  return id
}
