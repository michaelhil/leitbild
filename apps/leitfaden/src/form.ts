// What may stand in a piece. One table of words: `describe` prints it, and `read` holds a piece to it. A piece is a scenario; Leitfaden plays
// the part of it that a page can play: films, pictures, addresses, and the guides that lead through them. What it cannot play it refuses by
// name and never leaves out silently.
import { type Film, begins, names, spanOf, type Span, stretchOf } from './film.ts'

export const FORMAT = 'scenario/1'
type Words = Readonly<Record<string, string>>
export const WORDS = {
  arranged: {
    format: `Always "${FORMAT}".`, id: 'Its address. Left out: the first sending gives it one and writes it here.', label: 'Its name, for people.',
    language: 'The language of its texts: "en" (left out) or "nb".', conditions: 'Place, day and weather. Leitfaden has none: {} or left out.',
    parts: 'The things: films and pictures, each under a name of its own.', guides: 'How a person is led: one or several, each under a name.',
  },
  film: { film: 'The name the film has in the film kit.' },
  picture: { picture: 'A file beside the piece: PNG, JPEG or WebP.', label: 'What it shows, for somebody who cannot see it.' },
  guide: {
    label: 'Its name in the menu.', when: '"start": it opens at the beginning. Left out: it stands in the menu.', steps: 'The steps, in order.',
    layout: 'The rows of the page, one text for each, such as "menu main main side". A name written twice is twice as wide. main, card and menu have a meaning; other names are free.',
  },
  step: {
    label: 'What to do, or the question. Large on the card, and in the list.', say: 'A sentence or two. **Bold**, *italic*, [links](https://...) and lists.',
    show: 'What is on the screen from now on: "film", "film.quarry", a picture, an https address, a list of them, or {"side": ...} for an area.',
    answers: 'What the person can choose, or what appears while the film runs.',
    id: 'A name. Only needed if something leads to this step.',
  },
  answer: {
    text: 'A button with this text. With `when`: a label that is there only for as long as it is so.', when: 'Where the film stands: {"film": "quarry"}. Alone: what it says or shows appears by itself and goes by itself.',
    at: 'Where on the picture: [from the left, from the top], as parts of the whole.', say: 'What is then said.', show: 'What is then shown. Closing it leads back to where one was.',
    go: 'Where one goes on, without coming back: a step, a guide, "film.quarry", "again", "end".', right: 'true: it is a right answer.',
  },
} satisfies Record<string, Words>
/** Words of the form that other programs play, and why Leitfaden does not. */
const ELSEWHERE: Words = {
  roles: 'roles need a product with several desks', events: 'events need a running world', varies: 'options come with a later step', role: 'roles need a product with several desks',
  until: 'a step ends with the film it shows; to end earlier, show less of it', do: 'only a product can act', demo: 'only a product can act', hints: 'help belongs to steps that somebody does in a product', for: 'a time to hold belongs to readings of a product',
}
/** Sites that may stand inside a piece. Any other address opens in a tab of its own. */
const INSIDE = ['https://synergon.mightwork.ai/wiki/']

export type Shown = { readonly area: string } & (
  | { readonly kind: 'film'; readonly part: string; readonly from: number; readonly to: number }
  | { readonly kind: 'picture'; readonly file: string; readonly label: string }
  | { readonly kind: 'page'; readonly url: string; readonly inside: boolean })
export type Go = { readonly to: 'step'; readonly step: number } | { readonly to: 'guide'; readonly guide: string }
  | { readonly to: 'film'; readonly step: number; readonly part: string; readonly at: number } | { readonly to: 'again' } | { readonly to: 'end' }
export interface While extends Span { readonly part: string }
export interface Answer { readonly text?: string; readonly while?: While; readonly at?: readonly [number, number]; readonly say?: string; readonly shows?: ReadonlyArray<Shown>; readonly go?: Go; readonly right?: boolean }
export interface Step { readonly id: string; readonly label: string; readonly say?: string; readonly shows?: ReadonlyArray<Shown>; readonly answers: ReadonlyArray<Answer> }
export interface Guide { readonly id: string; readonly label: string; readonly start: boolean; readonly layout: ReadonlyArray<ReadonlyArray<string>>; readonly steps: ReadonlyArray<Step> }
export interface Piece { readonly id?: string; readonly label: string; readonly language: string; readonly films: Readonly<Record<string, Film>>; readonly guides: ReadonlyArray<Guide> }

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const isText = (v: unknown): v is string => typeof v === 'string' && v.trim() !== ''
export const NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
export const LANGUAGES = ['en', 'nb']

