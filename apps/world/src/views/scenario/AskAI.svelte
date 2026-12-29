<script lang="ts">
  import { isPart } from '@leitbild/scenario'
  import { saidBy } from '@leitbild/view'
  import { type AIs, type AskedIn, askedAs, withRoom } from './ais.ts'
  import { NAME_IS } from './words.ts'

  /** Asking an AI into a role that is for AIs, those that are there, and sending one out. It stands only where somebody here asks AIs in. */
  const { ais, session, roles: all, me, looks }: { readonly ais: AIs; readonly session: string; /** Those for AIs, but for the ones that are seen to be full. */ readonly roles: readonly { readonly name: string; readonly most: number | undefined }[]; readonly me: string | undefined; /** Looks at the roles again. */ readonly looks: () => Promise<unknown> } = $props()
  let there = $state.raw<readonly AskedIn[]>(), role = $state(''), name = $state(''), task = $state(''), asked = $state(false), said = $state(''), silent = $state(false)
  /** The roles an AI was refused: they are offered again after half a minute, as nobody here is told when one is free. */
  let refused = $state.raw<ReadonlySet<string>>(new Set())
  const roles = $derived(withRoom(all, there ?? [], refused))
  const refuse = (role: string): void => { refused = new Set([...refused, role]); setTimeout(() => { refused = new Set([...refused].filter(one => one !== role)) }, 30_000) }
  const chosen = $derived(roles.includes(role) ? role : roles[0] ?? '')
  /** Once somebody has answered here it goes on asking: the program that runs the AIs may end and be started anew. */
  const look = async (): Promise<void> => { const now = await ais.in(session); silent = now === undefined && there !== undefined, there = now ?? there }
  const go = async (does: ReturnType<AIs['askIn']>, then: string, role?: string): Promise<void> => {
    asked = true, said = ''
    try { const answer = await does; said = answer.done ? then : saidBy(answer); if (answer.done) name = '', task = ''; else if (role !== undefined && answer.because === 'role') refuse(role); await Promise.all([look(), looks()]) } finally { asked = false }
  }
  $effect(() => { void look(); const again = setInterval(() => { if (there !== undefined && !document.hidden) void look() }, 5000); return () => clearInterval(again) })
</script>

{#if there !== undefined && (roles.length > 0 || there.length > 0)}
  <section aria-label="AIs">
    <h2>AIs</h2>
    {#if there.length > 0}<ul>{#each there as each (each.name)}{@const again = each.is === 'not running' ? askedAs(each.name, me) : undefined}<li><span><b>{each.name}</b> <span class="quiet">in {each.role}, {each.is}{each.why === undefined ? '' : `: ${each.why}`}</span></span>
      {#if each.is !== 'out'}<span class="does">{#if again !== undefined}<button type="button" disabled={asked} aria-label="Ask {each.name} in again" onclick={() => go(ais.askIn({ session, role: each.role, name: again }), `${each.name} is in again.`)}>Ask in again</button>{/if}
        <button type="button" disabled={asked} aria-label="Send {each.name} out" onclick={() => go(ais.sendOut(session, each.name), `${each.name} is out.`)}>Send out</button></span>{/if}</li>{/each}</ul>{/if}
    {#if roles.length > 0}
      <details ontoggle={event => { if (event.currentTarget.open) void looks() }}>
        <summary>Ask an AI in</summary>
        <form onsubmit={event => { event.preventDefault(); void go(ais.askIn({ session, role: chosen, name, ...(task.trim() === '' ? {} : { task }) }), 'It is in.', chosen) }}>
          <label>Role <select value={chosen} onchange={event => { role = event.currentTarget.value }}>{#each roles as each (each)}<option>{each}</option>{/each}</select></label>
          <label>Name <input required aria-describedby="ai-name-is" bind:value={name} /></label><p id="ai-name-is" class={name.trim() === '' || isPart(name.trim()) ? 'quiet' : 'wrong'}>{NAME_IS}</p>
          <label>What it is to do <textarea rows="3" maxlength="4000" bind:value={task}></textarea></label>
          <button disabled={asked}>Ask it in</button>
        </form>
      </details>
    {/if}
    {#if silent}<p role="status">Nobody answers just now who runs the AIs: the list is as it was.</p>{/if}
    {#if said !== ''}<p role="status">{said}</p>{/if}
  </section>
{/if}

<style>
  section, form, ul { display: grid; gap: 8px; } h2 { font-size: 16px; } ul { list-style: none; } form { padding-top: 8px; } label { display: grid; gap: 4px; } p { overflow-wrap: anywhere; }
  li { display: flex; align-items: center; justify-content: space-between; gap: 8px; overflow-wrap: anywhere; } .does { display: flex; flex-wrap: wrap; justify-content: end; gap: 6px; }
</style>
