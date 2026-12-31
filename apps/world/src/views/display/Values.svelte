<script lang="ts">
  import type { Observation } from '../../core/observation/model.ts'
  import { SPARK_WINDOW_MS, sparkline } from '../../drawing/sparkline.ts'
  import { numberIn, signOf } from './kelvin.ts'
  import { type Before, type Row, nothingAt } from './readings.ts'

  /** The values a display writes, each in a row with its limits or how it ran. */
  const { rows, readings, ran, time }: { readonly rows: readonly Row[]; readonly readings: readonly Observation[]; readonly ran: Before['ran']; readonly time: number } = $props()
  const now = $derived(new Map(readings.map(reading => [reading.ref, reading]))), SIZE = { width: 120, height: 28 }, HOLDS = 60_000
  const inWords = (row: Row): string => {
    const reading = now.get(row.ref), value = reading?.value ?? null
    if (value === null) return nothingAt(row)
    if (typeof value === 'number') return `${numberIn(value, row, row.decades === true)} ${signOf(row)}`.trim()
    return `${row.states?.find(state => state.value === String(value))?.label ?? (value === 'on' ? 'yes' : value === 'off' ? 'no' : String(value))}${reading?.why === undefined ? '' : `: ${reading.why}`}`
  }
  const limitsOf = (row: Row): string => (row.limits ?? []).map(({ at, says }) => `${says} ${numberIn(at, row)}`).join(', ')
  const lineOf = (row: Row) => (void readings, sparkline((ran.get(row.ref) ?? []).map(({ t, v }) => ({ t: t * 1_000, v })), time * 1_000, SPARK_WINDOW_MS, SIZE, HOLDS))
</script>

<table><tbody>
  <!-- A display may write one value in two rows, as it is and in the plant's words: a row is known by its place, for a key that stands twice stops the page. -->
  {#each rows as row, at (at)}
    {@const line = row.traced === true ? lineOf(row) : null}
    {@const limits = limitsOf(row)}
    <tr><th scope="row">{row.label}</th><td colspan={line === null && limits === '' ? 2 : 1} class:number={typeof now.get(row.ref)?.value === 'number'} class:asks={(now.get(row.ref)?.priority ?? 'none') !== 'none'}>{inWords(row)}</td>{#if line !== null || limits !== ''}<td title={limits}>{#if line !== null}<svg width={SIZE.width} height={SIZE.height} role="img" aria-label="{row.label}, the last ten minutes"><path d={line.path} /></svg>{:else}<span class="quiet">{limits}</span>{/if}</td>{/if}</tr>
  {/each}
</tbody></table>

<style>
  table { flex: 0 1 360px; align-self: start; border-collapse: collapse; font-variant-numeric: tabular-nums; } th, td { padding: 3px 8px 3px 0; text-align: left; font-weight: 400; vertical-align: top; } .number { white-space: nowrap; } .asks { font-weight: 700; }
  path { fill: none; stroke: currentColor; stroke-width: 1.5; }
</style>
