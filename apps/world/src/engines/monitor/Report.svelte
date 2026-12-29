<script lang="ts">
  import { inWords, isLonLat } from '../../views/visuals.ts'
  import Course from '../../views/Course.svelte'
  import { asWords } from '../../views/course.ts'
  import Media from './Media.svelte'
  import { coursesOf, dayInWords, type Found, labelIn, linksOf, measuredOf, measuresOf, mediaOf, textOf } from './seen.ts'

  /** One report whole: what its source says, the times it says, and where the original is. */
  const { report, feed, said, goes }: { report: Found; feed: string; said: Found['is'] | undefined; /** Moves the map over it, where it says a place. */ goes: (() => void) | undefined } = $props()
  const { is } = $derived(report), courses = $derived(coursesOf(report)), measured = $derived(measuredOf(report)), links = $derived(linksOf(report))
  const hourOf = (at: number): string => dayInWords(new Date(at).toISOString())
  const TIMES = ['measured at', 'published at', 'changed at', 'valid at', 'valid from', 'valid until'] as const
  const details = $derived(Object.entries((is.details ?? {}) as Record<string, unknown>).filter(([name]) => name !== 'situationId'))
</script>

<article>
  <h3>{labelIn(report)}</h3>
  <p class="quiet">{feed}{#if textOf(said?.attribution) !== ''}, from {textOf(said?.attribution)}{/if}{#if said?.['read at']}, read {dayInWords(said['read at'])}{/if}</p>
  {#if textOf(is.says) !== ''}<p class="says">{textOf(is.says)}</p>{/if}
  <dl class="rows">
    {#if is.severity}<div><dt>severity</dt><dd>{is.severity}</dd></div>{/if}
    {#each TIMES.filter(name => is[name]) as name (name)}<div><dt>{name}</dt><dd>{dayInWords(is[name])}</dd></div>{/each}
    <div><dt>place</dt><dd>{isLonLat(is.at) ? inWords(is.at) : 'its source says none'}{#if goes !== undefined} <button type="button" onclick={goes}>On the map</button>{/if}</dd></div>
    {#if courses.length === 0}{#each measuresOf(report) as [name, one] (name)}<div><dt>{asWords(name)}</dt><dd>{inWords(one.is, one.unit)}</dd></div>{/each}{/if}
  </dl>
  {#if courses.length > 0}<Course {courses} word="Forecast of" says={hourOf} />{:else if measured.length > 0}<Course courses={measured} word="Measured:" says={hourOf} dots />
  {:else if is['measured at'] && measuresOf(report).length > 0}<p class="quiet">What it measures is drawn here once it has measured again.</p>{/if}
  {#each mediaOf(report) as medium (`${medium.format} ${medium.url}`)}<Media {medium} label={labelIn(report)} changed={textOf(is['measured at']) || undefined} />{/each}
  {#if links.length > 0}<p class="links">{#each links as one, at (at)}<a href={one.url} target="_blank" rel="noopener noreferrer">{one.label}</a>{/each}</p>{/if}
  {#if details.length > 0}<details><summary>What else its source says</summary><dl class="rows">{#each details as [name, one] (name)}<div><dt>{name}</dt><dd>{String(one)}</dd></div>{/each}</dl></details>{/if}
</article>

<style>
  article { display: grid; gap: 8px; min-width: 0; overflow-wrap: anywhere; } dt { overflow-wrap: break-word; } h3 { font-size: 15px; } .says { white-space: pre-line; } .links { display: flex; flex-wrap: wrap; gap: 4px 14px; } a { color: var(--accent); }
</style>
