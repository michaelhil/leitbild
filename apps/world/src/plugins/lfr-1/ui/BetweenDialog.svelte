<script lang="ts">
  import { untrack } from 'svelte'
  import { X } from 'lucide-svelte'
  import type { SceneId } from '../../../core/model/index.ts'
  import { querySceneCapability } from '../../../ui/scene-client.ts'
  import { runOnMount } from '../../../ui/svelte-lifecycle.svelte.ts'
  import { betweenPaths, howGoodWords, lookBackWords, nearerLimit, springsWords, type Between } from '../../../engines/lead-plant/laws/between.ts'
  import { lfrLogSheetId, lfrSignalsReadId } from '../../../engines/lead-plant/laws/model.ts'
  import { valueOf } from '../../../engines/lead-plant/laws/plant/values.ts'

  // How the lead of a shut-down unit stands between its two limits: which comes first if nobody does anything, what
  // heats and cools it, and a line for each hour since the shutdown. It reads again every two seconds while open.
  const { sceneId, plantId, label, close }: { readonly sceneId: SceneId; readonly plantId: string; readonly label: string; readonly close: () => void } = $props()

  interface Line { readonly hoursAgo: number; readonly coldestC: number; readonly hottestC: number; readonly damperPercent: number; readonly decayKw: number; readonly waterKw: number; readonly airKw: number; readonly heaterKw: number }
  const scene = untrack(() => sceneId), plant = untrack(() => plantId), readEveryMs = 2_000
  const coldC = valueOf('coldLeadAlarmC'), hotC = valueOf('hotStandbyAlarmC')
  let now = $state.raw<Between | null>(null)
  let lines = $state.raw<ReadonlyArray<Line>>([])
  /** Why the values are old or missing. */
  let failure = $state<string | null>(null)
  let dialog = $state<HTMLElement | null>(null)

  const whole = (value: number): string => String(Math.round(value))
  /** What the reactor makes besides: a little for minutes after a trip, and most of it in a start. */
  const madeKw = $derived(now === null ? 0 : Math.round(1_000 * now['CORE.thermalPower'] - now['CORE.decayHeat']))
  const parts = $derived(now === null ? [] : [
    ...(madeKw === 0 ? [] : [['Reactor, besides its decay heat', madeKw] as const]), ['Decay heat', Math.round(now['CORE.decayHeat'])], ['Lead heaters', Math.round(now['VESSEL.heaterPower'])], ['Water', Math.round(-now['COLD.heatToWater'])], ['Outside air', Math.round(-now['RVAC.heat'])],
  ] as const), together = $derived(now === null ? 0 : Math.round(now['COLD.heatSum']))
  /** Each part in whole kW, what is left of the sum, and the sum: a person can add them up. */
  const rows = $derived(now === null ? [] : [
    ...parts, ['Lead pumps, and heat from the fuel and the heater rods as they cool', together - parts.reduce((sum, [, kw]) => sum + kw, 0)] as const, ['Together', together] as const,
  ])

  const springs = $derived(now === null ? '' : springsWords(now)), howGood = $derived(now === null ? '' : howGoodWords(now))

  const keydown = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape') return
    event.preventDefault()
    event.stopPropagation()
    close()
  }
  runOnMount(() => {
    dialog?.focus()
    let stopped = false, reading = false
    const read = async (): Promise<void> => {
      if (reading) return
      reading = true
      try {
        const [{ signals }, sheet] = await Promise.all([
          querySceneCapability<{ readonly signals: ReadonlyArray<{ readonly path: string; readonly value: number | boolean; readonly quality: string; readonly reason?: string }> }>(scene, lfrSignalsReadId, { plantId: plant, signals: betweenPaths.map(path => ({ path })) }),
          querySceneCapability<{ readonly lines: ReadonlyArray<Line> }>(scene, lfrLogSheetId, { plantId: plant }),
        ])
        if (stopped) return
        now = Object.fromEntries(signals.map(({ path, value }) => [path, Number(value)])) as Between
        lines = sheet.lines
        failure = signals.find(({ reason }) => reason !== undefined)?.reason ?? null
      } catch (error) {
        if (!stopped) failure = error instanceof Error ? error.message : String(error)
      } finally {
        reading = false
      }
    }
    void read()
    const timer = setInterval(() => { void read() }, readEveryMs)
    return () => { stopped = true; clearInterval(timer) }
  })
