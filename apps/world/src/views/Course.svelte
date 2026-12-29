<script lang="ts">
  import { asWords, type Course, type Held, drawnIn } from './course.ts'
  import { inUnit, inWords } from './visuals.ts'

  /** How one quantity runs; which one is chosen here. `word`: what stands before its name. `says`: a time of its points in words. `dots`: no line, as nobody
   *  measured between them. `held`: each number holds until the next, and where none was written there is a gap. */
  const { courses, word, says, dots = false, held }: { courses: readonly Course[]; word: string; says: (at: number) => string; dots?: boolean; held?: Held | undefined } = $props()
  const WIDE = 320, HIGH = 90
  let chosen = $state('')
  /** Two names may read the same in words: what is chosen goes by the name itself. */
  const idOf = ({ name, unit }: Course): string => JSON.stringify([name, unit])
  const keyOf = ({ name, unit }: Course): string => [asWords(name), inUnit(unit)].filter(part => part !== '').join(', ')
  const course = $derived(courses.find(one => idOf(one) === chosen) ?? courses[0]!), drawn = $derived(drawnIn(course, WIDE, HIGH, held))
  const ends = $derived([held?.from ?? course.points[0]!.at, held?.until ?? course.points.at(-1)!.at].map(says)), gaps = $derived(held === undefined ? 0 : Math.max(0, (drawn?.runs.length ?? 0) - 1))
</script>

<figure>
  <label>{word} <select value={idOf(course)} onchange={event => { chosen = event.currentTarget.value }}>{#each courses as one (idOf(one))}<option value={idOf(one)}>{keyOf(one)}</option>{/each}</select></label>
  {#if drawn === undefined}<p class="quiet">Nothing was written of it from {ends[0]} to {ends[1]}.</p>
  {:else}
    <svg viewBox="-4 -4 {WIDE + 8} {HIGH + 8}" role="img" aria-label="{keyOf(course)}{dots ? `, measured ${course.points.length} times` : ''}: from {ends[0]} to {ends[1]}, between {inWords(drawn.low, course.unit)} and {inWords(drawn.high, course.unit)}{gaps === 0 ? '' : `, with ${gaps} ${gaps === 1 ? 'gap' : 'gaps'} where nothing was written`}">
      <path d="M0 0V{HIGH}H{WIDE}" class="edge" />
      {#if drawn.zero !== undefined}<path d="M0 {drawn.zero}H{WIDE}" class="edge zero" />{/if}
      {#if dots}{#each drawn.runs.join(' ').split(' ').map(one => one.split(',')) as [x, y]}<circle cx={x} cy={y} r="3" />{/each}{:else}{#each drawn.runs as run}<polyline points={run} />{/each}{/if}
    </svg>
    <figcaption class="quiet"><span>{ends[0]}</span><span>lowest {inWords(drawn.low, course.unit)}, highest {inWords(drawn.high, course.unit)}</span><span>{ends[1]}</span></figcaption>
  {/if}
</figure>

<style>
  figure { display: grid; gap: 4px; margin: 0; max-width: 480px; min-width: 0; } svg { display: block; width: 100%; height: auto; } select { max-width: 100%; }
  .edge { fill: none; stroke: var(--edge); } .zero { stroke-dasharray: 4 3; } polyline { fill: none; stroke: var(--accent); stroke-width: 2; stroke-linejoin: round; } circle { fill: var(--accent); }
  figcaption { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 4px 12px; font-size: 12px; }
</style>
