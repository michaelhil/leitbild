// The course of a piece: which step, what is on the screen, what happens when somebody presses something or the film reaches a place. No
// drawing and no browser here, so that a robot can play a piece from beginning to end. What is shown is always worked out from where the
// film stands, never from what appeared before; so it is right after every jump.
import type { Answer, Guide, Piece, Shown, Step, While } from './form.ts'

type FilmShown = Extract<Shown, { kind: 'film' }>
/** Where the film stands: what it plays in this step, piece after piece. `order` grows whenever the page must jump to `t`. */
export interface FilmState { readonly spans: ReadonlyArray<FilmShown>; readonly i: number; readonly t: number; readonly order: number; readonly playing: boolean }
export type Ended = 'seen' | 'done' | 'not done'
export interface Button { readonly answer: number; readonly text: string; readonly state: 'open' | 'wrong' | 'right'; readonly opens?: string }
export interface View {
  readonly started: boolean
  readonly guide: string
  readonly menu: ReadonlyArray<{ readonly step: number; readonly label: string; readonly now: boolean; readonly ended?: Ended }>
  readonly label: string
  readonly say?: string
  /** What was said to the last choice, or what appears while the film is there. */
  readonly remarks: ReadonlyArray<string>
  /** Of a question: how the last choice was. */
  readonly verdict?: 'right' | 'wrong'
  readonly buttons: ReadonlyArray<Button>
  /** On the picture: labels to press, and words that only stand there. */
  readonly labels: ReadonlyArray<{ readonly answer: number; readonly text: string; readonly button: boolean; readonly at?: readonly [number, number]; readonly opens?: string }>
  /** What stands in each area, but for the film. */
  readonly shows: ReadonlyArray<Exclude<Shown, { kind: 'film' }>>
  readonly film?: { readonly area: string; readonly part: string; readonly state: FilmState }
  /** Something an answer showed is open; closing it leads back. */
  readonly aside: boolean
  /** Closing it lets the film go on. */
  readonly resumes: boolean
  /** The address that the open answer leads to in a tab of its own. */
  readonly opened?: string
  /** The step waits for "Go on". */
  readonly goOn: boolean
  readonly ended: boolean
  readonly others: ReadonlyArray<{ readonly guide: string; readonly label: string }>
}
export type Course = ReturnType<typeof course>

const within = (w: While, film: FilmState | undefined): boolean => {
  const span = film?.spans[film.i]
  return !!film && !!span && span.part === w.part && film.t >= w.from - 0.01 && film.t < w.to - 0.01
}
const tabs = (a: Answer): string | undefined => { const one = a.shows?.length === 1 ? a.shows[0]! : undefined; return one?.kind === 'page' && !one.inside ? one.url : undefined }
const isFilm = (s: Shown): s is FilmShown => s.kind === 'film'
/** Seconds of all spans together, and the place in them. */
export const lengthOf = (f: FilmState): number => f.spans.reduce((n, s) => n + s.to - s.from, 0)
export const placeIn = (f: FilmState): number => f.spans.slice(0, f.i).reduce((n, s) => n + s.to - s.from, 0) + Math.max(0, f.t - f.spans[f.i]!.from)