/** What looks like a key in an address. A scene's own names (`scene=`, `surface=`) do not. */
const KEY = /[#?&;](?:edit|k|auth|pass|pwd|[\w-]*(?:token|key|secret|password))=/i
/** An address that a piece may lead to, or why not. */
export const address = (text: string): URL | string => {
  let url: URL
  try { url = new URL(text) } catch { return `"${text}" is no address` }
  if (url.protocol !== 'https:') return `"${text}" is no secure address; it must begin with https://`
  if (url.username || url.password) return `"${text}" holds a name or a password`
  if (KEY.test(text)) return `the address on ${url.host} holds a key; give the link without it`
  return url
}
/** The links in a text. */
export const links = (say: string): string[] => [...say.matchAll(/\[[^\]]+\]\(([^)\s]+)\)/g)].map(m => m[1]!)

/** Reads a piece. `films` holds the records of the films it names. With a fault there is no piece; a doubt is for the author to look at. */
export const read = (raw: unknown, films: Readonly<Record<string, Film>>): { readonly piece?: Piece; readonly faults: string[]; readonly doubts: string[] } => {
  const faults: string[] = [], doubts: string[] = []
  const words = (o: Record<string, unknown>, table: Words, at: string) => {
    for (const k of Object.keys(o)) if (!(k in table)) faults.push(`${at}.${k}: ${ELSEWHERE[k] ? `Leitfaden does not play this: ${ELSEWHERE[k]}` : `there is no such word; there are ${Object.keys(table).join(', ')}`}`)
  }
  const text = (o: Record<string, unknown>, k: string, at: string, needed = false): string | undefined => {
    if (o[k] === undefined) { if (needed) faults.push(`${at}.${k}: is missing`); return undefined }
    if (!isText(o[k])) { faults.push(`${at}.${k}: must be a text`); return undefined }
    if (/\{[a-z][\w.-]*\}/.test(o[k])) faults.push(`${at}.${k}: a reading in braces is only known inside a product`)
    if (/https?:/i.test(o[k]) && KEY.test(o[k])) faults.push(`${at}.${k}: an address in it holds a key; give the link without it`)
    if (k === 'say') for (const l of links(o[k])) { const a = address(l); if (typeof a === 'string') faults.push(`${at}.${k}: ${a}`) }
    return o[k]
  }
  if (!isRecord(raw) || !isRecord(raw.arranged)) return { faults: ['the file must hold {"arranged": {...}, "told": {...}}'], doubts }
  const top = raw.arranged
  for (const k of Object.keys(raw)) if (!['arranged', 'told'].includes(k)) faults.push(`${k}: there is no such word; there are arranged, told`)
  words(top, WORDS.arranged, 'arranged')
  if (top.format !== FORMAT) faults.push(`arranged.format: must be "${FORMAT}"`)
  const label = text(top, 'label', 'arranged', true) ?? '', language = (top.language ?? 'en') as string
  if (!LANGUAGES.includes(language)) faults.push(`arranged.language: is ${JSON.stringify(language)}; there are ${LANGUAGES.join(', ')}`)
  if (top.conditions !== undefined && !(isRecord(top.conditions) && !Object.keys(top.conditions).length)) faults.push('arranged.conditions: Leitfaden has no place and no weather; leave them out')
  const notes = isRecord(raw.told) && isRecord(raw.told.notes) ? raw.told.notes : {}
  for (const k of ['brief', 'history', 'open']) if (!isText(notes[k])) doubts.push(`told.notes.${k}: is missing; the next agent will want ${k === 'brief' ? 'to know for whom it is and what they can do afterwards' : k === 'history' ? 'to know how it came about' : 'to know what is not done or not tried'}`)

  // The things.
  const parts = isRecord(top.parts) ? top.parts : {}, mine: Record<string, Film> = {}, pictures: Record<string, { file: string; label: string }> = {}
  if (top.parts !== undefined && !isRecord(top.parts)) faults.push('arranged.parts: must be {name: thing}')
  for (const [id, part] of Object.entries(parts)) {
    const at = `arranged.parts.${id}`
    if (!NAME.test(id)) faults.push(`${at}: a name has small letters, digits and hyphens`)
    if (!isRecord(part) || !isRecord(part.set)) { faults.push(`${at}: must be {"is": ..., "set": {...}}`); continue }
    for (const k of Object.keys(part)) if (!['is', 'set'].includes(k)) faults.push(`${at}.${k}: there is no such word; there are is, set`)
    if (part.is === 'film') {
      words(part.set, WORDS.film, `${at}.set`)
      const name = part.set.film, film = isText(name) ? films[name] : undefined
      if (film) mine[id] = film; else faults.push(`${at}.set.film: there is no film ${JSON.stringify(name)} with a record`)
    } else if (part.is === 'picture') {
      words(part.set, WORDS.picture, `${at}.set`)
      const file = text(part.set, 'picture', `${at}.set`, true), says = text(part.set, 'label', `${at}.set`, true)
      if (file && !/^[a-z0-9][a-z0-9._-]*\.(?:png|jpe?g|webp)$/.test(file)) faults.push(`${at}.set.picture: ${file} must be a PNG, JPEG or WebP beside the piece, in small letters`)
      if (file && says) pictures[id] = { file, label: says }
    } else faults.push(`${at}.is: Leitfaden plays "film" and "picture"; for ${JSON.stringify(part.is)} let a step show the address of its scenario`)
  }

  const shows = (v: unknown, at: string, areas: Set<string>): Shown[] | undefined => {
    if (v === undefined) return undefined
    const out: Shown[] = [], placed = isRecord(v) ? Object.entries(v) : [['main', v] as [string, unknown]]
    for (const [area, what] of placed) {
      if (!areas.has(area)) faults.push(`${at}: the layout has no area "${area}"; it has ${[...areas].join(', ')}`)
      else if (area === 'card' || area === 'menu') faults.push(`${at}: "${area}" is filled by the page itself; show things in another area`)
      for (const x of Array.isArray(what) ? what : [what]) {
        if (!isText(x)) { faults.push(`${at}: must name what to show`); continue }
        if (/^[a-z]+:/i.test(x)) { const a = address(x); if (typeof a === 'string') faults.push(`${at}: ${a}`); else out.push({ area, kind: 'page', url: a.href, inside: INSIDE.some(i => a.href.startsWith(i)) }); continue }
        const dot = x.indexOf('.'), part = dot < 0 ? x : x.slice(0, dot), name = dot < 0 ? undefined : x.slice(dot + 1), film = mine[part], picture = pictures[part]
        if (picture && name === undefined) out.push({ area, kind: 'picture', ...picture })
        else if (film) {
          const span = name === undefined ? { from: 0, to: film.seconds } : spanOf(film, name)
          if (span) out.push({ area, kind: 'film', part, ...span }); else faults.push(`${at}: the film has no "${name}"; it has ${names(film).join(', ')}`)
        } else faults.push(`${at}: there is nothing called "${x}"; there are ${[...Object.keys(mine), ...Object.keys(pictures)].join(', ') || 'no things'}`)
      }
    }
    for (const s of out) if (s.kind === 'film' && out.some(o => o.kind !== 'film' && o.area === s.area)) { faults.push(`${at}: a film and something else in the area "${s.area}"; give one of them another area`); break }
    if (new Set(out.filter(s => s.kind === 'film').map(s => s.area)).size > 1) faults.push(`${at}: one film at a time, in one area`)
    return out
  }
  const whilst = (v: unknown, at: string): While | undefined => {
    if (v === undefined) return undefined
    const all = isRecord(v) ? Object.entries(v) : [], [one] = all
    if (all.length !== 1 || !mine[one![0]] || !isText(one![1])) { faults.push(`${at}: Leitfaden can only see where a film stands, such as {"${Object.keys(mine)[0] ?? 'film'}": "opening to quarry"}`); return undefined }
    const span = stretchOf(mine[one![0]]!, one![1])
    if (typeof span === 'string') { faults.push(`${at}: ${span}`); return undefined }
    return { part: one![0], ...span }
  }

  // The guides.
  const guides: Guide[] = [], all = isRecord(top.guides) ? Object.entries(top.guides) : []
  if (!all.length) faults.push('arranged.guides: is missing; a piece needs at least one')
  for (const [id, g] of all) {
    const at = `arranged.guides.${id}`
    if (!NAME.test(id) || id === 'again' || id === 'end') faults.push(`${at}: a name has small letters, digits and hyphens, and is not again or end`)
    if (!isRecord(g)) { faults.push(`${at}: must be {...}`); continue }
    words(g, WORDS.guide, at)
    const name = text(g, 'label', at, true) ?? ''
    if (g.when !== undefined && g.when !== 'start') faults.push(`${at}.when: is "start" or left out`)
    const layout = Array.isArray(g.layout) && g.layout.every(isText) && g.layout.length ? g.layout.map(r => r.trim().split(/\s+/)) : [['main'], ['card']]
    if (g.layout !== undefined && !(Array.isArray(g.layout) && g.layout.length && g.layout.every(isText))) faults.push(`${at}.layout: must be a list of rows, such as ["menu main main", "menu card card"]`)
    const wrong = crooked(layout); if (wrong) faults.push(`${at}.layout: ${wrong}`)
    const areas = new Set(layout.flat()), rawSteps = Array.isArray(g.steps) ? g.steps : []
    if (!areas.has('card')) faults.push(`${at}.layout: has no area "card"; what is said and asked stands there`)
    if (!rawSteps.length) faults.push(`${at}.steps: is empty`)
    const ids = rawSteps.map((s, i) => isRecord(s) && isText(s.id) ? s.id : String(i + 1)), firstShow: { area: string; part: string }[][] = []
    const read = rawSteps.map((s, i): { step: Step; goes: (unknown)[] } | undefined => {
      const here = `${at}.steps.${ids[i]}`
      if (!isRecord(s)) { faults.push(`${here}: must be {...}`); return undefined }
      words(s, WORDS.step, here)
      if (s.id !== undefined && (!isText(s.id) || !NAME.test(s.id) || ['again', 'end'].includes(s.id) || /^\d+$/.test(s.id))) faults.push(`${here}.id: a name has small letters, digits and hyphens, is no number, and is not again or end`)
      if (ids.indexOf(ids[i]!) !== i || (isRecord(top.guides) && ids[i]! in top.guides)) faults.push(`${here}.id: this name is used twice`)
      const shown = shows(s.show, `${here}.show`, areas), films_ = (shown ?? []).filter(x => x.kind === 'film')
      firstShow[i] = films_.map(f => ({ area: f.area, part: f.part }))
      const list = s.answers === undefined ? [] : Array.isArray(s.answers) ? s.answers : (faults.push(`${here}.answers: must be a list`), [])
      const goes: unknown[] = []
      const answers = list.map((a, k): Answer => {
        const there = `${here}.answers.${k + 1}`
        if (!isRecord(a)) { faults.push(`${there}: must be {...}`); goes.push(undefined); return {} }
        words(a, WORDS.answer, there); goes.push(a.go)
        const w = whilst(a.when, `${there}.when`), shown_ = shows(a.show, `${there}.show`, areas), said = text(a, 'say', there), button = text(a, 'text', there), place = a.at
        const spot = Array.isArray(place) && place.length === 2 && place.every(n => typeof n === 'number' && n >= 0 && n <= 1)
        if (place !== undefined && !spot) faults.push(`${there}.at: must be two numbers from 0 to 1, from the left and from the top`)
        if (place !== undefined && a.when === undefined) faults.push(`${there}.at: only something with \`when\` stands on the picture`)
        if (button === undefined && a.when === undefined) faults.push(`${there}: needs a \`text\`, a \`when\` or both`)
        if (said === undefined && shown_ === undefined && a.go === undefined && a.right === undefined && button === undefined) faults.push(`${there}: does nothing; it needs \`say\`, \`show\` or \`go\``)
        if (w && button !== undefined && said === undefined && shown_ === undefined && a.go === undefined) faults.push(`${there}: a label that does nothing; it needs \`say\`, \`show\` or \`go\``)
        if (w && !films_.some(f => f.part === w.part && w.from < f.to && w.to > f.from)) faults.push(`${there}.when: this step does not show that part of the film, so it never becomes so`)
        if (w && button === undefined && a.go !== undefined) faults.push(`${there}.go: nobody is led away without pressing; give it a \`text\``)
        if (films_.length && a.right !== undefined) faults.push(`${there}.right: a question comes only when the film stands still; put it in the next step`)
        if (a.right !== undefined && typeof a.right !== 'boolean') faults.push(`${there}.right: is true or false`)
        if (w && button === undefined && shown_?.some(x => x.kind === 'film' || films_.some(f => f.area === x.area))) faults.push(`${there}.show: something that appears by itself must not cover the film; give it another area`)
        if (w && button !== undefined && w.to - w.from < 10) doubts.push(`${there}: this label stays for ${(w.to - w.from).toFixed(0)} seconds; ten at least, better hang it on a chapter`)
        if (a.show !== undefined && a.go !== undefined) faults.push(`${there}: \`show\` comes back and \`go\` does not; one of them`)
        if (!w && button !== undefined && films_.length) doubts.push(`${there}: a button beside a running film; a question is better in the next step`)
        return { ...(button !== undefined && { text: button }), ...(w && { while: w }), ...(spot && { at: place as [number, number] }), ...(said !== undefined && { say: said }), ...(shown_ && { shows: shown_ }), ...(a.right === true && { right: true }) }
      })
      return { step: { id: ids[i]!, label: text(s, 'label', here, true) ?? '', ...(isText(s.say) && { say: text(s, 'say', here) }), ...(shown && { shows: shown }), answers }, goes }
    })
    // Where the answers go: only now are all steps known.
    const go = (v: unknown, i: number, there: string): Go | undefined => {
      if (v === undefined) return undefined
      if (!isText(v)) { faults.push(`${there}: must be a text`); return undefined }
      if (v === 'again' || v === 'end') return { to: v }
      const step = ids.indexOf(v); if (step >= 0) return { to: 'step', step }
      if (isRecord(top.guides) && v in top.guides) return { to: 'guide', guide: v }
      const dot = v.indexOf('.'), part = dot < 0 ? v : v.slice(0, dot), film = mine[part]
      if (film) {
        const at_ = dot < 0 ? 0 : begins(film, v.slice(dot + 1)), own = firstShow[i]?.some(f => f.part === part) ? i : firstShow.findIndex(l => l?.some(f => f.part === part))
        if (at_ === undefined) { faults.push(`${there}: the film has no "${v.slice(dot + 1)}"; it has ${names(film).join(', ')}`); return undefined }
        if (own < 0) { faults.push(`${there}: no step of this guide shows "${part}"`); return undefined }
        return { to: 'film', step: own, part, at: at_ }
      }
      faults.push(`${there}: leads nowhere; there are the steps ${ids.filter(x => !/^\d+$/.test(x)).join(', ') || '(none has an id)'}, the guides ${Object.keys(top.guides as object).join(', ')}, the films, again and end`)
      return undefined
    }
    const steps = read.flatMap((r, i) => r ? [{ ...r.step, answers: r.step.answers.map((a, k) => { const to = go(r.goes[k], i, `${at}.steps.${ids[i]}.answers.${k + 1}.go`); return to ? { ...a, go: to } : a }) }] : [])
    guides.push({ id, label: name, start: g.when === 'start', layout, steps })
  }
  if (guides.filter(g => g.start).length > 1) faults.push('arranged.guides: only one of them opens at the start')
  if (top.id !== undefined && !isText(top.id)) faults.push('arranged.id: must be a text')
  return faults.length ? { faults, doubts } : { piece: { ...(isText(top.id) && { id: top.id }), label, language, films: mine, guides }, faults, doubts }
}

