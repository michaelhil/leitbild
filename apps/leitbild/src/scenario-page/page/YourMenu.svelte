<script lang="ts">
  import type { Definition, ListedOwn } from '@leitbild/scenario'
  import { writeAddress } from './address.ts'
  import { type Messages, listIn } from './messages.ts'
  import { definitionsOf } from './scenarios.ts'
  import { asOwn, isGroup, isSession, newest } from './yours.ts'

  /** What opens under the name of whoever is signed in: what they used last, and the ways to all the rest. It lists little: each of the long lists has a page of its own. */
  const { messages, called, looksAfter, isHere, leaves }: {
    readonly messages: Messages; readonly called: string
    /** Whether this person looks after the server. */
    readonly looksAfter: boolean
    /** The page of the account is the one that shows. */
    readonly isHere: boolean
    /** Called before the page of the account is opened. */
    readonly leaves: () => void
  } = $props()
  const FEW = 3
  let open = $state(false), all = $state.raw<readonly ListedOwn[]>(), isAway = $state(false), definitions = $state.raw<ReadonlyMap<string, Definition>>(new Map()), menu = $state<HTMLDetailsElement>()
  const own = $derived((all ?? []).map(one => asOwn(one, definitions))), sessions = $derived(own.filter(isSession)), groups = $derived(own.filter(isGroup)), kept = $derived(own.filter(one => !isSession(one) && !isGroup(one)))
  const look = async (): Promise<void> => {
    const answer = await messages.list({ do: 'look', all: 'mine' })
    isAway = !answer.done
    if (!answer.done) return
    const its = listIn<ListedOwn>(answer)
    definitions = await definitionsOf(messages, newest(its.filter(isSession), FEW).map(({ scenario }) => scenario))
    all = its
  }
  $effect(() => { if (open) void look() })
  const closes = (event: Event): void => { if (open && !(event.target instanceof Node && menu?.contains(event.target))) open = false }
  const onKey = (event: KeyboardEvent): void => { if (open && event.key === 'Escape') { open = false; menu?.querySelector('summary')?.focus() } }
</script>

<svelte:window onpointerdown={closes} onfocusin={closes} onkeydown={onKey} onblur={() => { open = false }} />
<details bind:open bind:this={menu}>
  <summary aria-current={isHere ? 'page' : undefined}>{called}</summary>
  <nav aria-label="Yours">
    <div>
      <a href={writeAddress({ mine: true })}>All of yours{all === undefined ? '' : ` (${all.length})`} <small>sessions, what you kept, groups, the bin</small></a>
      <a href={writeAddress({})}>All scenarios</a>
    </div>
    {#if looksAfter}<div>
      <h2>You look after this server</h2>
      <a href={writeAddress({ everything: true })}>Everything on this server</a>
      <a href={writeAddress({ limits: true })}>All limits</a>
    </div>{/if}
    <div><a href={writeAddress({ account: true })} onclick={leaves}>Your account <small>name, AIs, sign out</small></a></div>
    <!-- Last, as it comes a moment later: nothing that is already there moves away under a pointer. -->
    <div>
      {#if all === undefined}<p role="status">{isAway ? 'The server does not answer now.' : 'Looking …'}</p>
      {:else}
        {#if groups.length > 0}<h2>Your groups</h2>{#each newest(groups, FEW) as one (one.name)}<a href={writeAddress({ group: one.name.slice('group/'.length) })}>{one.called} <small>{one.people} in it</small></a>{/each}{/if}
        {#if sessions.length > 0}<h2>Your last sessions</h2>{#each newest(sessions, FEW) as one (one.name)}<a href={writeAddress({ session: one.name })}>{one.called} <small>{one.is}</small></a>{/each}{/if}
        {#if kept.length > 0}<h2>Kept last</h2>{#each newest(kept, FEW) as one (one.name)}<a href={writeAddress({ scenario: one.under })}>{one.called}{#if one.whose !== undefined} <small>by {one.whose.called ?? 'a visitor'}</small>{/if}</a>{/each}{/if}
        {#if own.length === 0}<p>You have started and kept nothing yet.</p>{/if}
      {/if}
    </div>
  </nav>
</details>

<style>
  details { position: relative; flex: none; margin-left: auto; }
  summary { overflow: hidden; max-width: 14em; padding: 6px 10px; border-radius: 6px; cursor: pointer; text-overflow: ellipsis; white-space: nowrap; } summary:hover, summary[aria-current], [open] summary { background: var(--lb-brand-700); } summary:focus-visible { outline-color: var(--lb-focus-on-dark); }
  nav { position: absolute; z-index: 5; top: calc(100% + 6px); right: 0; display: grid; width: min(320px, 92vw); max-height: 80vh; overflow: auto; padding: 8px; border: 1px solid var(--lb-line-strong); border-radius: 10px; background: var(--lb-surface); color: var(--lb-ink); box-shadow: 0 10px 28px rgb(20 32 25 / .18); }
  a { display: block; overflow: hidden; padding: 8px 10px; border-radius: 6px; color: inherit; text-decoration: none; text-overflow: ellipsis; white-space: nowrap; } a:hover { background: var(--lb-canvas); } a:focus-visible { outline-offset: -2px; }
  h2 { padding: 8px 10px 2px; font-size: 12px; font-weight: 600; opacity: .75; } p { padding: 8px 10px; font-size: 14px; } small { opacity: .7; } div + div { margin-top: 6px; padding-top: 6px; border-top: 1px solid var(--lb-line); }
</style>
