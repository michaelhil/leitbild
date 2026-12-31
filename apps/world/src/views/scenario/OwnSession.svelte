<script lang="ts">
  import { type Answer, type Listed, type SessionForm, isPart, readDefinitionName } from '@leitbild/scenario'
  import { type Client, type InSession, type Mine, STARTING, mineIn, oneStartAtOnce, saidBy } from '@leitbild/view'
  import Confirm from './Confirm.svelte'
  import { asksBegunFrom } from './keeps.ts'
  import type { ToChange } from './shown.ts'
  import { NAME_IS } from './words.ts'

  /** What a person does with a whole session: keep it, go on from what was kept, start a copy, let it rest, end it (69, 76, 78, 80). */
  const { client, session, about, change, alsoHere, goes, renewed, over }: {
    readonly client: Client; readonly session: InSession; readonly about: SessionForm | undefined
    /** The role that may change "/", and what it may there. */
    readonly change: ToChange | undefined
    /** Who else is in a role now, as far as this agent's roles see it: while one of them looks, the session goes on. */
    readonly alsoHere: readonly string[]
    /** Goes to another session, or with none to the list of them. */
    readonly goes: (session?: string) => void
    /** The session goes on from another definition: its roles may be others. */
    readonly renewed: () => void
    /** The session has ended. */
    readonly over: () => void
  } = $props()
  let mine = $state.raw<Mine>(), said = $state.raw<Answer>(), name = $state(''), means = $state(''), ended = $state(false), starting = $state(false)
  const may = (action: string): boolean => change?.may.includes(action) === true, left = $derived(about?.['when left'])
  /** Only whoever is in charge ends it (81): the list of the own sessions says who is. */
  const isInCharge = $derived((mine?.sessions as readonly (Listed & { readonly may?: string })[] | undefined)?.some(each => each.name === session.name && each.may === 'in charge') === true)
  const find = async (): Promise<void> => { mine = mineIn(await client.mine()) }
  $effect(() => { void find() })

  const keep = async (event: SubmitEvent): Promise<void> => {
    event.preventDefault()
    if (change === undefined || mine?.under === undefined) return
    const as = `${mine.under}/${name.trim()}`
    // Another page or an AI of this person may have kept under the name since this list was read.
    await find()
    const begun = mine.kept.some(each => readDefinitionName(each.name)?.name === as) ? await asksBegunFrom(session, change.from, as) : undefined
    said = await session.request(change.from, '/', 'keep', { as, means: means.trim(), ...(begun === undefined ? {} : { 'begun from': begun }) })
    if (said.done) name = means = ''
    await find()
  }
  const goOn = async (of: string): Promise<void> => {
    if (change === undefined) return
    said = await session.request(change.from, '/', 'set', { of })
    if (said.done) renewed()
  }
  const starts = oneStartAtOnce(underWay => { starting = underWay })
  const copy = async (of: string): Promise<void> => {
    const answer = await starts.start(() => client.start(of))
    if (answer === undefined) return
    said = answer
    if (said.done && said.session !== undefined) goes(said.session)
  }
  const end = async (): Promise<void> => { said = await session.request(undefined, '/', 'end'); ended = said.done; if (ended) over() }
</script>

<svelte:window onpageshow={starts.shownAgain} />
<section aria-label="This session">
  <h2>This session</h2>
  {#if !ended}
    {#if may('keep') && mine?.under !== undefined}
      <form onsubmit={keep}>
        <label>Name <input required aria-describedby="name-is" bind:value={name} /></label><label>What it is <input required bind:value={means} /></label><button disabled={name.trim() !== '' && !isPart(name.trim())}>Keep</button>
        <p id="name-is" class={name.trim() === '' || isPart(name.trim()) ? 'quiet' : 'wrong'}>{NAME_IS}</p>
      </form>
    {/if}
    {#if (mine?.kept.length ?? 0) > 0}
      <ul aria-label="Kept">
        {#each mine!.kept as each (each.name)}
          <li><span><b>{each.name}</b> <span class="quiet">{each.means}</span></span>
            <span>{#if may('set')}<Confirm label="Go on from it" loses="What is so now is lost, unless you keep it." does={() => goOn(each.name)} />{/if} <button type="button" disabled={starting} onclick={() => copy(each.name)}>Start a copy</button></span></li>
        {/each}
      </ul>
      <!-- Of what was kept for all the copy is open: the list does not tell which that is. -->
      <p class="quiet">Only you come into a copy, until you let others in. A copy of what you kept for all is open to everybody.</p>
    {/if}
    <!-- No request makes a session rest: it rests when nobody looks (78). So this only stops looking, and says so. -->
    <p class="quiet">{left?.it === 'runs on' ? 'It runs on for a while when nobody looks, and then rests.' : left === undefined ? 'When nobody looks, it does what its scenario says.' : `When nobody has looked for ${left.after ?? 30} seconds, it ${left.it ?? 'rests'}.`}
      {#if left?.it === 'rests'}“Let it rest” takes you to your sessions: it still runs for those seconds, and then rests. You keep your roles, and it goes on from there when you come back.{/if}
      {#if alsoHere.length > 0}{alsoHere.join(', ')} {alsoHere.length === 1 ? 'is' : 'are'} here too: it does not rest while any of them looks.{/if}</p>
    <div><button type="button" onclick={() => goes()}>{left?.it === 'rests' ? 'Let it rest' : 'Stop looking'}</button>{#if isInCharge} <Confirm label="End this session" loses="Its lines and what it kept for itself are gone." does={end} />{/if}</div>
  {:else}<button type="button" onclick={() => goes()}>To your sessions</button>{/if}
  {#if starting}<p role="status">{STARTING}</p>
  {:else if said !== undefined}<p role="status" class:wrong={!said.done}>{saidBy(said)}</p>{/if}
</section>

<style>
  section, ul { display: grid; gap: 8px; } h2 { font-size: 16px; } ul { list-style: none; } li { display: grid; gap: 4px; overflow-wrap: anywhere; }
  form { display: flex; flex-wrap: wrap; align-items: end; gap: 6px; } form p { flex: 1 1 100%; font-size: 12px; } label { display: grid; gap: 2px; font-size: 12px; color: var(--quiet); } input { width: 10em; }
</style>