</script>

<div class="process-transient-backdrop" role="presentation" onmousedown={close}>
  <div bind:this={dialog} class="process-transient-modal" role="dialog" aria-modal="true" aria-label="Hot or frozen: {label}" tabindex="-1" onmousedown={event => event.stopPropagation()} onkeydown={keydown}>
    <header class="process-transient-header">
      <div>
        <strong>Hot or frozen · {label}</strong>
        <span>After a trip, keep the coldest lead above {coldC} °C and the hottest outside the hot pool below {hotC} °C. Lead freezes at {whole(valueOf('leadFreezingC'))} °C.</span>
      </div>
      <button type="button" aria-label="Close between hot and frozen" title="Close" onclick={close}><X size={18} aria-hidden="true" /></button>
    </header>
    <div class="process-transient-list between">
      {#if failure !== null}<p role="alert">These values may be old: {failure}</p>{/if}
      {#if now === null}
        {#if failure === null}<p role="status">Reading the unit…</p>{/if}
      {:else}
        <p class="says">{nearerLimit(now, coldC, hotC, lines.at(-1)?.hoursAgo ?? 0)}</p>
        {#if howGood !== ''}<p>{howGood}</p>{/if}
        {#if springs !== ''}<p>{springs}</p>{/if}
        <p>Coldest lead {whole(now['COLD.coldestLead'])} °C, hottest outside the hot pool {whole(now['COLD.hottestLead'])} °C, where it has mixed. The hot pool over the core stands at {whole(now['HOT.temperature'])} °C. Air dampers {whole(now['DMP.position'])} % open.</p>
        <table>
          <caption>What heats and cools the lead now</caption>
          <tbody>{#each rows as [name, kw] (name)}<tr><th scope="row">{name}</th><td>{kw > 0 ? '+' : ''}{whole(kw)} kW</td></tr>{/each}</tbody>
        </table>
        {#if lines.length > 0}
          <p>{lookBackWords(now, lines, coldC, hotC)}</p>
          <table>
            <caption>Hour by hour, the latest first, for five days at most</caption>
            <thead>
              <tr><th scope="col" rowspan="2">Hours ago</th><th scope="colgroup" colspan="2">During the hour</th><th scope="colgroup" colspan="5">When it began</th></tr>
              <tr><th scope="col">Coldest °C</th><th scope="col">Hottest outside the hot pool °C</th><th scope="col">Dampers %</th><th scope="col">Decay kW</th><th scope="col">Heaters kW</th><th scope="col">To water kW</th><th scope="col">To air kW</th></tr>
            </thead>
            <tbody>
              {#each lines as line, index (index)}
                <tr><td>{line.hoursAgo.toFixed(1)}</td><td>{whole(line.coldestC)}</td><td>{whole(line.hottestC)}</td><td>{whole(line.damperPercent)}</td><td>{whole(line.decayKw)}</td><td>{whole(line.heaterKw)}</td><td>{whole(line.waterKw)}</td><td>{whole(line.airKw)}</td></tr>
              {/each}
            </tbody>
          </table>
        {/if}
      {/if}
    </div>
  </div>
</div>

<style>
  .between { font-size: 13px; line-height: 1.45; align-content: start; }
  p { margin: 0; }
  .says { font-size: 15px; font-weight: 650; }
  table { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; }
  caption { padding: 8px 0 4px; text-align: left; font-weight: 650; }
  th { padding: 4px 6px; text-align: left; font-weight: 400; }
  thead th { border-bottom: 1px solid var(--border); font-weight: 600; font-size: 12px; vertical-align: bottom; }
  thead th, td { text-align: right; }
  td { padding: 4px 6px; border-bottom: 1px solid color-mix(in srgb, var(--border) 50%, transparent); }
</style>
