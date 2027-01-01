<script lang="ts">
  import type { Answer, Data, Definition, Named } from '@leitbild/scenario'
  import type { Held } from '@leitbild/view'
  import type { LonLat } from '../visuals.ts'
  import ActionForm from './ActionForm.svelte'
  import Confirm from './Confirm.svelte'

  /** Changes the scenario at one component (75 to 77): its parameters, what is taken into it, and whether it stays. */
  const { held, definition, may, request, definitions, middle }: {
    readonly held: Held; readonly definition: Definition | undefined
    /** Whether a role of this agent may request this action of the session here. */
    readonly may: (action: string) => boolean
    readonly request: (action: string, sent?: Named<Data>) => Promise<Answer>
    /** The definitions that can be taken in, each with its name and what it means. */
    readonly definitions: () => Promise<Answer>
    /** Where the middle of the map is; undefined where nothing of this scenario is on the map. */
    readonly middle: (() => LonLat | undefined) | undefined
  } = $props()
  type Listed = { readonly name: string; readonly means?: string }
  let listed = $state.raw<readonly Listed[]>([]), name = $state(''), of = $state(''), isHere = $state(true)
  const some = $derived(Object.entries(definition?.parameters ?? {}).filter(([each]) => held['may be set']?.includes(each) !== false)), parameters = $derived(some.length > 0 ? Object.fromEntries(some) : undefined)
  const means = $derived(listed.find(each => each.name === of)?.means), takes = $derived(definition?.takes)
  const find = async (): Promise<void> => { const answer = await definitions(); listed = answer.done && Array.isArray(answer.seen) ? answer.seen as unknown as readonly Listed[] : [] }
  const takeIn = async (event: SubmitEvent): Promise<void> => {
    event.preventDefault()
    const at = isHere ? middle?.() : undefined, answer = await request('take in', { name: name.trim(), of: of.trim(), ...(at === undefined ? {} : { at: { lon: at.lon, lat: at.lat } }) })
    if (answer.done) name = ''
  }
</script>

{#if may('set') && parameters !== undefined}
  <details><summary>Change its parameters</summary>
    <ActionForm action="Change" spec={{ means: 'Changes what is otherwise in the fields. It holds at once, for everybody.', with: parameters }} now={held.parameters ?? {}} changes request={(_, sent) => request('set', { parameters: sent ?? {} })} />
  </details>
{/if}
{#if may('take in')}
  <details ontoggle={event => { if (event.currentTarget.open && listed.length === 0) void find() }}><summary>Take a component in</summary>
    <form onsubmit={takeIn}>
      <label>Definition <input required list="definitions" bind:value={of} /></label>
      <datalist id="definitions">{#each listed as each (each.name)}<option value={each.name}>{each.means}</option>{/each}</datalist>
      <label>Name <input required pattern="[a-z0-9]+([ \-][a-z0-9]+)*" title="Small letters and digits, as amb-1" bind:value={name} /></label>
      {#if middle !== undefined}<label class="here"><input type="checkbox" bind:checked={isHere} /> in the middle of the map</label>{/if}
      <button>Take in</button>
      {#if means !== undefined}<p class="quiet">{means}</p>{/if}
      {#if takes !== undefined}<p class="quiet">It takes: {takes.join(', ')}.</p>{/if}
    </form>
  </details>
{/if}
{#if may('take out') && held.name !== '/'}
  <div><Confirm label="Take it out of the session" loses="It goes with all that is in it. “Take it back” brings it in again as it was." does={() => request('take out')} /></div>
{/if}

<style>
  form { display: flex; flex-wrap: wrap; align-items: end; gap: 6px; } label { display: grid; gap: 2px; font-size: 12px; color: var(--quiet); }
  .here { display: flex; align-items: center; gap: 4px; } .here input { min-height: 0; } p { flex-basis: 100%; }
</style>
