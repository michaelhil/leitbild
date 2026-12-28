<script lang="ts">
  import type { Answer, Definition, Listed } from '@leitbild/scenario'
  import { writeAddress } from './address.ts'
  import { type Messages, end, saidBy } from './messages.ts'
  import { labelOf, whenLeftInWords } from './scenarios.ts'

  /** The sessions this agent started or has a role in. No request makes one rest: it does by itself when nobody looks (78). */
  const { messages, sessions, answered }: { readonly messages: Messages; readonly sessions: readonly Listed[]; readonly answered: (answer: Answer) => Promise<void> } = $props()
  let definitions = $state.raw<ReadonlyMap<string, Definition>>(new Map())
  /** The session that is to end, and what the server says to it. */
  let ending = $state.raw<{ readonly name: string; readonly loses: string }>(), busy = $state(false)
  $effect(() => {
    void Promise.all([...new Set(sessions.map(each => each.scenario))].map(async name => [name, await messages.definition(name)] as const))
      .then(all => { definitions = new Map(all.flatMap(([name, definition]) => (definition === undefined ? [] : [[name, definition]]))) })
  })
  const tryEnd = async (session: Listed): Promise<void> => {
    const answer = await end(messages, session, true)
    if (answer.done) ending = { name: session.name, loses: `${saidBy(answer)} For everyone in it: its lines and what it kept for itself are gone.` }; else await answered(answer)
  }
  const ends = async (session: Listed): Promise<void> => {
    busy = true
    const answer = await end(messages, session)
    ending = undefined, busy = false
    await answered(answer)
  }
</script>

<section aria-labelledby="sessions">
  <h2 id="sessions">Your sessions</h2>
  <ul>
    {#each sessions as session (session.name)}
      {@const definition = definitions.get(session.scenario)}{@const called = definition === undefined ? session.scenario : labelOf(definition)}
      <li>
        <div><b>{called}</b> <span class="is" class:running={session.is === 'running'}>{session.is}</span>
          <p class="quiet">{session.name}{session.roles.length === 0 ? '' : ` · you have ${session.roles.join(', ')}`}{session.is === 'running' && definition !== undefined ? ` · ${whenLeftInWords(definition.session)}` : ''}</p></div>
        {#if ending?.name === session.name}
          <div role="group" aria-label="End {called}"><p>{ending.loses}</p><button type="button" disabled={busy} onclick={() => ends(session)}>End it</button> <button type="button" onclick={() => { ending = undefined }}>No</button></div>
        {:else}<div><a class="button" href={writeAddress({ session: session.name })} aria-label="Go on with {called}">Go on</a> <button type="button" aria-label="End {called}" onclick={() => tryEnd(session)}>End …</button></div>{/if}
      </li>
    {/each}
  </ul>
</section>

<style>
  section, ul { display: grid; gap: 10px; } li { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 20px; padding: 12px 16px; border: 1px solid var(--lb-line); border-radius: 12px; background: var(--lb-surface); }
  li p { font-size: 13px; overflow-wrap: anywhere; } [role=group] { flex: 1 1 320px; display: flex; flex-wrap: wrap; align-items: center; justify-content: end; gap: 8px; }
  .is { padding: 1px 8px; border-radius: 99px; background: var(--lb-canvas); font-size: 12px; } .running { background: var(--lb-accent-100); color: var(--lb-accent); }
  .button { display: inline-block; padding: 8px 14px; border-radius: 8px; background: var(--lb-accent); color: var(--lb-on-accent); text-decoration: none; }
</style>
