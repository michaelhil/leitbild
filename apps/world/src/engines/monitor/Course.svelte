<script lang="ts">
  import { inWords } from '../../views/visuals.ts'
  import { asWords, type Course, dayInWords, drawnIn } from './seen.ts'

  /** How one quantity runs, over the hours of a forecast or over the times it was measured; which one is chosen here. What was measured is
   *  dots and no line: nobody measured between them. */
  const { courses, measured = false }: { courses: readonly Course[]; measured?: boolean } = $props()
  const WIDE = 320, HIGH = 90
  let chosen = $state('')
  const keyOf = ({ name, unit }: Course): string => `${asWords(name)}, ${unit}`
  const course = $derived(courses.find(one => keyOf(one) === chosen) ?? courses[0]!), drawn = $derived(drawnIn(course, WIDE, HIGH)), dots = $derived(drawn.line.split(' ').map(one => one.split(',')))
  const ends = $derived([course.points[0]!, course.points.at(-1)!].map(({ at }) => dayInWords(new Date(at).toISOString())))
</script>

<figure>
  <label>{measured ? 'Measured:' : 'Forecast of'} <select value={keyOf(course)} onchange={event => { chosen = event.currentTarget.value }}>{#each courses as one (keyOf(one))}<option>{keyOf(one)}</option>{/each}</select></label>
  <svg viewBox="-4 -4 {WIDE + 8} {HIGH + 8}" role="img" aria-label="{keyOf(course)}{measured ? `, measured ${course.points.length} times` : ''}: from {ends[0]} to {ends[1]}, between {inWords(drawn.low, course.unit)} and {inWords(drawn.high, course.unit)}">
    <path d="M0 0V{HIGH}H{WIDE}" class="edge" />
    {#if drawn.zero !== undefined}<path d="M0 {drawn.zero}H{WIDE}" class="edge zero" />{/if}
    {#if measured}{#each dots as [x, y]}<circle cx={x} cy={y} r="3" />{/each}{:else}<polyline points={drawn.line} />{/if}
  </svg>
  <figcaption class="quiet"><span>{ends[0]}</span><span>lowest {inWords(drawn.low, course.unit)}, highest {inWords(drawn.high, course.unit)}</span><span>{ends[1]}</span></figcaption>
</figure>

<style>
  figure { display: grid; gap: 4px; margin: 0; max-width: 480px; min-width: 0; } svg { display: block; width: 100%; height: auto; } select { max-width: 100%; }
  .edge { fill: none; stroke: var(--edge); } .zero { stroke-dasharray: 4 3; } polyline { fill: none; stroke: var(--accent); stroke-width: 2; stroke-linejoin: round; } circle { fill: var(--accent); }
  figcaption { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 4px 12px; font-size: 12px; }
</style>