export const course = (piece: Piece, random: () => number = Math.random, wanted?: string) => {
  let guide: Guide = piece.guides.find(g => g.id === wanted) ?? piece.guides.find(g => g.start) ?? piece.guides[0]!
  let step = 0, started = false, ended = false, order = 0
  let film: FilmState | undefined, aside: { readonly answer: Answer; readonly back?: FilmState; readonly films: boolean; readonly resumes: boolean } | undefined
  let pressed: number[] = [], line: number[] = [], remark: string | undefined, waits: Ended | undefined, verdict: 'right' | 'wrong' | undefined
  const over = new Map<string, Ended>(), now = (): Step => guide.steps[step]!, key = (i = step) => `${guide.id}/${guide.steps[i]!.id}`

  const filmOf = (shows: ReadonlyArray<Shown>, playing: boolean): FilmState | undefined => {
    const spans = shows.filter(isFilm); if (!spans.length) return undefined
    const last = spans.length - 1
    return playing ? { spans, i: 0, t: spans[0]!.from, order: ++order, playing: true } : { spans, i: last, t: spans[last]!.to, order: ++order, playing: false }
  }
  const same = (a: FilmState | undefined, shows: ReadonlyArray<Shown>) => { const spans = shows.filter(isFilm); return !!a && a.spans.length === spans.length && a.spans.every((s, i) => s === spans[i]) }
  /** What earlier steps left on the screen: the newest step that shows something says all of it. */
  const standing = (i: number): ReadonlyArray<Shown> => guide.steps.slice(0, i + 1).findLast(s => s.shows)?.shows ?? []

  const begin = (i: number) => {
    step = i; ended = false; aside = undefined; pressed = []; remark = undefined; waits = undefined; verdict = undefined
    const s = now(), asks = s.answers.some(a => a.right)
    line = s.answers.flatMap((a, k) => a.text !== undefined && !a.while ? [k] : [])
    if (asks) for (let k = line.length - 1; k > 0; k--) { const j = Math.floor(random() * (k + 1)); [line[k], line[j]] = [line[j]!, line[k]!] }
    if (s.shows) film = filmOf(s.shows, true)
    else if (same(film, standing(i))) film = { ...film!, playing: false }
    else film = filmOf(standing(i), false)
  }
  const mark = (how: Ended) => { if (over.get(key()) !== 'done') over.set(key(), how) }
  const next = () => { if (step + 1 < guide.steps.length) begin(step + 1); else { ended = true; aside = undefined; if (film) film = { ...film, playing: false } } }
  /** The step is over. If something was said to it, or a question answered, that is read first. */
  const finish = (how: Ended) => { if (remark !== undefined || verdict) waits = how; else { mark(how); next() } }
  const open = (id: string) => { const g = piece.guides.find(x => x.id === id); if (g) { guide = g; film = undefined; begin(0) } }

  /** Goes where an answer leads. What was said to it goes along, to be read there. */
  const follow = (a: Answer) => {
    const go = a.go!, said = a.say, how: Ended = now().answers.some(x => x.right) && !a.right ? 'not done' : 'done'
    if (go.to === 'again') begin(step)
    else if (go.to === 'end') { mark(how); step = guide.steps.length - 1; ended = true; aside = undefined; if (film) film = { ...film, playing: false } }
    else if (go.to === 'guide') { mark(how); open(go.guide) }
    else if (go.to === 'step') { mark(how); begin(go.step) }
    else {
      if (go.step !== step) { mark(how); begin(go.step) }
      else if (aside?.films) film = aside.back
      aside = undefined
      const i = film!.spans.findIndex(s => s.part === go.part && go.at >= s.from - 0.01 && go.at < s.to)
      if (i >= 0) film = { ...film!, i, t: go.at, order: ++order, playing: true }
      else { const span = now().shows!.filter(isFilm).find(s => s.part === go.part)!; film = { spans: [{ ...span, from: go.at, to: piece.films[go.part]!.seconds }], i: 0, t: go.at, order: ++order, playing: true } }
    }
    remark = said
  }
  const show = (a: Answer) => {
    const films = (a.shows ?? []).some(isFilm), back = film
    aside = { answer: a, films, resumes: !!a.while, ...(back && { back }) }
    film = films ? filmOf(a.shows!, true) : film && { ...film, playing: false }
  }
  const close = () => {
    if (!aside) return
    const { answer, back, films, resumes } = aside; aside = undefined; remark = undefined
    film = films ? back && { ...back, playing: resumes || back.playing, order: ++order } : film && { ...film, playing: resumes || (back?.playing ?? false) }
    if (answer.right) finish('done')
  }
  /** The film has come to `t`: at its end the next piece of it follows, or the next step. */
  const reach = () => {
    const f = film!, s = now()
    if (f.t < f.spans[f.i]!.to - 0.04) return
    if (f.i + 1 < f.spans.length) { film = { ...f, i: f.i + 1, t: f.spans[f.i + 1]!.from, order: ++order }; return }
    if (aside?.films) { close(); return }
    film = { ...f, playing: false }
    if (s.shows?.some(isFilm)) { mark('seen'); next() }
  }

  begin(0)
  return {
    start: () => { started = true },
    /** The film has come to this second by playing. */
    tick: (t: number) => { if (film && !ended && film.playing) { film = { ...film, t }; reach() } },
    /** Somebody moved the film: a place in all that this step plays. */
    seek: (place: number) => {
      if (!film || ended) return
      let i = 0, rest = Math.max(0, Math.min(place, lengthOf(film) - 0.1))
      while (i < film.spans.length - 1 && rest >= film.spans[i]!.to - film.spans[i]!.from) { rest -= film.spans[i]!.to - film.spans[i]!.from; i++ }
      film = { ...film, i, t: film.spans[i]!.from + rest, order: ++order }
    },
    /** Playing on closes what a label showed. */
    play: (playing: boolean) => { if (!film || ended) return; if (playing && aside && !aside.films) close(); if (film) film = { ...film, playing } },
    press: (k: number) => {
      const a = now().answers[k]; if (!a || ended || waits || a.text === undefined) return
      if (a.while) {
        if (aside || !within(a.while, film)) return
        remark = a.say; if (a.go) follow(a); else show(a)
        return
      }
      const asks = now().answers.some(x => x.right)
      if (pressed.includes(k) && asks) return
      pressed.push(k); remark = a.say; if (asks) verdict = a.right ? 'right' : 'wrong'
      if (a.shows) { if (aside) close(); remark = a.say; show(a) }
      else if (a.go) follow(a)
      else if (!asks || a.right) finish('done')
    },
    close,
    goOn: () => {
      if (ended) return
      if (aside) { close(); return }
      const how: Ended = waits ?? (now().answers.some(a => a.right) ? 'not done' : 'seen')
      waits = undefined; mark(how); next()
    },
    /** Somebody chose a step from the list: the film stands as if they had come there by watching. */
    to: (i: number) => { if (guide.steps[i]) { film = undefined; begin(i) } },
    open,
    again: () => begin(ended ? 0 : step),
    view: (): View => {
      const s = now(), asks = s.answers.some(a => a.right), wrong = pressed.filter(k => !s.answers[k]!.right).length, reveal = asks && (wrong >= 2 || waits === 'done')
      const free = !aside && !ended, here = (a: Answer) => !!a.while && within(a.while, film), alone = free ? s.answers.filter(a => a.text === undefined && here(a)) : []
      const shows = new Map<string, Exclude<Shown, { kind: 'film' }>[]>(), put = (list: ReadonlyArray<Shown>) => { const mine = new Map<string, Exclude<Shown, { kind: 'film' }>[]>(); for (const x of list) if (!isFilm(x)) mine.set(x.area, [...(mine.get(x.area) ?? []), x]); for (const [a, l] of mine) shows.set(a, l) }
      put(standing(step)); for (const a of alone) put(a.shows ?? []); const opened = aside && tabs(aside.answer); if (aside && !opened) put(aside.answer.shows ?? [])
      const span = film?.spans[film.i], area = span?.area, covered = area !== undefined && !!aside && !aside.films && shows.has(area)
      const opens = (a: Answer) => { const url = tabs(a); return url === undefined ? {} : { opens: url } }
      return {
        started, guide: guide.id, label: s.label, ended, aside: !!aside, resumes: aside?.resumes ?? false, ...(opened && { opened }),
        menu: guide.steps.map((x, i) => ({ step: i, label: x.label, now: i === step && !ended, ...(over.has(key(i)) && { ended: over.get(key(i))! }) })),
        ...(s.say !== undefined && { say: s.say }), ...(verdict && { verdict }),
        remarks: [...(remark !== undefined ? [remark] : []), ...alone.flatMap(a => a.say !== undefined && !a.at ? [a.say] : [])],
        buttons: ended ? [] : line.map(k => { const a = s.answers[k]!; return { answer: k, text: a.text!, state: reveal && a.right ? 'right' : asks && pressed.includes(k) && !a.right ? 'wrong' : 'open', ...opens(a) } }),
        labels: free && !waits ? s.answers.flatMap((a, k) => here(a) && (a.text !== undefined || (a.at && a.say !== undefined)) ? [{ answer: k, text: a.text ?? a.say!, button: a.text !== undefined, ...(a.at && { at: a.at }), ...opens(a) }] : []) : [],
        shows: [...shows.values()].flat().filter(x => !(area !== undefined && x.area === area && !covered)),
        ...(film && span && !covered && { film: { area: area!, part: span.part, state: film } }),
        goOn: !ended && !aside && (waits !== undefined || (reveal && waits === undefined) || (!s.shows?.some(isFilm) && line.every(k => s.answers[k]!.shows) && pressed.length >= Math.min(1, line.length))),
        others: piece.guides.filter(g => g !== guide).map(g => ({ guide: g.id, label: g.label })),
      }
    },
  }
}
