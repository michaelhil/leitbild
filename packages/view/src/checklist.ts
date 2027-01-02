// A list of what has to be so, for every page that has something in hand: lines in their order. A line that the machine itself knows all of is ticked for as
// long as it is so; every other is ticked by hand. Nobody sees it until they open it, and it keeps nobody from anything. It has two forms: joined, where each
// line has the keys that it asks for and how things stand, or separate, with lines and ticks alone. Plain DOM, as "Set up controls". It is given the lines, what
// moves a lever and what the variables are, and knows no machine.
import { type Data, type Named, isSo } from '@leitbild/scenario'
import loaderChecks from '../input/wheel-loader-checks.json' with { type: 'json' }
import loaderLines from '../input/wheel-loader-lines.json' with { type: 'json' }
import { type Helps, type InHand, type Keys, deviceOf, helpOf, keysOf } from './levers.ts'

/** A list by what it is called, and its lines in the order in which they have to come true. */
export type Listed = { readonly label: string; readonly lines: readonly string[] }
/** The lists that a component states of itself as a whole: each that is named for what it stands before ("before-running"). `called`: what it says of each. */
export const listsIn = (said: Iterable<{ readonly name: string; readonly called: string; readonly is: unknown }>): readonly Listed[] =>
  [...said].flatMap(({ name, called, is }) => (name.startsWith('before-') && Array.isArray(is) && is.length > 0 && is.every(one => typeof one === 'string') ? [{ label: called.split(',')[0]!, lines: is as readonly string[] }] : []))

/** Which lines ask for a lever, under the word for it: a set for a kind of thing, as keys are, with a lever where those have a key. */
export const LINES: readonly Keys[] = [keysOf(loaderLines as unknown as Parameters<typeof keysOf>[0])]
/** The levers that a line asks for. */
export const wordsOf = (line: string, ofs: readonly string[], sets = LINES): readonly string[] => sets.filter(set => set.for?.some(of => ofs.includes(of)) === true).flatMap(({ works }) => Object.keys(works).filter(word => works[word]!.includes(line)))

/** What a machine knows of its lines, for a kind of thing. `ticks`: all that a line says, by the variable; `shows`: what stands beside one that says more. */
export type Checks = { readonly for: readonly string[]; readonly ticks: Named<Named<Named<Data>>>; readonly shows: Named<readonly string[]> }
export const CHECKS: readonly Checks[] = [loaderChecks].map(({ parameters: { for: only, ticks, shows } }) => ({ for: only.is, ticks: ticks.is, shows: shows.is }))
/** How a variable stands now: what it is called, what it is, and that in words. */
export type Stand = { readonly called: string; readonly is: Data | undefined; readonly says: string }
/** What is known of a line now. `isSo`: whether all that it says holds; null: that is not known, and only a hand ticks it. */
export type LineStands = { readonly isSo: boolean | null; readonly says: readonly string[] }
/** What the machine in hand knows of a line. `reads`: how a variable stands; nothing where it has none of that name. */
export const standsOf = (line: string, ofs: readonly string[], reads: (variable: string) => Stand | undefined, sets = CHECKS): LineStands => {
  const here = sets.filter(set => set.for.some(of => ofs.includes(of))), ticks = here.flatMap(set => Object.entries(set.ticks[line] ?? {})).map(([variable, said]) => ({ said, stand: reads(variable) }))
  const are = ticks.map(({ said, stand }) => isSo(stand?.is, said)), all = [...ticks.map(({ stand }) => stand), ...here.flatMap(set => set.shows[line] ?? []).map(reads)]
  return { isSo: are.length === 0 || are.includes(null) ? null : !are.includes(false), says: all.flatMap(stand => (stand === undefined || (stand.is ?? null) === null ? [] : [`${stand.called}: ${typeof stand.is === 'number' ? stand.says.replaceAll(' ', '\u00a0') : stand.says}`])) }
}

