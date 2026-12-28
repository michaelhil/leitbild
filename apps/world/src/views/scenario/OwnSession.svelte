<script lang="ts">
  import type { Answer, SessionForm } from '@leitbild/scenario'
  import { type Client, type InSession, type Mine, STARTING, mineIn, oneStartAtOnce, saidBy } from '@leitbild/view'
  import Confirm from './Confirm.svelte'
  import type { ToChange } from './shown.ts'

  /** What a person does with a whole session: keep it, go on from what was kept, start a copy, let it rest, end it (69, 76, 78, 80). */
  const { client, session, about, change, goes, renewed, over }: {
    readonly client: Client; readonly session: InSession; readonly about: SessionForm | undefined
    /** The role that may change "/", and what it may there. */
    readonly change: ToChange | undefined
    /** Goes to another session, or with none to the list of them. */
    readonly goes: (session?: string) => void
    /** The session goes on from another definition: its roles may be others. */
    readonly renewed: () => void
    /** The session has ended. */
    readonly over: () => void
  } = $props()
  let mine = $state.raw<Mine>(), said = $state.raw<Answer>(), name = $state(''), means = $state(''), ended = $state(false), starting = $state(false)
  const may = (action: string): boolean => change?.may.includes(action) === true, left = $derived(about?.['when left'])
  const find = async (): Promise<void> => { mine = mineIn(await client.mine()) }
  $effect(() => { void find() })

  const keep = async (event: SubmitEvent): Promise<void> => {
    event.preventDefault()
    if (change === undefined || mine?.under === undefined) return
    said = await session.request(change.from, '/', 'keep', { as: `${mine.under}/${name.trim()}`, means: means.trim() })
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
  const end = async (): Promise<void> => { said = await session.request(change?.from, '/', 'end'); ended = said.done; if (ended) over() }
</script>

<svelte:window onpageshow={starts.shownAgain} />
<section aria-label="This session">
  <h2>This session</h2>
  {#if !ended}
    {#if may('keep') && mine?.under !== undefined}
      <form onsubmit={keep}>
        <label>Name <input required bind:value={name} /></label><label>What it is <input required bind:value={means} /></label><button>Keep</button>
      </form>
    {/if}
    {#if (mine?.kept.length ?? 0) > 0}
      <ul aria-label="Kept">
        {#each mine!.kept as each (each.name)}
          <li><span><b>{each.name}</b> <span class="quiet">{each.means}</span></span>
            <span>{#if may('set')}<Confirm label="Go on from it" loses="What is so now is lost, unless you keep it." does={() => goOn(each.name)} />{/if} <button type="button" disabled={starting} onclick={() => copy(each.name)}>Start a copy</button></span></li>
        {/each}
      </ul>
    {/if}
    <!-- No request makes a session rest: it rests when nobody looks (78). So this only stops looking. -->
    <p class="quiet">{left?.it === 'runs on' ? 'It runs on for a while when nobody looks, and then rests.' : left === undefined ? 'When nobody looks, it does what its scenario says.' : `When nobody has looked for ${left.after ?? 30} seconds, it ${left.it ?? 'rests'}.`}</p>
    <div><button type="button" onclick={() => goes()}>{left?.it === 'rests' ? 'Let it rest' : 'Stop looking'}</button> <Confirm label="End this session" loses="Its lines and what it kept for itself are gone." does={end} /></div>
  {:else}<button type="button" onclick={() => goes()}>To your sessions</button>{/if}
  {#if starting}<p role="status">{STARTING}</p>
  {:else if said !== undefined}<p role="status" class:wrong={!said.done}>{saidBy(said)}</p>{/if}
</section>

<style>
  section, ul { display: grid; gap: 8px; } h2 { font-size: 16px; } ul { list-style: none; } li { display: grid; gap: 4px; overflow-wrap: anywhere; }
  form { display: flex; flex-wrap: wrap; align-items: end; gap: 6px; } label { display: grid; gap: 2px; font-size: 12px; color: var(--quiet); } input { width: 10em; }
</style>
