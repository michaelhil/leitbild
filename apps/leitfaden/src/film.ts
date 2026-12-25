// A film's record, as the film kit writes it beside the finished file, and the names in it. A piece names chapters and moments, never seconds,
// so a film that is cut anew moves everything with it.
export interface Chapter { readonly id: string; readonly label: string; readonly at: number }
export interface Film {
  readonly format: 'film/1'
  readonly name: string
  readonly title: string
  readonly language: string
  readonly seconds: number
  readonly size: readonly [number, number]
  readonly captionsInPicture: boolean
  readonly chapters: ReadonlyArray<Chapter>
  readonly moments: Readonly<Record<string, number>>
  readonly lines: ReadonlyArray<{ readonly at: number; readonly to: number; readonly say: string }>
  readonly file: string
  readonly bytes: number
  readonly sha256: string
  readonly words: string
  readonly still: string
}
export interface Span { readonly from: number; readonly to: number }

/** Every name of a film, for a refusal that says what there is. */
export const names = (film: Film): string[] => [...film.chapters.map(c => c.id), ...Object.keys(film.moments)]
export const chapterAt = (film: Film, t: number): Chapter | undefined => film.chapters.findLast(c => c.at <= t + 0.01)

/** Where a name begins. */
export const begins = (film: Film, name: string): number | undefined => film.chapters.find(c => c.id === name)?.at ?? film.moments[name]
/** A chapter is the whole of it; a moment goes from where it lies to the end of its chapter. */
export const spanOf = (film: Film, name: string): Span | undefined => {
  const from = begins(film, name), chapter = name.split('/')[0]
  if (from === undefined) return undefined
  return { from, to: film.chapters[film.chapters.findIndex(c => c.id === chapter) + 1]?.at ?? film.seconds }
}
/** "quarry", "quarry/dig" or "opening to quarry": from where the first begins to where the second begins. */
export const stretchOf = (film: Film, text: string): Span | string => {
  const [first = '', second, more] = text.split(' to ').map(s => s.trim()), unknown = [first, second].find(n => n !== undefined && begins(film, n) === undefined)
  if (more !== undefined) return `"${text}" has more than one "to"`
  if (unknown !== undefined) return `the film has no "${unknown}"; it has ${names(film).join(', ')}`
  if (second === undefined) return spanOf(film, first)!
  const span = { from: begins(film, first)!, to: begins(film, second)! }
  return span.to > span.from ? span : `in "${text}" the second lies before the first`
}
