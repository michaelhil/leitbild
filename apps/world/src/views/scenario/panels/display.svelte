<script lang="ts">
  import { numberText, unitSymbol } from '../../../core/observation/model.ts'
  import { SPARK_WINDOW_MS, sparkline } from '../../../ui/sparkline.ts'
  import type { PanelGiven } from '../../panel.ts'
  import { type FromDrawing, type ToDrawing, saidBy } from '../../display/messages.ts'
  import { timeInWords } from '../../visuals.ts'
  import { type Drawn, type Row, nothingBefore, readingsOf, rowsOf, shownBy, standsIn } from '../../display/readings.ts'
  import { partOfIn } from '../shown.ts'

  /** A display: the values its definition says, and a page of its own in a frame that draws what the definition says. That page is sent what
   *  the look of this page tells, each time it tells. How something ran is held here, from when the display was opened. */
  const { held, follows, definition, definitions, all, time, date, broken, may, request, choose }: PanelGiven = $props()
  const drawn = $derived(definition.properties?.drawing?.is as unknown as Drawn | undefined), rows = $derived(rowsOf(definition.properties?.values?.is)), shown = $derived(shownBy(held))
  const before = nothingBefore(), readings = $derived(readingsOf(drawn, rows, shown, all, time, before)), now = $derived(new Map(readings.map(reading => [reading.ref, reading])))
  const unit = $derived(partOfIn(all.get(shown) ?? held, all, definitions)), SIZE = { width: 120, height: 28 }, HOLDS = 60_000
  let frame = $state<HTMLIFrameElement>(), ready = $state(false), height = $state(320)
  const send = (said: ToDrawing): void => frame?.contentWindow?.postMessage(said, location.origin)

  const hear = (event: MessageEvent): void => {
    const said = saidBy<FromDrawing>(event, frame?.contentWindow)
    if (said === undefined) return
    if ('ready' in said) ready = true
    else if ('height' in said) height = said.height
    else if (all.has(`${shown}/${said.pressed}`)) choose(`${shown}/${said.pressed}`)
  }
  const inWords = (row: Row): string => {
    const reading = now.get(row.ref), value = reading?.value ?? null
    if (value === null) return 'not set'
    if (typeof value === 'number') return `${numberText(value, row.unit, row.quantity, row.decades === true)} ${unitSymbol(row.unit)}`.trim()
    return `${row.states?.find(state => state.value === String(value))?.label ?? (value === 'on' ? 'yes' : value === 'off' ? 'no' : String(value))}${reading?.why === undefined ? '' : `: ${reading.why}`}`
  }
  const limitsOf = (row: Row): string => (row.limits ?? []).map(({ at, says }) => `${says} ${numberText(at, row.unit, row.quantity)}`).join(', ')
  const lineOf = (row: Row) => (void readings, sparkline((before.ran.get(row.ref) ?? []).map(({ t, v }) => ({ t: t * 1_000, v })), time * 1_000, SPARK_WINDOW_MS, SIZE, HOLDS))
  $effect(() => { if (ready && drawn !== undefined) send({ draw: $state.snapshot(drawn) as Drawn }) })
  $effect(() => {
    if (!ready || drawn === undefined) return
    const traced = drawn.nodes.flatMap(({ bindings }) => bindings.filter(({ trace }) => trace === true))
    send({ readings, ran: { now: time, points: Object.fromEntries(traced.map(({ ref }) => [ref, before.ran.get(ref) ?? []])) } })
  })
</script>

<svelte:window onmessage={hear} />
<header><h2>{unit}{unit === '' ? '' : ': '}{follows.label}</h2>{#if may(held.name, 'take out')}<button type="button" onclick={() => request(held.name, 'take out')}>Close</button>{/if}</header>
{#if broken !== undefined}<p role="status">Old: this is what was so at {timeInWords(time, date)}. Nothing newer is told.</p>{/if}
<div class="both" class:old={broken !== undefined || standsIn(shown, all) !== undefined}>
  {#if rows.length > 0}
    <table><tbody>
      {#each rows as row (row.ref)}
        {@const line = row.traced === true ? lineOf(row) : null}
        <tr><th scope="row">{row.label}</th><td class:asks={(now.get(row.ref)?.priority ?? 'none') !== 'none'}>{inWords(row)}</td><td title={limitsOf(row)}>{#if line !== null}<svg width={SIZE.width} height={SIZE.height} role="img" aria-label="{row.label}, the last ten minutes"><path d={line.path} /></svg>{:else}<span class="quiet">{limitsOf(row)}</span>{/if}</td></tr>
      {/each}
    </tbody></table>
  {/if}
  {#if drawn !== undefined}<iframe bind:this={frame} title={String(follows.label)} src="../display/" style:height={`${height}px`}></iframe>{/if}
  {#if drawn === undefined && rows.length === 0}<p>This display shows nothing.</p>{/if}
</div>

<style>
  header { display: flex; gap: 12px; align-items: center; justify-content: space-between; } h2 { font-size: 16px; }
  .old { opacity: 0.45; } p { margin: 0; }
  .both { display: flex; flex-wrap: wrap; gap: 16px; align-items: flex-start; } iframe { flex: 1 1 520px; min-width: 0; border: 0; display: block; }
  table { flex: 0 1 360px; border-collapse: collapse; font-variant-numeric: tabular-nums; } th, td { padding: 3px 8px 3px 0; text-align: left; font-weight: 400; vertical-align: top; } .asks { font-weight: 700; }
  path { fill: none; stroke: currentColor; stroke-width: 1.5; }
</style>