/** One key of a line. `called`: what is written on it; `does`: what it does. It is held for as long as `moves` has said 1 and not yet 0. */
export type ListKey = { readonly called: string; readonly does: string; readonly moves: (far: 0 | 1) => void }
/** The keys that work these levers of what is in hand, of the keyboard or of a controller. `leverOf`: the word for a lever, where the hand does not say it. */
export const keysOfLine = (words: readonly string[], hand: InHand, sets: readonly Keys[], isPad: boolean, moves: (one: Helps, far: 0 | 1) => void, leverOf: (one: Helps) => string = one => one.lever): readonly ListKey[] => {
  const all = words.length === 0 ? [] : helpOf(hand, undefined, sets)
  return words.flatMap(word => all.filter(one => leverOf(one) === word).flatMap(one => {
    const at = one.controls.findIndex(control => (deviceOf(control) !== 'keyboard') === isPad)
    return at < 0 ? [] : [{ called: one.called[at]!, does: one.does, moves: (far: 0 | 1) => { moves(one, far) } }]
  }))
}

export type ChecklistIs = {
  readonly page: Window
  readonly lists: readonly Listed[]
  /** The keys of a line now; none: what is in hand has nothing for it. */
  readonly keys: (line: string) => readonly ListKey[]
  /** What is known of a line now; left out: nothing is, and every line is ticked by hand. */
  readonly knows?: (line: string) => LineStands
  /** It was opened, closed or has the other form. */
  readonly changed?: () => void
}
export type Checklist = {
  readonly at: HTMLElement
  readonly isOpen: () => boolean; readonly isJoined: () => boolean
  readonly opens: (on: boolean) => void
  /** Something may have another key now. */
  readonly draws: () => void
  /** The variables may be others now. It draws nothing anew, so a key that is held stays held. */
  readonly stands: () => void
  readonly stops: () => void
}
const FORM = 'list form', SEPARATE = 'separate'
const LOOK = `
.checklist { box-sizing: border-box; overflow: auto; overscroll-behavior: contain; padding: 10px 12px; border: 1px solid var(--edge, #ffffff2b); border-radius: 12px; background: var(--panel, #121c17e0); color: var(--text, #fff); font-size: 14px; line-height: 1.35; font-weight: 500; text-align: left; touch-action: pan-y; cursor: default; }
.checklist[hidden] { display: none; } .checklist header, .checklist footer { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px; } .checklist header { flex-wrap: nowrap; } .checklist header button { flex: none; } .checklist .named { flex: 1 1 0; min-width: 0; display: flex; flex-wrap: wrap; align-items: center; gap: 2px 10px; } .checklist strong { font-size: 15px; font-weight: 650; } .checklist select { max-width: 100%; text-overflow: ellipsis; } .checklist .quiet { color: var(--quiet, #ffffffb3); font-size: 13px; font-weight: 400; }
.checklist ol { list-style: none; margin: 6px 0; padding: 0; } .checklist li { display: flex; align-items: center; gap: 8px; border-radius: 7px; } .checklist li.next { outline: 2px solid var(--accent, #ffc94d); outline-offset: -2px; }
.checklist button, .checklist select { box-sizing: border-box; min-height: 28px; margin: 0; padding: 2px 8px; border: 1px solid var(--edge, #ffffff2b); border-radius: 6px; background: transparent; color: inherit; font: inherit; cursor: pointer; } .checklist option { color: #14201a; background: #fff; } .checklist :is(button, select):hover { border-color: currentColor; } .checklist :focus-visible { outline: 2px solid currentColor; outline-offset: -2px; }
.checklist .said { flex: 1 1 0; min-width: 0; } .checklist .stand { display: block; padding: 0 6px 3px 32px; font-variant-numeric: tabular-nums; } .checklist .stand[hidden] { display: none; }
.checklist .line { width: 100%; display: grid; grid-template-columns: 18px minmax(0, 1fr); align-items: center; gap: 8px; padding: 3px 6px; border: 0; text-align: left; white-space: normal; } .checklist .line i { box-sizing: border-box; display: grid; place-items: center; width: 18px; height: 18px; border: 1.5px solid currentColor; border-radius: 5px; font: 700 12px/1 system-ui, sans-serif; }
.checklist .line[aria-checked=true] span { opacity: .65; } .checklist .line[aria-checked=true] i { border-color: #2f9e6e; background: #2f9e6e; color: #fff; } .checklist .line[aria-readonly=true] { cursor: default; } .checklist .line[aria-readonly=true] i { border-style: dashed; } .checklist .line[aria-readonly=true][aria-checked=true] i { background: transparent; color: #3fb883; border-color: currentColor; }
.checklist .keys { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 3px; max-width: 46%; padding-right: 4px; } .checklist .keys button { min-width: 24px; min-height: 24px; padding: 1px 6px; border-color: var(--accent, #ffc94d); color: var(--key, var(--accent, #ffc94d)); font-size: 12px; font-weight: 600; touch-action: none; } .checklist .keys button.down { background: var(--accent, #ffc94d); color: var(--panel, #121c17); }
@media (pointer: coarse) { .checklist :is(button, select), .checklist .keys button { min-width: 44px; min-height: 44px; } }`

