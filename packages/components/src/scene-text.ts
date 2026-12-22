// A scene as people read it: a text in Markdown, with diagrams as Mermaid text, worked out from the stored record each time
// it is asked for and never kept. Everything it says comes from the record (scene.ts, written.ts) and from what the program
// declares about its words (SceneWords): a component's label, a setting's label, unit and description, what a tell does. It
// names no plugin and no component of its own. A word nobody describes is said by its name and listed at the end, so
// whoever declares it knows what to describe. Two views: "full", for the author and the instructor, says everything;
// "briefing", what a participant is told, leaves out the things, their settings, the connections, the timeline and the
// notes, as a role in a scene and the Assistant never read the scene's script. Pure, like the form.
import { has, isObj, num, str, type Earth, type Library } from './model.ts'
import type { Offered } from './offers.ts'
import { behind, isRef, type Act, type Answers, type Ref, type Scene, type Settings, type Thing, type Things, type Values } from './scene.ts'
import type { Plugin } from './answers.ts'

/** A word as its declaration says it: its offer (offers.ts) and, where the declaration has one, what it says of itself. */
export type Said = Offered & { readonly description?: string }
/** What a program declares about the words of its scenes. A question it leaves out is said by the word's name. */
export interface SceneWords {
  /** What a component is called. */
  readonly label?: (is: string) => string | undefined
  /** The settings of a component (Answers.settings), each with what its declaration says of it. */
  readonly settings?: (is: string) => Readonly<Record<string, Said>> | undefined
  /** What the library gives a thing that sets nothing (Answers.values): a setting equal to it is not said. */
  readonly values?: (is: string) => Values
  /** The conditions the program's plugins own, each as a setting is. */
  readonly conditions?: Readonly<Record<string, Said>>
  /** What telling a thing of a component, or a plugin ("by"), this word does. */
  readonly tells?: (who: string, tell: string) => string | undefined
}
export type TextView = 'full' | 'briefing'

/** The words a library and its plugins declare, as answers gives them: the base every program gives sceneText. */
export const libraryWords = (library: Library, answers: Pick<Answers, 'settings' | 'values'>, plugins: readonly Pick<Plugin, 'conditions'>[] = []): SceneWords => ({
  label: is => library.comps.get(is)?.label,
  ...(answers.settings && { settings: answers.settings }),
  ...(answers.values && { values: answers.values }),
  conditions: Object.assign({}, ...plugins.map(p => p.conditions ?? {})),
})

