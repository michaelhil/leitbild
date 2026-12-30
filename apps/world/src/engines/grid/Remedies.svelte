<script lang="ts">
  import { timeInWords } from '@leitbild/scenario'
  import Find from '../../views/Find.svelte'
  import { intoView } from '../../views/into-view.ts'
  import type { PanelGiven } from '../../views/panel.ts'
  import OutageList from './OutageList.svelte'
  import { STUDIES } from './names.ts'
  import { type Compared, type Options, type Outage, type Remedy, besideEachOther, canHelp, needsMW, remedyInWords, remedyOf, sentToTry } from './outages.ts'

  /** Remedies that are put together and tried on a copy of the grid: what the outages do now and what they would do then. Nothing is changed. */
  const { given, options, remedies, against, add, takesOut, againstAll }: {
    readonly given: PanelGiven; readonly options: Options; readonly remedies: readonly Remedy[]
    /** The one outage they are tried against; undefined: the loss of every line. */
    readonly against: Outage | undefined; readonly add: (remedy: Remedy) => void; readonly takesOut: (component: string) => void; readonly againstAll: () => void
  } = $props()
  const grid = $derived(given.held.name)
  let picked = $state.raw<Remedy>(), to = $state<number | null>(null), emergency = $state(false), busy = $state(false), told = $state.raw<{ readonly is: Compared; readonly one: boolean; readonly at: number; readonly of: string }>()
  /** What was told stands only while it is of what stands here now. */
  const sent = $derived(sentToTry(grid, remedies, options, against?.of)), of = $derived(JSON.stringify(sent)), shown = $derived(told?.of === of ? told : undefined)
  let section = $state<HTMLElement>()
  /** It stands below a long list: whoever chose an outage there is brought here. */
  $effect(() => { if (against !== undefined) section?.scrollIntoView({ block: 'start' }) })
  const pick = (name: string): void => { picked = remedyOf(given.all, grid, name); to = null; emergency = false }
  const adds = (event: SubmitEvent): void => {
    event.preventDefault()
    if (picked === undefined || (needsMW(picked) && to === null)) return
    add({ ...picked, ...(needsMW(picked) ? { to: to! } : {}), ...(picked.action === 'shed' && emergency ? { emergency: true as const } : {}) })
    picked = undefined
  }
  const tries = async (): Promise<void> => {
    busy = true
    const asked = of, at = given.time, one = against !== undefined
    try { const answer = await given.request(`${grid}/${STUDIES}`, 'try remedies', sent); if (answer.done) told = { is: answer.tells as unknown as Compared, one, at, of: asked } } finally { busy = false }
  }
</script>

<section aria-label="Remedies" bind:this={section}><h3>What would help?</h3>
  <p class="quiet">Put remedies together and try them: they are tried on a copy, and nothing in the grid is changed.</p>
  <p>Against {#if against === undefined}the loss of every line.{:else}the loss of <b>{against.called}</b>. <button type="button" onclick={againstAll}>Against every line</button>{/if}</p>
  {#if remedies.length > 0}<ol>{#each remedies as remedy (remedy.component)}<li><b>{remedyInWords(remedy)}</b> <button type="button" onclick={() => given.choose(`${grid}/${remedy.component}`)}>Its card</button><button type="button" aria-label="Leave out: {remedyInWords(remedy)}" onclick={() => takesOut(remedy.component)}>Leave out</button></li>{/each}</ol>{/if}
  <details open={remedies.length === 0}><summary>Add a remedy</summary>
    <Find reach={given} label="Find a line, a unit or a load" among={canHelp(grid)} picks={pick} chosen={picked === undefined ? undefined : `${grid}/${picked.component}`} />
    {#if picked !== undefined}{#key picked}<form onsubmit={adds} use:intoView>
      {#if needsMW(picked)}<label>{picked.action === 'dispatch' ? `Order ${picked.label} to give, MW` : `Serve ${picked.label} only, MW`}<input type="number" min="0" step="any" required bind:value={to} /></label>{:else}<b>{remedyInWords(picked)}</b>{/if}
      {#if picked.action === 'shed'}<label class="check"><input type="checkbox" bind:checked={emergency} /> More than was agreed, in an emergency</label>{/if}
      <button>Add</button>
    </form>{/key}{/if}
  </details>
  {#if remedies.length > 0}<div use:intoView><button type="button" disabled={busy} onclick={tries}>{busy ? 'Working it out …' : 'Compare before and after'}</button></div>{/if}
  {#if shown !== undefined}{#key shown}
    <p role="status">On the grid as it was at {timeInWords(shown.at, given.date, given.time)}:</p>
    <table use:intoView><thead><tr><th></th><th scope="col">Before</th><th scope="col">After</th><th></th></tr></thead>
      <tbody>{#each besideEachOther(shown.is, shown.one) as { says, before, after, is } (says)}<tr><th scope="row">{says}</th><td>{before}</td><td>{after}</td><td class={is}>{is}</td></tr>{/each}</tbody></table>
    <h4>{shown.one ? 'The outage with the remedies taken' : 'The worst outages with the remedies taken'}</h4>
    <OutageList outages={shown.is.after.outages.slice(0, 5)} {given} />
    <p class="quiet">To take a remedy, request it on the card of the line, the unit or the load. Then try the outages again.</p>
  {/key}{/if}
</section>

<style>
  section { display: grid; gap: 8px; min-width: 0; } h3, h4 { margin: 0; font-size: 14px; } h4 { font-size: 13px; } p { overflow-wrap: anywhere; } ol { display: grid; gap: 4px; padding-left: 20px; } li button { margin-left: 4px; }
  button { min-height: 30px; padding: 3px 10px; } form { display: flex; flex-wrap: wrap; align-items: end; gap: 6px; margin-top: 8px; } label { display: grid; gap: 2px; font-size: 12px; color: var(--quiet); } .check { display: flex; align-items: center; gap: 6px; } .check input { min-height: 0; }
  table { border-collapse: collapse; font-variant-numeric: tabular-nums; } th { color: var(--quiet); font-weight: 400; text-align: left; } td, thead th:not(:first-child) { padding: 2px 0 2px 12px; text-align: right; } td { font-weight: 600; } .better { color: #12805c; } .worse { color: var(--wrong); }
</style>
