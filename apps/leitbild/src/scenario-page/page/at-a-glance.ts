// What the list shows of a scenario beside its words: what it is about, as tags, and which of them were chosen. The definitions say neither
// this nor a picture, so it stands here by the names of the scenarios that come with the site; one that somebody wrote has none.
import written from './at-a-glance.json' with { type: 'json' }

const all: { readonly [scenario: string]: { readonly tags: readonly string[] } } = written
export const tagsOf = (scenario: string): readonly string[] => (Object.hasOwn(all, scenario) ? all[scenario]!.tags : [])
/** The tags of these scenarios, each once: the one that most of them have first, and of two alike the one that comes first in the alphabet. */
export const tagsIn = (scenarios: readonly { readonly name: string }[]): readonly string[] => {
  const many = new Map<string, number>()
  for (const { name } of scenarios) for (const tag of tagsOf(name)) many.set(tag, (many.get(tag) ?? 0) + 1)
  return [...many].sort(([a, x], [b, y]) => y - x || (a < b ? -1 : 1)).map(([tag]) => tag)
}
export const withTag = <T extends { readonly name: string }>(scenarios: readonly T[], tag: string | undefined): readonly T[] =>
  tag === undefined ? scenarios : scenarios.filter(({ name }) => tagsOf(name).includes(tag))