type Raw = Record<string, any>
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
const plain = (v: unknown) => !isObj(v) && !Array.isArray(v)
const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']
const ONE_WORD = /^[\p{L}\p{N}_.:/-]+$/u
/** mm:ss after the beginning; minutes past the hour go on counting. */
const clock = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`
const deg = (x: number, pos: string, neg: string) => `${Math.abs(x).toFixed(4)}° ${x < 0 ? neg : pos}`
const earthOf = (a: unknown): Earth | undefined => isObj(a) && num(a.lon) && num(a.lat) ? a as Earth : undefined
/** How far and which way b lies from a, on the earth's sphere. */
function apart(a: Earth, b: Earth): string {
  const r = Math.PI / 180, φ1 = a.lat * r, φ2 = b.lat * r, dλ = (b.lon - a.lon) * r
  const d = 2 * 6371000 * Math.asin(Math.sqrt(Math.sin((φ2 - φ1) / 2) ** 2 + Math.cos(φ1) * Math.cos(φ2) * Math.sin(dλ / 2) ** 2))
  const bearing = (Math.atan2(Math.sin(dλ) * Math.cos(φ2), Math.cos(φ1) * Math.sin(φ2) - Math.sin(φ1) * Math.cos(φ2) * Math.cos(dλ)) / r + 360) % 360
  return (d < 1000 ? `${Math.round(d)} m` : d < 10000 ? `${(d / 1000).toFixed(1)} km` : `${Math.round(d / 1000)} km`) + ' ' + COMPASS[Math.round(bearing / 45) % 8]
}
/** A text inside a Mermaid label. */
const mer = (s: string) => s.replace(/"/g, "'").replace(/[:;#]/g, ' ').replace(/\s+/g, ' ').trim()

/** The scene of a stored record as a text: in "full" everything, in "briefing" what a participant is told. */
export function sceneText(record: { readonly arranged: Scene; readonly told: Readonly<Record<string, unknown>> }, words: SceneWords = {}, view: TextView = 'full'): string {
  const scene = record.arranged, told = record.told as Raw, full = view === 'full', out: string[] = []
  const missing = new Map<string, Set<string>>(), lack = (of: string, word: string) => void (missing.get(of) ?? missing.set(of, new Set()).get(of)!).add(word)
  const component = (is: string) => behind(scene, { is }).is
  const kind = (is: string) => { const l = words.label?.(is); if (l === undefined) lack('components', is); return l === undefined ? `\`${is}\`` : `${l} (\`${is}\`)` }
  /** What a thing is: its kept setting, by the scene's label for it, or its component. */
  const kindOf = (is: string) => scene.types && has(scene.types, is) ? (scene.types[is]!.label === undefined ? `\`${is}\`` : `${scene.types[is]!.label} (\`${is}\`)`) : kind(is)
  // What stands in the scene by name, as it stands when each act comes (events add and remove).
  const there = new Map<string, Thing>(), enter = (ts: Things | undefined) => { for (const [id, t] of Object.entries(ts ?? {})) if (isObj(t)) { there.set(id, t); enter(t.parts) } }
  enter(scene.parts)
  const named = (id: string) => { const l = there.get(id)?.label; return l === undefined ? `\`${id}\`` : `**${l}** (\`${id}\`)` }
  const plainName = (id: string) => there.get(id)?.label ?? id
  const anchor = scene.place !== undefined ? { at: scene.place, name: 'the scene\'s place' }
    : Object.entries(scene.parts).map(([id, t]) => ({ at: earthOf(t.at), name: t.label ?? id })).find(x => x.at !== undefined)
  const where = (at: unknown, from = full ? anchor : undefined): string | undefined => {
    const e = earthOf(at)
    if (e) return `at ${deg(e.lat, 'N', 'S')}, ${deg(e.lon, 'E', 'W')}` + (from && !same(from.at, { lon: e.lon, lat: e.lat }) && !same(from.at, e) ? `, ${apart(from.at!, e)} of ${from.name}` : '')
        + (num(e.up) ? `, ${e.up} m up` : '') + (num(e.turn) ? `, turned ${e.turn}°` : '')
    if (isObj(at) && Array.isArray(at.pos)) return `at (${at.pos.map((x: number) => num(x) ? Number(x.toFixed(3)) + 0 : x).join(', ')}) m` + (num(at.turn) && at.turn !== 0 ? `, turned ${at.turn}°` : '')
    return undefined
  }
  const ref = (r: Ref) => named(r.to) + (r.view === undefined ? '' : ` (its ${r.view})`)
  // A list of words is said as they are, and each number of a list in the setting's unit. Inside a table a text of more than
  // one word is quoted, and a table or list inside another is bracketed; a table with a label is said by its label, with its
  // other words after it.
  const value = (v: unknown, unit?: string, top = true): string => {
    if (v === null) return 'none'
    if (isRef(v)) return ref(v)
    if (typeof v === 'boolean') return v ? 'yes' : 'no'
    if (num(v)) return unit === undefined || unit === '1' ? String(v) : `${v} ${unit}`
    if (str(v)) return top || ONE_WORD.test(v) ? v : JSON.stringify(v)
    if (Array.isArray(v)) { const inner = v.map(x => value(x, unit, top && v.every(plain))).join(', '); return top ? inner : `(${inner})` }
    const pairs = (t: Raw) => Object.entries(t).map(([k, x]) => `${k} ${value(x, undefined, false)}`).join(', ')
    const { label, ...rest } = v as Raw
    if (str(label)) { const others = pairs(rest); return others ? `${label} (${others})` : label }
    return top ? pairs(v as Raw) : `(${pairs(v as Raw)})`
  }
  /** A setting of a thing of a component, in its declaration's words. */
  const setting = (is: string, word: string, v: unknown) => {
    const c = component(is), said = words.settings?.(c)?.[word]
    if (said?.label === undefined && said?.description === undefined) lack(c, word)
    return `${said?.label ?? word}: ${value(v, said?.unit)}`
  }
  /** The settings that differ from what the component holds of itself. */
  const settings = (is: string, set: Settings | undefined) => {
    const given = words.values?.(component(is)).set ?? {}
    return Object.entries(set ?? {}).filter(([k, v]) => !(has(given, k) && same(given[k], v))).map(([k, v]) => setting(is, k, v))
  }
  /** What is said of the words a group of things sets, once for the group. */
  const legend = (c: string, used: Iterable<string>) => [...new Set(used)].flatMap(word => { const d = words.settings?.(c)?.[word]?.description; return d === undefined ? [] : [`${words.settings?.(c)?.[word]?.label ?? word}: ${d}`] })
  const condition = (k: string, v: unknown, described = true) => {
    if (k === 'date') { const d = str(v) ? /^(\d{4}-\d\d-\d\d)T(\d\d:\d\d)(?::\d\d(?:\.\d+)?)?(Z|[+-]\d\d:\d\d)$/.exec(v) : null; return `Begins ${d ? `${d[1]} at ${d[2]} ${d[3] === 'Z' ? 'UTC' : `UTC${d[3]}`}` : value(v)}` }
    const said = words.conditions?.[k]
    if (said?.label === undefined && said?.description === undefined) lack('conditions', k)
    return `${said?.label ?? k}: ${value(v, said?.unit)}` + (said?.description === undefined || !described ? '' : ` (${said.description})`)
  }
  const section = (title: string, body: string[]) => { if (body.length) out.push(`## ${title}`, '', ...body, '') }

  // Title and about.
  out.push(`# ${scene.label}`, '', `Scene \`${scene.id}\`, version ${told.version ?? 0}` + (scene.from ? `, made from \`${scene.from.scene}\`` + (scene.from.version === undefined ? '' : ` version ${scene.from.version}`) + (scene.from.at === undefined ? '' : ` as it stood at ${clock(scene.from.at)}`) : '') + '.', '')
  if (str(scene.about)) out.push(scene.about, '')

  // When and where.
  const when: string[] = Object.entries(scene.conditions ?? {}).filter(([, v]) => v !== undefined).map(([k, v]) => '- ' + condition(k, v))
  if (scene.place) when.push(`- The scene lies ${where(scene.place)!.slice(3)}.`)
  else if (anchor && full) when.push(`- The first place named: ${anchor.name}, ${where(anchor.at)}.`)
  if (scene.opens) when.push(`- The map opens ${where(scene.opens)}, zoom ${scene.opens.zoom}.`)
  section('When and where', when)

  if (full) {
    // What is there: the scene's kept settings, then its things grouped by component, each with what it sets of its own.
    const listed: string[] = []
    for (const [id, k] of Object.entries(scene.types ?? {})) {
      const own = settings(k.is, k.set)
      listed.push(`- Kept setting ${kindOf(id)}: ${kind(component(k.is))}` + (k.is !== component(k.is) ? ` as ${kindOf(k.is)}` : '') + (own.length ? ', with ' + own.join('; ') : ''))
    }
    if (listed.length) listed.push('')
    const thing = (id: string, t: Thing, depth: number): string[] => {
      const c = component(t.is), bits = [where(t.at), ...settings(t.is, t.set)].filter(x => x !== undefined)
      const head = `${'  '.repeat(depth)}- ${named(id)}${depth > 0 || t.is !== c ? ` as ${kindOf(t.is)}` : ''}${bits.length ? ': ' + bits.join('; ') : ''}`
      return [head, ...Object.entries(t.parts ?? {}).flatMap(([pid, p]) => thing(pid, p, depth + 1))]
    }
    const groups = new Map<string, [string, Thing][]>()
    for (const [id, t] of Object.entries(scene.parts)) if (isObj(t)) { const c = component(t.is); (groups.get(c) ?? groups.set(c, []).get(c)!).push([id, t]) }
    for (const [c, list] of groups) {
      const bare = list.filter(([, t]) => t.label === undefined && t.at === undefined && settings(t.is, t.set).length === 0 && t.is === c && !t.parts)
      const rest = list.filter(x => !bare.includes(x)), used = list.flatMap(([, t]) => Object.keys(t.set ?? {}))
      listed.push(`### ${kind(c)}, ${list.length}`, '')
      const notes = legend(c, used)
      if (notes.length) listed.push(...notes.map(n => `> ${n}`), '')
      listed.push(...rest.flatMap(([id, t]) => thing(id, t, 0)))
      if (bare.length) listed.push(`- ${bare.map(([id]) => `\`${id}\``).join(', ')}`)
      listed.push('')
    }
    section('What is there', listed.slice(0, listed.at(-1) === '' ? -1 : undefined))

    // Connections, and their graph.
    const links = Object.entries(scene.connections ?? {})
    if (links.length) {
      const nodes = new Map<string, string>(), node = (id: string) => nodes.get(id) ?? nodes.set(id, `n${nodes.size}`).get(id)!
      const by = (b: string | undefined) => b === undefined ? '' : words.label?.(b) ?? b
      const list = links.map(([id, k]) => `- \`${id}\`: ${named(k.a.part)} ${k.a.port} to ${named(k.b.part)} ${k.b.port}` + (k.by === undefined ? '' : `, by ${by(k.by)}`) + (k.via?.length ? `, through ${k.via.map(named).join(', ')}` : ''))
      const edges = links.map(([, k]) => `  ${node(k.a.part)} ---${k.by === undefined ? '' : `|"${mer(by(k.by))}"|`} ${node(k.b.part)}`)
      section('Connections', [...list, '', '```mermaid', 'graph LR', ...[...nodes].map(([id, n]) => `  ${n}["${mer(plainName(id))}"]`), ...edges, '```'])
    }
  }

  // Who takes part.
  const sides = Object.entries(scene.sides ?? {}), roles = Object.entries(scene.roles ?? {})
  const sideName = (s: string) => scene.sides?.[s]?.label ?? s
  const roleName = (r: string) => scene.roles?.[r] ? scene.roles[r]!.label : plainName(r)
  section('Who takes part', [
    ...sides.map(([id, s]) => `- Side **${s.label}** (\`${id}\`, colour ${s.colour})` + (s.hostile?.length ? `, fights ${s.hostile.map(sideName).join(', ')}` : '')),
    ...roles.map(([id, r]) => `- Role **${r.label}** (\`${id}\`)` + (r.class === undefined ? '' : `, ${r.class}`)
      + (r.sees !== undefined ? `, sees ${r.sees === 'all' ? 'everything' : r.sees.map(sideName).join(', ')}` : '') + (r.plays?.length ? `, plays ${r.plays.map(roleName).join(', ')}` : '')),
  ])

  if (full) {
    // What happens: the events and what is said at them, in the order they come; two at one second as they are written.
    there.clear(); enter(scene.parts)
    const tells = new Map<string, string>()
    const act = (a: Act): string[] => {
      if ('add' in a) { enter(a.add); return Object.entries(a.add).map(([id, t]) => { const s = settings(t.is, t.set), w = where(t.at); return `adds ${named(id)} as ${kindOf(t.is)}` + (a.in === undefined ? '' : ` in ${named(a.in)}`) + (w ? `, ${w}` : '') + (s.length ? `, with ${s.join('; ')}` : '') }) }
      if ('alter' in a) return Object.entries(a.alter).flatMap(([id, x]) => { const is = there.get(id)?.is ?? id; return [
        ...Object.entries(x.set ?? {}).map(([k, v]) => v === null ? `gives ${named(id)} its component's own ${setting(is, k, v).replace(/: none$/, '')}` : `sets ${setting(is, k, v).replace(/: /, ` of ${named(id)} to `)}`),
        ...x.label === undefined ? [] : [`calls ${named(id)} "${x.label}"`], ...x.at === undefined ? [] : [`moves ${named(id)} ${where(x.at)}`]] })
      if ('remove' in a) { const said = `removes ${a.remove.map(named).join(', ')}`; for (const id of a.remove) there.delete(id); return [said] }
      if ('write' in a) return Object.entries((a.write.conditions ?? {}) as Raw).map(([k, v]) => v === null ? `clears the condition ${words.conditions?.[k]?.label ?? k}` : `sets the condition ${condition(k, v, false)}`)
      const who = a.by ?? component(there.get(a.to!)?.is ?? a.to!), does = words.tells?.(who, a.tell)
      if (does === undefined) lack(a.by === undefined ? who : `the plugin ${who}`, `tell ${a.tell}`); else tells.set(a.tell, does)
      return [`tells ${a.by === undefined ? named(a.to!) : `the plugin \`${a.by}\``} "${a.tell}"` + (a.with && Object.keys(a.with).length ? `, with ${value(a.with)}` : '')]
    }
    type Moment = { at: number; id: string; label?: string; does: string[] }
    const moments: Moment[] = Object.entries(scene.events ?? {}).filter(([, e]) => isObj(e) && num(e.at)).sort(([, a], [, b]) => a.at - b.at)
      .map(([id, e]) => ({ at: e.at, id, ...(str(e.label) && { label: e.label }), does: e.do.flatMap(act) }))
    for (const say of Array.isArray(told.says) ? told.says as Raw[] : []) {
      const g = isObj(say.guidance) ? say.guidance : {}, text = [g.title, g.message].filter(str).join(': ')
      const into = moments.find(m => m.id === say.event && m.at === say.at)
      const line = `tells everyone "${text}"`
      if (into) into.does.splice(num(say.place) ? say.place : 0, 0, line); else moments.push({ at: say.at, id: String(say.event), ...(str(say.label) && { label: say.label }), does: [line] })
    }
    moments.sort((a, b) => a.at - b.at)
    if (moments.length) {
      const periods = new Map<string, string[]>()
      for (const m of moments) (periods.get(clock(m.at)) ?? periods.set(clock(m.at), []).get(clock(m.at))!).push(mer(m.label ?? m.id))
      section('What happens', [
        ...moments.flatMap(m => [`- **${clock(m.at)}** ${m.label === undefined ? '' : `${m.label} `}(\`${m.id}\`)`, ...m.does.map(d => `  - ${d}`)]), '',
        ...[...tells].flatMap(([t, d]) => [`> "${t}": ${d}`, '']),
        '```mermaid', 'timeline', `  title ${mer(scene.label)}`, ...[...periods].map(([t, ls]) => `  ${t.replace(':', 'm')}s : ${ls.join(' : ')}`), '```',
      ])
    }
  }

  // Objectives and the guide.
  section('Objectives', Array.isArray(told.objectives) ? (told.objectives as unknown[]).filter(str).map((o, i) => `${i + 1}. ${o}`) : [])
  const guide = isObj(told.guide) ? told.guide : undefined
  section('Guide', guide ? [
    ...[guide.title, guide.description].filter(str).map((t, i) => i === 0 ? `**${t}**` : t).flatMap(t => [t, '']),
    ...(Array.isArray(guide.steps) ? guide.steps as Raw[] : []).map((s, i) => `${i + 1}. ${[s.title, s.instruction].filter(str).map((t, j) => j === 0 && str(s.instruction) ? `**${t}**` : t).join(': ')}`),
  ] : [])

  if (full) {
    // The notes, and every other text told about the scene, by its word.
    const notes = isObj(told.notes) ? Object.entries(told.notes) : []
    section('Notes', notes.flatMap(([k, v]) => str(v) && v.includes('\n') ? [`**${k}**:`, '', ...v.split('\n').filter(l => l.trim()).map(l => `- ${l.trim()}`), ''] : [`**${k}**: ${value(v)}`, '']).slice(0, -1))
    const KNOWN = ['version', 'objectives', 'guide', 'says', 'notes']
    section('Also told', Object.entries(told).filter(([k]) => !KNOWN.includes(k)).map(([k, v]) => `- ${k}: ${value(v)}`))
    section('Words without a description', [...missing].map(([of, ws]) => `- ${of === 'components' ? 'components without a label' : of === 'conditions' ? 'conditions' : `\`${of}\``}: ${[...ws].join(', ')}`))
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd() + '\n'
}
