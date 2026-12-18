// What a plugin answers about its things (packages/components, Plugin), read from what the plugin declares already: for
// each role it plays, the schema it checks a thing's settings with, and the schema of the conditions it owns (WorldPack.plays,
// WorldPack.conditions). The words are that schema's fields; describe reads each word's description and the shape of a
// table from the same field (fieldsOf); what a thing can be told are the plugin's commands that name it. Nothing is written
// down twice.
import type { Offered } from '@shared/components'
import { z } from 'zod'
import type { SimulationCapability } from '../../simulation/protocol.ts'

/** A field's JSON Schema, as much of it as is read here. */
export type Json = {
  readonly type?: string
  readonly description?: string
  readonly enum?: readonly unknown[]
  readonly const?: unknown
  readonly minimum?: number
  readonly maximum?: number
  readonly items?: Json
  readonly prefixItems?: readonly Json[]
  readonly anyOf?: readonly Json[]
  readonly oneOf?: readonly Json[]
  readonly properties?: Readonly<Record<string, Json>>
  readonly required?: readonly string[]
}
type Plain = string | number | boolean
const plain = (x: unknown): x is Plain => typeof x === 'string' || typeof x === 'number' || typeof x === 'boolean'

/** A schema as the JSON Schema its input is, without the dialect it names. */
const jsonOf = (schema: z.ZodType): Json => {
  const { $schema: _, ...json } = z.toJSONSchema(schema, { io: 'input', unrepresentable: 'any' }) as Json & { readonly $schema?: string }
  return json
}
/** A field without what it says of itself: what it holds. */
const bare = ({ description: _, ...shape }: Json): Json => shape

/** A setting that points at a thing of the scene, as the form writes it (packages/components, Ref): the one way to point at
 *  one, in a plugin's schema as anywhere. */
export const thingSchema = z.object({ to: z.string().min(1), view: z.string().min(1).optional() }).strict()
const THING = jsonOf(thingSchema)

/** What one field holds, as a setting takes it; a field of several kinds takes any of them. */
const kind = (s: Json): Offered => {
  if (Bun.deepEquals(bare(s), THING)) return { holds: 'thing' }
  if (s.anyOf !== undefined) {
    const each = s.anyOf.filter(x => x.type !== 'null').map(kind)
    return each.length > 0 && each.every(x => Bun.deepEquals(x, each[0])) ? each[0]! : {}
  }
  if (s.enum !== undefined && s.enum.every(plain)) return { values: s.enum as Plain[] }
  if (s.const !== undefined && plain(s.const)) return { values: [s.const] }
  if (s.type === 'number' || s.type === 'integer') return s.minimum !== undefined && s.maximum !== undefined ? { allowed: [s.minimum, s.maximum] } : { holds: 'number' }
  if (s.type === 'string') return { holds: 'text' }
  if (s.type === 'boolean') return { holds: 'truth' }
  if (s.type === 'array') {
    if (s.prefixItems !== undefined && s.prefixItems.length > 1 && s.prefixItems.every(x => x.type === 'number')) return { count: s.prefixItems.length }
    const one = s.items === undefined ? {} : kind(s.items)
    return { ...(one.count !== undefined || Object.keys(one).length === 0 ? { holds: 'table' as const } : one), list: true }
  }
  return { holds: 'table' }
}

/** The fields of an object, or of each object a union may be. */
const fields = (s: Json): [string, Json][] => [...Object.entries(s.properties ?? {}), ...(s.oneOf ?? s.anyOf ?? []).flatMap(fields)]
/** One word said by several kinds of a union: the values of them all, what they agree on, or anything. */
const merged = (kinds: readonly Offered[]): Offered =>
  kinds.every(k => k.values !== undefined) ? { values: [...new Set(kinds.flatMap(k => k.values!))] } : kinds.every(k => Bun.deepEquals(k, kinds[0])) ? kinds[0]! : {}

/** The words of a thing: each field of the schema a plugin checks it with, but those left to another (the library's). */
export const wordsOf = (schema: z.ZodType, leave: readonly string[] = []): Record<string, Offered> => {
  const each = new Map<string, Offered[]>()
  for (const [word, field] of fields(jsonOf(schema))) if (!leave.includes(word)) each.set(word, [...each.get(word) ?? [], kind(field)])
  return Object.fromEntries([...each].map(([word, kinds]) => [word, merged(kinds)]))
}

/** Each field of a schema as its JSON Schema: what it says of itself and what it holds. A word that several kinds of a
 *  union say differently holds any of theirs. */
export const fieldsOf = (schema: z.ZodType): Readonly<Record<string, Json>> => {
  const each = new Map<string, Json[]>()
  for (const [word, field] of fields(jsonOf(schema))) {
    const known = each.get(word) ?? []
    if (!known.some(x => Bun.deepEquals(x, field))) each.set(word, [...known, field])
  }
  return Object.fromEntries([...each].map(([word, all]) => [word, all.length === 1 ? all[0]! : { anyOf: all }]))
}

/** A word as describe gives it: its offer (packages/components, Offered), but the library's property behind it, which is
 *  no word of a scene; what its field says of it; and, where it holds a table, the field's shape, which a value it is set
 *  to is checked with. */
export const describedWord = ({ property: _, ...offered }: Offered, field: Json | undefined): Readonly<Record<string, unknown>> => ({
  ...offered,
  ...(field?.description !== undefined && { description: field.description }),
  ...(field !== undefined && offered.holds === 'table' && { shape: bare(field) }),
})

/** A plugin's commands, each by its name after the plugin's (`world.<plugin>.`) and with the words of its input. */
export const commandsOf = (capabilities: ReadonlyArray<SimulationCapability>, plugin: string): ReadonlyArray<{ readonly name: string; readonly input: readonly string[] }> => {
  const prefix = `world.${plugin}.`
  return capabilities.filter(c => c.kind === 'command' && c.id.startsWith(prefix))
    .map(c => ({ name: c.id.slice(prefix.length), input: c.input instanceof z.ZodObject ? Object.keys(c.input.shape) : [] }))
}