/** What is wrong with a layout: rows of different length, or an area that is no rectangle. */
export const crooked = (rows: ReadonlyArray<ReadonlyArray<string>>): string | undefined => {
  if (rows.some(r => r.length !== rows[0]!.length)) return 'every row needs as many names as the first'
  for (const area of new Set(rows.flat())) {
    if (!/^[a-z][a-z0-9-]*$/.test(area)) return `"${area}" is no name for an area`
    const cells = rows.flatMap((r, y) => r.flatMap((n, x) => n === area ? [[x, y] as const] : [])), xs = cells.map(c => c[0]), ys = cells.map(c => c[1])
    if ((Math.max(...xs) - Math.min(...xs) + 1) * (Math.max(...ys) - Math.min(...ys) + 1) !== cells.length) return `"${area}" is no rectangle`
  }
  return undefined
}
/** The rows as they stand when only some areas show something: a column or a row that nobody needs is left out. */
export const arrange = (rows: ReadonlyArray<ReadonlyArray<string>>, filled: ReadonlySet<string>): string[][] => {
  const turn = (m: string[][]) => m[0]!.map((_, x) => m.map(r => r[x]!))
  const slim = (m: string[][]) => { let i = 0; while (i < m.length && m.length > 1) { const rest = m.filter((_, k) => k !== i); if (m[i]!.some(a => !filled.has(a)) && m[i]!.every(a => !filled.has(a) || rest.some(r => r.includes(a)))) m = rest; else i++ } return m }
  return turn(slim(turn(slim(rows.map(r => [...r]))))).map(r => r.map(a => filled.has(a) ? a : '.'))
}
