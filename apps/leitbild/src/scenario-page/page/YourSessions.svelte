<script lang="ts">
  import type { Definition } from '@leitbild/scenario'
  import { writeAddress } from './address.ts'
  import type { Messages } from './messages.ts'
  import { calledAs, definitionsOf, labelOf, whenLeftInWords } from './scenarios.ts'
  import type { OwnSession } from './yours.ts'

  /** The sessions this person used last, to go on with. No request makes one rest: it does by itself when nobody looks (78). */
  const { messages, sessions }: { readonly messages: Messages; readonly sessions: readonly OwnSession[] } = $props()
  let definitions = $state.raw<ReadonlyMap<string, Definition>>(new Map())
  $effect(() => { void definitionsOf(messages, sessions.map(each => each.scenario)).then(found => { definitions = found }) })
</script>

<section aria-labelledby="sessions">
  <h2 id="sessions">Your sessions</h2>
  <ul>
    {#each sessions as session (session.name)}
      {@const definition = definitions.get(session.scenario)}{@const called = definition === undefined ? calledAs(session.scenario) : labelOf(definition)}
      <li>
        <div><b>{called}</b> <span class="is" class:running={session.is === 'running'}>{session.is}</span>
          <p class="quiet">{session.name}{session.roles.length === 0 ? '' : ` · you have ${session.roles.join(', ')}`}{session.is === 'running' && definition !== undefined ? ` · ${whenLeftInWords(definition.session)}` : ''}</p></div>
        <a class="button" href={writeAddress({ session: session.name })} aria-label="Go on with {called}">Go on</a>
      </li>
    {/each}
  </ul>
</section>

<style>
  section, ul { display: grid; gap: 10px; } li { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 20px; padding: 12px 16px; border: 1px solid var(--lb-line); border-radius: 12px; background: var(--lb-surface); }
  li p { font-size: 13px; overflow-wrap: anywhere; }
  .is { padding: 1px 8px; border-radius: 99px; background: var(--lb-canvas); font-size: 12px; } .running { background: var(--lb-accent-100); color: var(--lb-accent); }
  .button { display: inline-block; padding: 8px 14px; border-radius: 8px; background: var(--lb-accent); color: var(--lb-on-accent); text-decoration: none; }
</style>