const NOTHING: LineStands = { isSo: null, says: [] }
/** Makes it, closed. The page lays `at` where it wants it. */
export const createChecklist = ({ page, lists, keys, knows = () => NOTHING, changed }: ChecklistIs): Checklist => {
  const { document } = page
  const h = <K extends keyof HTMLElementTagNameMap>(tag: K, more: Partial<HTMLElementTagNameMap[K]> = {}, ...kids: readonly (Node | string)[]): HTMLElementTagNameMap[K] => { const one = Object.assign(document.createElement(tag), more); one.append(...kids); return one }
  const button = (text: string, press: () => void, more: Partial<HTMLButtonElement> = {}): HTMLButtonElement => h('button', { type: 'button', textContent: text, onclick: press, ...more })
  // A browser that keeps nothing has the form for as long as the page is open.
  const wasJoined = (): boolean => { try { return page.localStorage.getItem(FORM) !== SEPARATE } catch { return true } }
  let isOpen = false, isJoined = wasJoined(), n = 0, shape = '', stands = (): void => undefined
  const ticked = new Set<string>(), held = new Set<() => void>(), body = h('div'), at = h('section', { className: 'checklist', hidden: true }, h('style', {}, LOOK), body)
  // A line that is clicked does not take the keyboard from what is in hand.
  at.addEventListener('mousedown', event => { if ((event.target as Element).closest('select') === null) event.preventDefault() })
  const idOf = (line: string): string => `${lists[n]!.label}\n${line}`
  const letsGo = (): void => { for (const ends of [...held]) ends() }

  const keyOf = ({ called, does, moves }: ListKey): HTMLButtonElement => {
    const made = button(called, () => undefined, { title: does }), ends = (): void => { if (held.delete(ends)) made.classList.remove('down'), moves(0) }
    const begins = (): void => { if (held.has(ends)) return; held.add(ends), made.classList.add('down'), moves(1) }
    made.setAttribute('aria-label', `${does}: ${called}`)
    made.onpointerdown = event => { if (event.button === 0) made.setPointerCapture(event.pointerId), begins() }
    made.onpointerup = made.onpointercancel = made.onlostpointercapture = made.onblur = ends
    made.onkeydown = event => { if (event.code === 'Enter') { event.preventDefault(); if (!event.repeat) begins() } }
    made.onkeyup = event => { if (event.code === 'Enter') ends() }
    return made
  }
  const named = <E extends HTMLElement>(one: E, name: string): E => { one.dataset.at = name; return one }
  /** What has the focus keeps it while `does` puts something else in its place. */
  const keepsFocus = (does: () => void): void => {
    const had = body.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.at : undefined; does()
    if (had !== undefined) [...body.querySelectorAll<HTMLElement>('[data-at]')].find(one => one.dataset.at === had)?.focus({ preventScroll: true })
  }
  const draws = (force = false): void => {
    if (!isOpen) return
    const { label, lines } = lists[n]!, each = lines.map(line => ({ line, its: keys(line) })), canJoin = each.some(({ its }) => its.length > 0), now = JSON.stringify([n, isJoined, each.map(({ its }) => its.map(({ called, does }) => [called, does]))])
    if (!force && now === shape) return
    shape = now, letsGo()
    const which: HTMLSelectElement = named(h('select', { onchange: () => { n = Number(which.value), draws(true), changed?.() } }, ...lists.map((one, place) => h('option', { value: String(place), selected: place === n }, one.label))), 'which')
    which.setAttribute('aria-label', 'Which list')
    const rows = each.map(({ line, its }) => {
      const mark = h('i'), stand = h('small', { className: 'stand quiet' }), tick = named(h('button', { type: 'button', className: 'line', onclick: () => { if (knows(line).isSo === null && !ticked.delete(idOf(line))) ticked.add(idOf(line)); stands() } }, mark, h('span', {}, line)), `line ${line}`)
      tick.setAttribute('role', 'checkbox')
      return { line, mark, stand, tick, at: h('li', {}, h('div', { className: 'said' }, tick, stand), ...(isJoined && its.length > 0 ? [h('span', { className: 'keys' }, ...its.map(keyOf))] : [])) }
    })
    // Where no line has a key there is only one form.
    const other = canJoin ? [named(button(isJoined ? 'Separate' : 'Joined', () => { joins(!isJoined) }, { title: isJoined ? 'Lines and ticks alone, beside the controls' : 'Each line with the keys it asks for' }), 'form')] : []
    const closes = button('×', () => { opens(false) }, { title: 'Close the list' }), count = h('span', { className: 'quiet' }), foot = h('footer', { className: 'quiet' })
    closes.setAttribute('aria-label', 'Close the list')
    let stood = ''
    stands = () => {
      const known = rows.map(({ line }) => knows(line)), are = rows.map(({ line }, place) => known[place]!.isSo ?? ticked.has(idOf(line))), next = JSON.stringify([known, are])
      if (next === stood) return
      stood = next
      for (const [place, { mark, stand, tick, at }] of rows.entries()) {
        const { isSo: byItself, says } = known[place]!, is = are[place]!, text = [...(byItself === null ? [] : [is ? 'Ticked by itself' : 'Ticks by itself']), ...(isJoined && canJoin ? says : [])].join(' · ')
        mark.textContent = is ? '✓' : '', stand.textContent = text, stand.hidden = text === '', tick.title = byItself === null ? '' : 'The machine shows whether this is so. No hand ticks it.'
        tick.setAttribute('aria-checked', String(is)), tick.setAttribute('aria-readonly', String(byItself !== null)), at.className = place === are.indexOf(false) ? 'next' : ''
      }
      const done = are.filter(is => is).length, isSome = known.some(({ isSo }) => isSo !== null), has = lines.some(line => ticked.has(idOf(line)))
      const clears = (): void => { for (const line of lines) ticked.delete(idOf(line)); stands() }
      count.textContent = done === lines.length ? `All ${lines.length} done` : `${done} of ${lines.length} done`
      const told = isSome ? 'You tick it by hand, but for what the machine shows. Only you see it. It stops nothing.' : 'You tick it by hand, and only you see it. It stops nothing.', isFoot = `${told} ${has}`
      if (foot.dataset.is !== isFoot) foot.dataset.is = isFoot, foot.replaceChildren(h('span', {}, told), ...(has ? [named(button('Clear the ticks', clears, isSome ? { title: 'Those you made by hand' } : {}), 'clear')] : []))
    }
    stands()
    keepsFocus(() => { body.replaceChildren(h('header', {}, h('div', { className: 'named' }, h('strong', {}, lists.length === 1 ? label : which), count), ...other, named(closes, 'close')), h('ol', {}, ...rows.map(({ at }) => at)), foot) })
    at.setAttribute('aria-label', label)
  }
  const joins = (on: boolean): void => { isJoined = on; try { if (on) page.localStorage.removeItem(FORM); else page.localStorage.setItem(FORM, SEPARATE) } catch { /* It holds while this page is open. */ } draws(true), changed?.() }
  const opens = (on: boolean): void => { if (on === isOpen) return; isOpen = on, at.hidden = !on, letsGo(); if (on) draws(true); changed?.() }
  return {
    at, isOpen: () => isOpen, opens, draws: () => { draws(), stands() }, stands: () => { if (isOpen) stands() }, stops: () => { letsGo(), at.remove() },
    isJoined: () => isJoined && lists[n]!.lines.some(line => keys(line).length > 0),
  }
}
