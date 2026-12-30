<script lang="ts">
  import { timeInWords } from '@leitbild/scenario'
  import type { PanelGiven } from '../../views/panel.ts'
  import OutageList from './OutageList.svelte'
  import Remedies from './Remedies.svelte'
  import { STUDIES } from './names.ts'
  import { type Options, type Outage, type Remedy, type Screened, remedyOf, sentFor, sumsInWords } from './outages.ts'

  /** N-1: which loss of a line the grid would not stand, and what could be done against it. It is worked out only when a person asks. */
  const { given }: { readonly given: PanelGiven } = $props()
  const grid = $derived(given.held.name), studies = $derived(`${grid}/${STUDIES}`)
  let emergency = $state(true), allCircuits = $state(false), busy = $state(false), told = $state.raw<{ readonly is: Screened; readonly options: Options; readonly at: number }>()
  let remedies = $state.raw<readonly Remedy[]>([]), against = $state.raw<Outage>()
  const options = $derived<Options>({ emergency, allCircuits })
  const screen = async (): Promise<void> => {
    busy = true
    const asked = options, at = given.time
    try { const answer = await given.request(studies, 'screen outages', sentFor(asked)); if (answer.done) told = { is: answer.tells as unknown as Screened, options: asked, at } } finally { busy = false }
  }
  /** One remedy of a component: a second takes the place of the first. */
  const add = (remedy: Remedy): void => { remedies = [...remedies.filter(({ component }) => component !== remedy.component), remedy] }
  const opens = (line: string): void => { const remedy = remedyOf(given.all, grid, `${grid}/${line}`); if (remedy !== undefined) add({ ...remedy, action: 'open' }) }
  const mayTry = $derived(given.may(studies, 'try remedies'))
</script>

<div class="both">
  <section aria-label="Outages"><h3>What if a line is lost?</h3>
    {#if given.may(studies, 'screen outages')}
      <div class="fields">
        <label>Counted against<select value={emergency ? 'short' : 'long'} onchange={event => { emergency = event.currentTarget.value === 'short' }}><option value="short">what a line may carry for a short time</option><option value="long">what it may carry for as long as one likes</option></select></label>
        <label>Lost<select value={allCircuits ? 'all' : 'one'} onchange={event => { allCircuits = event.currentTarget.value === 'all' }}><option value="one">one circuit of a line (N-1)</option><option value="all">all circuits of a line</option></select></label>
        <button type="button" disabled={busy} onclick={screen}>{busy ? 'Working it out …' : 'Try the loss of every line'}</button>
      </div>
    {:else}<p class="quiet">None of your roles may ask the grid for that.</p>{/if}
    {#if told !== undefined}
      <p role="status">On the grid as it was at {timeInWords(told.at, given.date, given.time)}: {sumsInWords(told.is, told.options)}</p>
      <h4>The worst</h4>
      <OutageList outages={told.is.outages} {given} {...(mayTry ? { against: (outage: Outage) => { against = outage }, opens } : {})} />
    {/if}
  </section>
  {#if mayTry}<Remedies {given} {options} {remedies} {against} {add} takesOut={component => { remedies = remedies.filter(one => one.component !== component) }} againstAll={() => { against = undefined }} />{/if}
</div>

<style>
  .both { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 340px), 1fr)); gap: 18px 24px; align-items: start; } section { display: grid; gap: 8px; min-width: 0; } h3, h4 { margin: 0; font-size: 14px; } h4 { font-size: 13px; }
  .fields { display: flex; flex-wrap: wrap; align-items: end; gap: 6px; } label { display: grid; gap: 2px; min-width: 0; font-size: 12px; color: var(--quiet); } select { max-width: 100%; }
</style>
