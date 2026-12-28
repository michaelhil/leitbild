<script lang="ts">
  import { inWords } from '../../views/visuals.ts'
  import { asWords, type Course, dayInWords, drawnIn } from './seen.ts'

  /** How one quantity of a forecast runs over the hours it says; which one is chosen here. */
  const { courses }: { courses: readonly Course[] } = $props()
  const WIDE = 320, HIGH = 90
  let chosen = $state('')
  const keyOf = ({ name, unit }: Course): string => `${asWords(name)}, ${unit}`
  const course = $derived(courses.find(one => keyOf(one) === chosen) ?? courses[0]!), drawn = $derived(drawnIn(course, WIDE, HIGH))
  const ends = $derived([course.points[0]!, course.points.at(-1)!].map(({ at }) => dayInWords(new Date(at).toISOString())))
</script>

<figure>
  <label>Forecast of <select value={keyOf(course)} onchange={event => { chosen = event.currentTarget.value }}>{#each courses as one (keyOf(one))}<option>{keyOf(one)}</option>{/each}</select></label>
  <svg viewBox="-4 -4 {WIDE + 8} {HIGH + 8}" role="img" aria-label="{keyOf(course)}: from {ends[0]} to {ends[1]}, between {inWords(drawn.low, course.unit)} and {inWords(drawn.high, course.unit)}">
    <path d="M0 0V{HIGH}H{WIDE}" class="edge" />
    {#if drawn.zero !== undefined}<path d="M0 {drawn.zero}H{WIDE}" class="edge zero" />{/if}
    <polyline points={drawn.line} />
  </svg>
  <figcaption class="quiet"><span>{ends[0]}</span><span>lowest {inWords(drawn.low, course.unit)}, highest {inWords(drawn.high, course.unit)}</span><span>{ends[1]}</span></figcaption>
</figure>

<style>
  figure { display: grid; gap: 4px; margin: 0; max-width: 480px; min-width: 0; } svg { display: block; width: 100%; height: auto; } select { max-width: 100%; }
  .edge { fill: none; stroke: var(--edge); } .zero { stroke-dasharray: 4 3; } polyline { fill: none; stroke: var(--accent); stroke-width: 2; stroke-linejoin: round; }
  figcaption { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 4px 12px; font-size: 12px; }
</style>
